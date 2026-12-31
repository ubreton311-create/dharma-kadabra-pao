/**
 * Avisos de la Red Holística · PR 4.
 *
 * Modelo propio `HolisticNotification` (sin tocar `CommunityNotification` ni el
 * digest del feed). El correo reutiliza `EmailOutbox` con
 * `category = "holistica"`: se encola en `PENDING` y nunca se marca como
 * enviado si no hay `RESEND_API_KEY` (modo outbox honesto, sin fingir envíos).
 */
import { queueEmail } from "../community/email";

export const KINDS_HOLISTICAS = [
  "MATCH_MUTUAL",
  "NEW_MESSAGE",
  "RESERVATION_CONFIRMED",
  "RESERVATION_CANCELLED",
  "HOUSE_APPLICATION_APPROVED",
  "HOUSE_APPLICATION_REJECTED",
  // PR 6 · Cozy proactivo: seguimiento tras reserva, círculo o lección.
  "COZY_FOLLOWUP",
] as const;
export type HolisticKind = (typeof KINDS_HOLISTICAS)[number];

export const KIND_LABEL: Record<HolisticKind, string> = {
  MATCH_MUTUAL: "Match consciente",
  NEW_MESSAGE: "Nuevo mensaje",
  RESERVATION_CONFIRMED: "Reserva confirmada",
  RESERVATION_CANCELLED: "Reserva cancelada",
  HOUSE_APPLICATION_APPROVED: "Solicitud aprobada",
  HOUSE_APPLICATION_REJECTED: "Solicitud rechazada",
  COZY_FOLLOWUP: "Cozy · seguimiento",
};

export interface FilaNotificacionHolistica {
  id: string;
  customerId: string;
  kind: string;
  title: string;
  body: string;
  targetUrl: string | null;
  actorId: string | null;
  conversationId: string | null;
  readAt: Date | string | null;
  emailedAt: Date | string | null;
  createdAt: Date | string;
}

export interface NotificacionHolisticaVista {
  id: string;
  kind: string;
  label: string;
  title: string;
  body: string;
  targetUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificacionDelegate {
  create(args: { data: Record<string, unknown> }): Promise<FilaNotificacionHolistica>;
  findMany?(args?: Record<string, unknown>): Promise<FilaNotificacionHolistica[]>;
  update?(args: { where: { id: string }; data: Record<string, unknown> }): Promise<FilaNotificacionHolistica>;
  updateMany?(args: Record<string, unknown>): Promise<{ count: number }>;
  count?(args?: Record<string, unknown>): Promise<number>;
}

/** Forma estrecha: encaja PrismaClient y los dobles estructurales de pruebas. */
export interface NotificacionDb {
  holisticNotification?: NotificacionDelegate;
  customer?: {
    findUnique?(args: Record<string, unknown>): Promise<{ id: string; email?: string | null } | null>;
  };
  emailOutbox?: { create(args: { data: Record<string, unknown> }): Promise<unknown> };
}

export interface EntradaNotificacion {
  customerId: string;
  kind: HolisticKind;
  title: string;
  body?: string;
  targetUrl?: string | null;
  actorId?: string | null;
  conversationId?: string | null;
  /** Correo destino opcional: si no se conoce, se busca en Customer. */
  email?: string | null;
  /** Clave de idempotencia estable para no duplicar avisos por reintentos. */
  idempotencyKey?: string;
}

export function aVistaNotificacion(fila: FilaNotificacionHolistica): NotificacionHolisticaVista {
  return {
    id: fila.id,
    kind: fila.kind,
    label: KIND_LABEL[fila.kind as HolisticKind] ?? "Red Holística",
    title: fila.title,
    body: fila.body ?? "",
    targetUrl: fila.targetUrl ?? null,
    readAt: fila.readAt ? new Date(fila.readAt).toISOString() : null,
    createdAt: fila.createdAt ? new Date(fila.createdAt).toISOString() : "",
  };
}

/**
 * Crea el aviso interno y encola (sin enviar) un correo en la misma cola con
 * categoría «holistica». Los fallos de correo nunca rompen la acción principal.
 */
export async function crearNotificacionHolistica(
  db: NotificacionDb | null,
  entrada: EntradaNotificacion,
): Promise<boolean> {
  if (!db?.holisticNotification || !entrada.customerId) return false;
  try {
    await db.holisticNotification.create({
      data: {
        customerId: entrada.customerId,
        kind: entrada.kind,
        title: entrada.title.slice(0, 160),
        body: (entrada.body ?? "").slice(0, 400),
        targetUrl: entrada.targetUrl ?? null,
        actorId: entrada.actorId ?? null,
        conversationId: entrada.conversationId ?? null,
      },
    });

    let to = entrada.email ?? null;
    if (!to && db.customer?.findUnique) {
      const fila = await db.customer.findUnique({ where: { id: entrada.customerId }, select: { email: true } });
      to = fila?.email ?? null;
    }
    if (to && db.emailOutbox) {
      const clave = entrada.idempotencyKey ?? `holistica:${entrada.kind}:${entrada.customerId}:${entrada.conversationId ?? entrada.targetUrl ?? ""}`;
      await queueEmail(db as never, {
        to,
        subject: entrada.title.slice(0, 160),
        template: "HOLISTICA_NOTICE",
        category: "holistica",
        payload: {
          title: entrada.title.slice(0, 160),
          body: (entrada.body ?? "").slice(0, 400),
          targetUrl: entrada.targetUrl ?? "/mi-cuenta/notificaciones",
        },
        idempotencyKey: clave.slice(0, 180),
      });
    }
    return true;
  } catch (error) {
    console.warn("[holistica/notifications] No se pudo crear el aviso:", error);
    return false;
  }
}

/** Lista los avisos propios (nunca ajenos), más recientes primero. */
export async function listarNotificacionesHolisticas(
  db: NotificacionDb | null,
  customerId: string,
  take = 60,
): Promise<NotificacionHolisticaVista[]> {
  if (!db?.holisticNotification?.findMany || !customerId) return [];
  try {
    const filas = await db.holisticNotification.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(take, 1), 100),
    });
    return filas.map(aVistaNotificacion);
  } catch (error) {
    console.warn("[holistica/notifications] Sin lectura de avisos:", error);
    return [];
  }
}

export async function contarNoLeidasHolisticas(db: NotificacionDb | null, customerId: string): Promise<number> {
  if (!db?.holisticNotification?.count || !customerId) return 0;
  try {
    return await db.holisticNotification.count({ where: { customerId, readAt: null } });
  } catch {
    return 0;
  }
}

/** Marca como leídos solo los avisos propios (o uno concreto de la persona). */
export async function marcarNotificacionesHolisticas(
  db: NotificacionDb | null,
  customerId: string,
  id?: string,
): Promise<number> {
  if (!db?.holisticNotification || !customerId) return 0;
  const where = id ? { customerId, id, readAt: null } : { customerId, readAt: null };
  try {
    if (db.holisticNotification.updateMany) {
      const res = await db.holisticNotification.updateMany({ where, data: { readAt: new Date() } });
      return res.count;
    }
    if (db.holisticNotification.findMany && db.holisticNotification.update) {
      const pendientes = await db.holisticNotification.findMany({ where });
      for (const fila of pendientes) {
        await db.holisticNotification.update({ where: { id: fila.id }, data: { readAt: new Date() } });
      }
      return pendientes.length;
    }
    return 0;
  } catch (error) {
    console.warn("[holistica/notifications] No se pudieron marcar los avisos:", error);
    return 0;
  }
}
