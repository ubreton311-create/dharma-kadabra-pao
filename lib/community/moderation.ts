/**
 * Bloqueos y reportes · Fase 2 Comunidad 2027.
 *
 * Dos herramientas, dos objetivos:
 *
 * - **Bloquear** es personal e inmediato: el feed deja de mostrar a esa
 *   persona en ambas direcciones (ver `buildPostWhere` / `postViewDenial`).
 * - **Reportar** alimenta la cola de moderación. Desde el Apéndice §13 un
 *   número de reportes **no** cambia la visibilidad: la decisión es de una
 *   persona (o del filtro previo, y solo ante amenazas/PII/riesgo alto). Nadie
 *   puede reportar su propio contenido y un reporte repetido no infla la cola
 *   (la tabla tiene único por persona y objetivo).
 *
 * Decisiones, apelaciones y cola viven aquí porque comparten el mismo modelo:
 * `status`, `moderationReason`, `moderatedBy`, `moderatedAt` y `appealStatus`
 * en `Post`/`Comment`, más el reporte con su resolución.
 */
import { resolveDb, type CommunityDb } from "./db";
import { toAuthorDto } from "./feed";
import { notify } from "./notifications";
import {
  APPEAL_WINDOW_DAYS,
  type BlockedMemberDto,
  type CommunityReportReason,
  type CommunityReportTarget,
  type ModerationQueueItemDto,
} from "./types";

export type ModerationFailure = { ok: false; status: 400 | 403 | 404 | 409; error: string; code?: string };
export type ModerationResult<T> = { ok: true; data: T } | ModerationFailure;

export interface ReportResult {
  recorded: boolean;
  duplicate: boolean;
  reports: number;
  /** Siempre `false`: reportar nunca oculta por sí solo. Se conserva por compatibilidad de la UI. */
  hidden: boolean;
}

export type ModerationTargetType = "POST" | "COMMENT";
export type ModerationDecision = "PUBLISHED" | "PENDING" | "HIDDEN" | "REMOVED";
export type AppealOutcome = "UPHELD" | "OVERTURNED";

/** Bloquea a otra miembro. Idempotente: bloquear dos veces no falla. */
export async function blockMember(
  input: { blockerId: string; blockedId: string },
  db?: CommunityDb,
): Promise<ModerationResult<{ blocked: true }>> {
  const client = resolveDb(db);

  if (input.blockerId === input.blockedId) {
    return {
      ok: false,
      status: 400,
      error: "No puedes bloquearte a ti misma.",
      code: "CANNOT_BLOCK_SELF",
    };
  }

  const target = await client.customer.findUnique({
    where: { id: input.blockedId },
    select: { id: true },
  });
  if (!target) {
    return { ok: false, status: 404, error: "No encontramos a esa persona.", code: "NOT_FOUND" };
  }

  const existing = await client.userBlock.findUnique({
    where: { blockerId_blockedId: { blockerId: input.blockerId, blockedId: input.blockedId } },
    select: { id: true },
  });
  if (!existing) {
    await client.userBlock.create({
      data: { blockerId: input.blockerId, blockedId: input.blockedId },
    });
  }

  return { ok: true, data: { blocked: true } };
}

/** Quita el bloqueo (idempotente). */
export async function unblockMember(
  input: { blockerId: string; blockedId: string },
  db?: CommunityDb,
): Promise<ModerationResult<{ blocked: false }>> {
  const client = resolveDb(db);
  await client.userBlock.deleteMany({
    where: { blockerId: input.blockerId, blockedId: input.blockedId },
  });
  return { ok: true, data: { blocked: false } };
}

/** Personas que quien mira tiene bloqueadas, con su nombre visible. */
export async function listBlockedMembers(
  viewerId: string,
  db?: CommunityDb,
): Promise<BlockedMemberDto[]> {
  const client = resolveDb(db);
  const rows = await client.userBlock.findMany({
    where: { blockerId: viewerId },
    orderBy: { createdAt: "desc" },
    include: {
      blocked: {
        select: {
          id: true,
          name: true,
          memberProfile: { select: { displayName: true, avatarUrl: true, visibility: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    customerId: row.blockedId,
    displayName: toAuthorDto(row.blocked, viewerId).displayName,
    blockedAt: new Date(row.createdAt).toISOString(),
  }));
}

export interface ReportInput {
  reporterId: string;
  targetType: CommunityReportTarget;
  targetId: string;
  reason: CommunityReportReason;
  details?: string;
}

/**
 * Registra un reporte. No oculta nada: dejar constancia no es una sentencia.
 *
 * El conteo sigue existiendo (para priorizar la cola con `openReports`), pero
 * ya no dispara ningún cambio de estado. Si el contenido ya estaba oculto, la
 * UI lo muestra tal cual: no hay efecto nuevo que aplicar.
 */
export async function reportContent(
  input: ReportInput,
  db?: CommunityDb,
): Promise<ModerationResult<ReportResult>> {
  const client = resolveDb(db);
  const details = input.details?.trim().slice(0, 500) ?? "";

  const target = await resolveTarget(client, input);
  if (!target.ok) return target;
  if (target.data.authorId === input.reporterId) {
    return {
      ok: false,
      status: 400,
      error: "No puedes reportar tu propio contenido.",
      code: "CANNOT_REPORT_OWN",
    };
  }

  const existing = await client.contentReport.findUnique({
    where: {
      reporterId_targetType_targetId: {
        reporterId: input.reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
      },
    },
    select: { id: true },
  });

  if (existing) {
    const reports = await countOpenReports(client, input);
    return { ok: true, data: { recorded: false, duplicate: true, reports, hidden: false } };
  }

  await client.contentReport.create({
    data: {
      reporterId: input.reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details,
    },
  });

  const reports = await countOpenReports(client, input);
  return { ok: true, data: { recorded: true, duplicate: false, reports, hidden: false } };
}

async function countOpenReports(client: CommunityDb, input: ReportInput): Promise<number> {
  return client.contentReport.count({
    where: { targetType: input.targetType, targetId: input.targetId, status: "OPEN" },
  });
}

interface TargetInfo {
  authorId: string;
}

async function resolveTarget(
  client: CommunityDb,
  input: ReportInput,
): Promise<{ ok: true; data: TargetInfo } | ModerationFailure> {
  if (input.targetType === "POST") {
    const post = (await client.post.findUnique({
      where: { id: input.targetId },
      select: { id: true, authorId: true, status: true },
    })) as { id: string; authorId: string; status: string } | null;
    if (!post) {
      return { ok: false, status: 404, error: "No encontramos esa publicación.", code: "NOT_FOUND" };
    }
    return { ok: true, data: { authorId: post.authorId } };
  }

  if (input.targetType === "COMMENT") {
    const comment = (await client.comment.findUnique({
      where: { id: input.targetId },
      select: { id: true, authorId: true, status: true },
    })) as { id: string; authorId: string; status: string } | null;
    if (!comment) {
      return { ok: false, status: 404, error: "No encontramos ese comentario.", code: "NOT_FOUND" };
    }
    return { ok: true, data: { authorId: comment.authorId } };
  }

  const member = (await client.customer.findUnique({
    where: { id: input.targetId },
    select: { id: true },
  })) as { id: string } | null;
  if (!member) {
    return { ok: false, status: 404, error: "No encontramos a esa persona.", code: "NOT_FOUND" };
  }
  // Reportar a una persona nunca «oculta» su cuenta: eso lo decide una
  // moderadora humana desde el panel, no un contador.
  return { ok: true, data: { authorId: member.id } };
}

/* ─── Decisiones, apelaciones y cola (§13) ──────────────────────────────── */

/** Fila mínima de contenido moderable, sin depender del delegado concreto. */
interface ContentRow {
  id: string;
  authorId: string;
  body: string;
  status: ModerationDecision;
  moderationReason?: string | null;
  moderatedBy?: string | null;
  moderatedAt?: Date | null;
  appealStatus?: "NONE" | "REQUESTED" | "UPHELD" | "OVERTURNED";
  createdAt: Date;
}

async function findContent(
  client: CommunityDb,
  targetType: ModerationTargetType,
  targetId: string,
): Promise<ContentRow | null> {
  const row =
    targetType === "POST"
      ? await client.post.findUnique({ where: { id: targetId } })
      : await client.comment.findUnique({ where: { id: targetId } });
  return (row as ContentRow | null) ?? null;
}

async function updateContent(
  client: CommunityDb,
  targetType: ModerationTargetType,
  targetId: string,
  data: Record<string, unknown>,
): Promise<void> {
  if (targetType === "POST") {
    await client.post.update({ where: { id: targetId }, data });
    return;
  }
  await client.comment.update({ where: { id: targetId }, data });
}

export interface DecideInput {
  targetType: ModerationTargetType;
  targetId: string;
  decision: ModerationDecision;
  reason: string;
  /** Quién decide: id del `User` del panel o del `Customer` moderador. */
  decidedBy: string;
  /** Se guarda en el reporte para auditoría; opcional. */
  resolutionNote?: string;
}

/**
 * Aplica una decisión humana: publica, manda a revisión, oculta o retira.
 * Registra motivo, quién y cuándo (trazabilidad §13) y cierra los reportes
 * abiertos con la nota de resolución. No avisa por correo aquí: eso lo hace
 * el handler con `notifyModeration`, para que la decisión no dependa del correo.
 */
export async function decideContent(
  input: DecideInput,
  db?: CommunityDb,
): Promise<ModerationResult<{ id: string; status: ModerationDecision }>> {
  const client = resolveDb(db);
  const reason = input.reason?.trim() ?? "";
  if (!reason) {
    return { ok: false, status: 400, error: "Escribe el motivo de la decisión.", code: "REASON_REQUIRED" };
  }

  const content = await findContent(client, input.targetType, input.targetId);
  if (!content) {
    return { ok: false, status: 404, error: "No encontramos ese contenido.", code: "NOT_FOUND" };
  }

  const now = new Date();
  await updateContent(client, input.targetType, input.targetId, {
    status: input.decision,
    moderationReason: reason.slice(0, 400),
    moderatedBy: input.decidedBy,
    moderatedAt: now,
    // Una decisión nueva reinicia la apelación: se puede apelar otra vez.
    appealStatus: "NONE",
  });

  await client.contentReport.updateMany({
    where: { targetType: input.targetType, targetId: input.targetId, status: "OPEN" },
    data: {
      status: input.decision === "PUBLISHED" ? "DISMISSED" : "RESOLVED",
      resolvedBy: input.decidedBy,
      resolvedAt: now,
      resolutionNote: input.resolutionNote?.slice(0, 400) ?? reason.slice(0, 400),
    },
  });

  return { ok: true, data: { id: input.targetId, status: input.decision } };
}

export interface AppealInput {
  targetType: ModerationTargetType;
  targetId: string;
  customerId: string;
  message?: string;
}

export interface AppealResult {
  appealStatus: "REQUESTED";
  deadline: string;
}

/**
 * Apelación de la autora (§13). Solo la propia autora, solo si el contenido
 * sigue en `PENDING`/`HIDDEN`/`REMOVED`, y solo dentro de los 15 días
 * posteriores a la decisión. No restaura nada: abre la revisión.
 */
export async function appealContent(
  input: AppealInput,
  db?: CommunityDb,
): Promise<ModerationResult<AppealResult>> {
  const client = resolveDb(db);
  const content = await findContent(client, input.targetType, input.targetId);
  if (!content) {
    return { ok: false, status: 404, error: "No encontramos ese contenido.", code: "NOT_FOUND" };
  }
  if (content.authorId !== input.customerId) {
    return {
      ok: false,
      status: 403,
      error: "Solo la autora puede apelar esta decisión.",
      code: "FORBIDDEN",
    };
  }
  if (content.status === "PUBLISHED") {
    return {
      ok: false,
      status: 409,
      error: "Ese contenido ya está publicado.",
      code: "NOT_MODERATED",
    };
  }
  if (content.appealStatus === "REQUESTED") {
    return {
      ok: false,
      status: 409,
      error: "Tu apelación ya está en revisión.",
      code: "APPEAL_PENDING",
    };
  }

  const decidedAt = content.moderatedAt ? new Date(content.moderatedAt) : null;
  const deadline = new Date((decidedAt ?? new Date()).getTime() + APPEAL_WINDOW_DAYS * 86_400_000);
  if (decidedAt && deadline.getTime() < Date.now()) {
    return {
      ok: false,
      status: 409,
      error: `El plazo para apelar (${APPEAL_WINDOW_DAYS} días) ya venció.`,
      code: "APPEAL_WINDOW_CLOSED",
    };
  }

  await updateContent(client, input.targetType, input.targetId, { appealStatus: "REQUESTED" });

  // El mensaje de la apelación se guarda como nota del reporte más reciente:
  // así la moderadora lo lee junto al caso, sin una tabla extra.
  const latest = (await client.contentReport.findMany({
    where: { targetType: input.targetType, targetId: input.targetId },
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { id: true },
  })) as Array<{ id: string }>;
  if (latest[0]) {
    await client.contentReport.updateMany({
      where: { id: latest[0].id },
      data: { resolutionNote: `[APELACIÓN] ${(input.message ?? "").slice(0, 300)}`.trim() },
    });
  }

  return { ok: true, data: { appealStatus: "REQUESTED", deadline: deadline.toISOString() } };
}

export interface ResolveAppealInput {
  targetType: ModerationTargetType;
  targetId: string;
  outcome: AppealOutcome;
  decidedBy: string;
  reason: string;
}

/**
 * Resuelve una apelación. `OVERTURNED` devuelve el contenido a `PUBLISHED`;
 * `UPHELD` confirma la decisión anterior. Ambas se registran con su motivo.
 */
export async function resolveAppeal(
  input: ResolveAppealInput,
  db?: CommunityDb,
): Promise<ModerationResult<{ id: string; status: ModerationDecision; appealStatus: AppealOutcome }>> {
  const client = resolveDb(db);
  const content = await findContent(client, input.targetType, input.targetId);
  if (!content) {
    return { ok: false, status: 404, error: "No encontramos ese contenido.", code: "NOT_FOUND" };
  }
  if (content.appealStatus !== "REQUESTED") {
    return { ok: false, status: 409, error: "No hay una apelación pendiente.", code: "NO_APPEAL" };
  }

  const reason = input.reason?.trim() ?? "";
  if (!reason) {
    return { ok: false, status: 400, error: "Escribe el motivo de la resolución.", code: "REASON_REQUIRED" };
  }

  const status: ModerationDecision = input.outcome === "OVERTURNED" ? "PUBLISHED" : content.status;
  await updateContent(client, input.targetType, input.targetId, {
    status,
    appealStatus: input.outcome,
    moderationReason: reason.slice(0, 400),
    moderatedBy: input.decidedBy,
    moderatedAt: new Date(),
  });

  return { ok: true, data: { id: input.targetId, status, appealStatus: input.outcome } };
}

/**
 * Cola de moderación: lo que espera una persona. Incluye `PENDING` (filtro),
 * `HIDDEN` (riesgo alto o decisión previa), apelaciones abiertas y contenido
 * **reportado aunque esté publicado** (un reporte abierto también es trabajo
 * pendiente: alguien tiene que decidir). Ordenada por antigüedad.
 *
 * Los reportes a una *persona* (`MEMBER`) no entran: no hay contenido que
 * publicar/ocultar; esa decisión vive en el panel de comunidad.
 */
export async function listModerationQueue(
  options: { limit?: number } = {},
  db?: CommunityDb,
): Promise<ModerationQueueItemDto[]> {
  const client = resolveDb(db);
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 60);

  const openReports = (await client.contentReport.findMany({
    where: { status: "OPEN" },
    select: { targetType: true, targetId: true },
  })) as Array<{ targetType: string; targetId: string }>;

  const reportCounts = new Map<string, number>();
  const reportedPostIds = new Set<string>();
  const reportedCommentIds = new Set<string>();
  for (const report of openReports) {
    const key = `${report.targetType}:${report.targetId}`;
    reportCounts.set(key, (reportCounts.get(key) ?? 0) + 1);
    if (report.targetType === "POST") reportedPostIds.add(report.targetId);
    if (report.targetType === "COMMENT") reportedCommentIds.add(report.targetId);
  }

  const whereFor = (reportedIds: Set<string>) => ({
    OR: [
      { status: "PENDING" },
      { status: "HIDDEN" },
      { appealStatus: "REQUESTED" },
      ...(reportedIds.size > 0 ? [{ id: { in: [...reportedIds] } }] : []),
    ],
  });

  const [posts, comments] = await Promise.all([
    client.post.findMany({
      where: whereFor(reportedPostIds),
      orderBy: { createdAt: "asc" },
      take: limit,
      include: { author: { select: { id: true, name: true } } },
    }) as Promise<Array<ContentRow & { author?: { id: string; name: string } | null; createdAt: Date }>>,
    client.comment.findMany({
      where: whereFor(reportedCommentIds),
      orderBy: { createdAt: "asc" },
      take: limit,
      include: { author: { select: { id: true, name: true } } },
    }) as Promise<Array<ContentRow & { author?: { id: string; name: string } | null; createdAt: Date }>>,
  ]);

  const toItem = (
    targetType: ModerationTargetType,
    row: ContentRow & { author?: { id: string; name: string } | null },
  ): ModerationQueueItemDto => ({
    id: `${targetType.toLowerCase()}-${row.id}`,
    targetType,
    targetId: row.id,
    authorId: row.authorId,
    authorName: row.author?.name ?? "",
    body: row.body,
    // Estado real: un retirado apelado se muestra retirado, no «publicado».
    status: row.status,
    moderationReason: row.moderationReason ?? null,
    moderatedBy: row.moderatedBy ?? null,
    moderatedAt: row.moderatedAt ? new Date(row.moderatedAt).toISOString() : null,
    appealStatus: row.appealStatus ?? "NONE",
    openReports: reportCounts.get(`${targetType}:${row.id}`) ?? 0,
    createdAt: new Date(row.createdAt).toISOString(),
  });

  return [...posts.map((row) => toItem("POST", row)), ...comments.map((row) => toItem("COMMENT", row))]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, limit);
}
