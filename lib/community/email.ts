/**
 * Correo de la comunidad · Fase 2 Comunidad 2027 (Apéndice §4 y §13).
 *
 * Dos tipos de correo, con reglas distintas a propósito:
 *
 * 1. **Actividad social** («respondieron a tu publicación», reacciones,
 *    ingresos a grupo): se agrupa **una vez al día** y respeta el opt-in
 *    `MemberProfile.emailActivityOptIn` (apagado por defecto). Un correo por
 *    persona y pasada del cron, nunca uno por cada interacción.
 * 2. **Aviso de moderación**: es transaccional (la clienta necesita saber qué
 *    pasó con su contenido y cómo apelar), se envía de inmediato y no depende
 *    del opt-in. Jamás incluye datos de quien reportó.
 *
 * Todo pasa por `EmailOutbox`: la fila se escribe **antes** de enviar, con una
 * clave de idempotencia única, así que un reintento del cron o un doble disparo
 * no duplica correos. Los fallos se reintentan con backoff (1, 5, 15, 60 y 240
 * minutos) y al quinto intento quedan en `FAILED` para revisión manual.
 *
 * El envío real se inyecta (`deps.send`): los tests no tocan Resend ni React
 * Email, y el módulo sigue siendo utilizable con una base en memoria.
 */
import { resolveDb, isUniqueViolation, type CommunityDb } from "./db";
import { APPEAL_WINDOW_DAYS, type CommunityNotificationType } from "./types";

export type CommunityEmailTemplate = "COMMUNITY_DIGEST" | "MODERATION_NOTICE" | "HOLISTICA_NOTICE";

export type EmailOutboxStatus = "PENDING" | "SENT" | "FAILED" | "SKIPPED";

export interface QueuedEmail {
  id: string;
  to: string;
  subject: string;
  template: CommunityEmailTemplate;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  scheduledFor: Date;
  status: EmailOutboxStatus;
  attempts: number;
  lastError?: string | null;
}

export interface EmailSenderInput {
  to: string;
  subject: string;
  template: CommunityEmailTemplate;
  payload: Record<string, unknown>;
}

export type EmailSender = (input: EmailSenderInput) => Promise<{ ok: boolean; id?: string }>;

/** Backoff de reintentos, en minutos (§4). */
export const EMAIL_BACKOFF_MINUTES: readonly number[] = [1, 5, 15, 60, 240];
export const EMAIL_MAX_ATTEMPTS = EMAIL_BACKOFF_MINUTES.length;

/** Tope de avisos resumidos en un correo (el resto se cuenta, no se lista). */
export const DIGEST_MAX_ITEMS = 6;

/** Plantilla de Resend + elemento de React Email, cargados solo al enviar. */
async function defaultSend(input: EmailSenderInput): Promise<{ ok: boolean; id?: string }> {
  const React = await import("react");
  const { sendEmail } = await import("../resend");
  const { appBaseUrl } = await import("../resend");

  if (input.template === "HOLISTICA_NOTICE") {
    const { HolisticNoticeEmail } = await import("../../emails/HolisticNoticeEmail");
    return sendEmail({
      to: input.to,
      subject: input.subject,
      react: React.createElement(HolisticNoticeEmail, {
        ...(input.payload as object),
        baseUrl: appBaseUrl(),
      }) as never,
    });
  }

  if (input.template === "MODERATION_NOTICE") {
    const { CommunityModerationNotice } = await import("../../emails/CommunityModerationNotice");
    return sendEmail({
      to: input.to,
      subject: input.subject,
      react: React.createElement(CommunityModerationNotice, {
        ...(input.payload as object),
        baseUrl: appBaseUrl(),
      }) as never,
    });
  }

  const { CommunityActivityDigest } = await import("../../emails/CommunityActivityDigest");
  return sendEmail({
    to: input.to,
    subject: input.subject,
    react: React.createElement(CommunityActivityDigest, {
      ...(input.payload as object),
      baseUrl: appBaseUrl(),
    }) as never,
  });
}

export interface EmailDeps {
  send?: EmailSender;
  now?: Date;
}

/** Hora en curso, como `2026-12-29T14` (clave del resumen). */
function hourBucket(now: Date): string {
  return `${now.toISOString().slice(0, 13)}Z`;
}

function digestSubject(total: number): string {
  return total === 1
    ? "Tienes una novedad en tu comunidad"
    : `Tienes ${total} novedades en tu comunidad`;
}

/**
 * Encola un correo. Devuelve `null` si ya existía (misma clave de
 * idempotencia), sin lanzar: repetir un aviso no es un error.
 */
export async function queueEmail(
  db: CommunityDb,
  email: {
    to: string;
    subject: string;
    template: CommunityEmailTemplate;
    payload: Record<string, unknown>;
    idempotencyKey: string;
    scheduledFor?: Date;
    /** PR 4: la red holística usa la misma cola sin mezclarse con el digest. */
    category?: "community" | "holistica";
  },
): Promise<QueuedEmail | null> {
  try {
    const row = await db.emailOutbox.create({
      data: {
        to: email.to,
        subject: email.subject,
        template: email.template,
        payload: email.payload,
        category: email.category ?? "community",
        idempotencyKey: email.idempotencyKey,
        scheduledFor: email.scheduledFor ?? new Date(),
      },
    });
    return row as QueuedEmail;
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    console.error("[community] No se pudo encolar el correo:", error);
    return null;
  }
}

/** Entrega una fila del buzón y actualiza su estado (éxito o backoff). */
async function deliver(
  db: CommunityDb,
  row: QueuedEmail,
  deps: EmailDeps,
): Promise<"sent" | "failed"> {
  const send = deps.send ?? defaultSend;
  const now = deps.now ?? new Date();

  try {
    const result = await send({
      to: row.to,
      subject: row.subject,
      template: row.template,
      payload: row.payload ?? {},
    });
    if (!result?.ok) throw new Error("El proveedor de correo rechazó el envío.");
    await db.emailOutbox.update({
      where: { id: row.id },
      data: {
        status: "SENT",
        sentAt: now,
        attempts: (row.attempts ?? 0) + 1,
        providerMessageId: result.id ?? null,
        lastError: null,
      },
    });
    return "sent";
  } catch (error) {
    const attempts = (row.attempts ?? 0) + 1;
    const delayMinutes = EMAIL_BACKOFF_MINUTES[Math.min(attempts, EMAIL_MAX_ATTEMPTS - 1)] ?? 240;
    await db.emailOutbox.update({
      where: { id: row.id },
      data: {
        status: attempts >= EMAIL_MAX_ATTEMPTS ? "FAILED" : "PENDING",
        attempts,
        lastError: error instanceof Error ? error.message.slice(0, 300) : "Error desconocido",
        scheduledFor: new Date(now.getTime() + delayMinutes * 60_000),
      },
    });
    return "failed";
  }
}

/**
 * Entrega los correos pendientes cuya hora de reintento ya llegó. Llamado por
 * el cron diario después de generar los resúmenes y también por los envíos
 * inmediatos de moderación.
 */
export async function flushOutbox(
  db?: CommunityDb,
  deps: EmailDeps = {},
): Promise<{ sent: number; failed: number }> {
  const client = resolveDb(db);
  const now = deps.now ?? new Date();

  const pending = (await client.emailOutbox.findMany({
    where: { status: "PENDING", scheduledFor: { lte: now }, attempts: { lt: EMAIL_MAX_ATTEMPTS } },
    orderBy: { scheduledFor: "asc" },
    take: 50,
  })) as QueuedEmail[];

  let sent = 0;
  let failed = 0;
  for (const row of pending) {
    const result = await deliver(client, row, { ...deps, now });
    if (result === "sent") sent += 1;
    else failed += 1;
  }
  return { sent, failed };
}

/** Cola de espera de un correo concreto (para enviarlo en el acto). */
export async function sendQueuedNow(
  db: CommunityDb,
  queued: QueuedEmail | null,
  deps: EmailDeps = {},
): Promise<"sent" | "failed" | "skipped"> {
  if (!queued) return "skipped";
  const result = await deliver(db, queued, deps);
  return result;
}

/** URL del aviso dentro de la plataforma (el correo solo invita a entrar). */
export function notificationUrl(baseUrl: string, postId?: string | null): string {
  const root = baseUrl.replace(/\/+$/, "");
  return postId ? `${root}/mi-cuenta/comunidad/publicaciones/${postId}` : `${root}/mi-cuenta/comunidad`;
}

export interface ModerationNoticeInput {
  customerId: string;
  targetType: "POST" | "COMMENT";
  targetId: string;
  /** Decisión: en revisión, oculto, restablecido o retirado. */
  decision: "PENDING" | "HIDDEN" | "PUBLISHED" | "REMOVED";
  reason: string | null;
  /** Solo la autora ve su propio texto; se recorta por privacidad. */
  excerpt?: string;
  postId?: string | null;
  /** Se conserva para pruebas: la base y el envío son inyectables. */
  baseUrl?: string;
  deps?: EmailDeps;
}

const DECISION_SUBJECTS: Record<ModerationNoticeInput["decision"], string> = {
  PENDING: "Tu publicación quedó en revisión",
  HIDDEN: "Ocultamos tu publicación mientras la revisamos",
  PUBLISHED: "Tu publicación volvió a estar visible",
  REMOVED: "Tu publicación fue retirada",
};

/**
 * Aviso de moderación: primero el aviso dentro de la plataforma, después el
 * correo transaccional inmediato. Si el correo falla, queda en el buzón para
 * reintento; la decisión nunca depende de que Resend responda.
 */
export async function notifyModeration(
  input: ModerationNoticeInput,
  db?: CommunityDb,
): Promise<{ queued: boolean; delivered: "sent" | "failed" | "skipped" }> {
  const client = resolveDb(db);
  const deps = input.deps ?? {};
  const now = deps.now ?? new Date();

  try {
    await client.communityNotification.create({
      data: {
        customerId: input.customerId,
        actorId: null,
        type: "MODERATION" satisfies CommunityNotificationType,
        postId: input.postId ?? (input.targetType === "POST" ? input.targetId : null),
        groupId: null,
        body: input.reason?.slice(0, 240) || "Revisamos tu contenido.",
      },
      select: { id: true },
    });
  } catch (error) {
    console.error("[community] No se pudo crear el aviso de moderación:", error);
  }

  const member = await client.customer.findUnique({
    where: { id: input.customerId },
    select: { email: true, name: true },
  });
  const email = (member as { email?: string } | null)?.email;
  if (!email) return { queued: false, delivered: "skipped" };

  const baseUrl = (input.baseUrl ?? "https://dharmakadabra.mx").replace(/\/+$/, "");
  const queued = await queueEmail(client, {
    to: email,
    subject: DECISION_SUBJECTS[input.decision],
    template: "MODERATION_NOTICE",
    idempotencyKey: `moderation:${input.targetType}:${input.targetId}:${input.decision}:${now.toISOString().slice(0, 10)}`,
    payload: {
      recipientName: (member as { name?: string } | null)?.name ?? "",
      decision: input.decision,
      reason: input.reason ?? "",
      excerpt: (input.excerpt ?? "").slice(0, 280),
      targetType: input.targetType,
      url: notificationUrl(baseUrl, input.postId ?? (input.targetType === "POST" ? input.targetId : null)),
      appealWindowDays: APPEAL_WINDOW_DAYS,
    },
  });

  const delivered = await sendQueuedNow(client, queued, deps);
  return { queued: Boolean(queued), delivered };
}

export interface DigestResult {
  /** Personas con resumen enviado o encolado. */
  digests: number;
  /** Avisos marcados como enviados. */
  notifications: number;
  /** Personas sin opt-in: sus avisos quedan marcados y no se reintentan. */
  skipped: number;
  failed: number;
}

/**
 * Resumen diario de actividad social. Un correo por persona y pasada del cron:
 *
 * - Solo avisos `emailedAt = null` creados antes de `now`. La consulta **no**
 *   se limita a la última hora: si el cron se salta un día, la siguiente pasada
 *   recoge lo pendiente y nada se queda sin avisar. El plan Hobby de Vercel solo
 *   permite crons diarios (`0 12 * * *`).
 * - Solo se envía si queda algo después del opt-in.
 * - La clave `digest:<cliente>:<hora>` sigue usando la hora en curso como marca
 *   de idempotencia: impide duplicados si el cron se repite dentro de la misma
 *   hora, aunque el envío sea diario.
 */
export async function sendHourlyDigests(
  db?: CommunityDb,
  deps: EmailDeps = {},
): Promise<DigestResult> {
  const client = resolveDb(db);
  const now = deps.now ?? new Date();
  const bucket = hourBucket(now);

  const rows = (await client.communityNotification.findMany({
    where: { emailedAt: null, createdAt: { lte: now } },
    orderBy: { createdAt: "asc" },
    take: 500,
    include: {
      actor: { select: { id: true, name: true } },
    },
  })) as Array<{
    id: string;
    customerId: string;
    type: CommunityNotificationType;
    postId?: string | null;
    body?: string;
    actor?: { id: string; name: string } | null;
  }>;

  if (rows.length === 0) return { digests: 0, notifications: 0, skipped: 0, failed: 0 };

  const byCustomer = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = byCustomer.get(row.customerId) ?? [];
    list.push(row);
    byCustomer.set(row.customerId, list);
  }

  let digests = 0;
  let notifications = 0;
  let skipped = 0;
  let failed = 0;

  for (const [customerId, items] of byCustomer) {
    const ids = items.map((item) => item.id);

    const [profile, member] = await Promise.all([
      client.memberProfile.findUnique({
        where: { customerId },
        select: { emailActivityOptIn: true },
      }),
      client.customer.findUnique({ where: { id: customerId }, select: { email: true, name: true } }),
    ]);

    const optIn = (profile as { emailActivityOptIn?: boolean } | null)?.emailActivityOptIn === true;
    const email = (member as { email?: string } | null)?.email;
    if (!optIn || !email) {
      await client.communityNotification.updateMany({
        where: { id: { in: ids } },
        data: { emailedAt: now },
      });
      skipped += 1;
      continue;
    }

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim() || "https://dharmakadabra.mx";
    const queued = await queueEmail(client, {
      to: email,
      subject: digestSubject(items.length),
      template: "COMMUNITY_DIGEST",
      idempotencyKey: `digest:${customerId}:${bucket}`,
      payload: {
        recipientName: (member as { name?: string } | null)?.name ?? "",
        total: items.length,
        items: items.slice(0, DIGEST_MAX_ITEMS).map((item) => ({
          type: item.type,
          actorName: item.actor?.name ?? "",
          body: item.body ?? "",
          url: notificationUrl(baseUrl, item.postId ?? null),
        })),
        preferencesUrl: `${baseUrl.replace(/\/+$/, "")}/mi-cuenta/perfil`,
      },
    });

    await client.communityNotification.updateMany({
      where: { id: { in: ids } },
      data: { emailedAt: now },
    });
    notifications += items.length;

    if (!queued) {
      // Ya existía el resumen de esta pasada (misma hora): no se reenvía.
      continue;
    }
    const result = await sendQueuedNow(client, queued, { ...deps, now });
    if (result === "sent") digests += 1;
    else failed += 1;
  }

  return { digests, notifications, skipped, failed };
}

/** Punto de entrada del cron: resúmenes pendientes + reintentos del buzón. */
export async function runCommunityEmailCron(
  db?: CommunityDb,
  deps: EmailDeps = {},
): Promise<DigestResult & { outbox: { sent: number; failed: number } }> {
  const client = resolveDb(db);
  const digests = await sendHourlyDigests(client, deps);
  const outbox = await flushOutbox(client, deps);
  return { ...digests, outbox };
}
