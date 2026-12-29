/**
 * Avisos internos del feed · Fase 2 Comunidad 2027.
 *
 * No envían correo ni push: son la campanita dentro de `/mi-cuenta/comunidad`.
 * `notify()` nunca avisa a quien hizo la acción (comentarse a sí misma no
 * genera ruido) y jamás rompe la acción principal: si el aviso falla, se
 * registra y se sigue.
 */
import { resolveDb, type CommunityDb } from "./db";
import { toAuthorDto } from "./feed";
import type { CommunityNotificationDto, CommunityNotificationType } from "./types";

export interface NotifyInput {
  customerId: string;
  actorId?: string | null;
  type: CommunityNotificationType;
  postId?: string | null;
  groupId?: string | null;
  body?: string;
}

/** Crea un aviso para `customerId`. Devuelve `null` si no aplica. */
export async function notify(db: CommunityDb, input: NotifyInput): Promise<{ id: string } | null> {
  if (!input.customerId) return null;
  if (input.actorId && input.actorId === input.customerId) return null;

  try {
    const row = await db.communityNotification.create({
      data: {
        customerId: input.customerId,
        actorId: input.actorId ?? null,
        type: input.type,
        postId: input.postId ?? null,
        groupId: input.groupId ?? null,
        body: input.body ?? "",
      },
      select: { id: true },
    });
    return { id: row.id };
  } catch (error) {
    console.error("[community] No se pudo crear el aviso:", error);
    return null;
  }
}

export interface NotificationList {
  notifications: CommunityNotificationDto[];
  unread: number;
}

/** Avisos de quien mira, más recientes primero. */
export async function listNotifications(
  viewerId: string,
  options: { limit?: number; onlyUnread?: boolean } = {},
  db?: CommunityDb,
): Promise<NotificationList> {
  const client = resolveDb(db);
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);

  const [rows, unread] = await Promise.all([
    client.communityNotification.findMany({
      where: { customerId: viewerId, ...(options.onlyUnread ? { readAt: null } : {}) },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            memberProfile: { select: { displayName: true, avatarUrl: true, visibility: true } },
          },
        },
      },
    }),
    client.communityNotification.count({ where: { customerId: viewerId, readAt: null } }),
  ]);

  return {
    unread,
    notifications: rows.map((row) => ({
      id: row.id,
      type: row.type,
      body: row.body,
      postId: row.postId ?? null,
      groupId: row.groupId ?? null,
      actor: row.actor ? toAuthorDto(row.actor, viewerId) : null,
      read: row.readAt !== null && row.readAt !== undefined,
      createdAt: new Date(row.createdAt).toISOString(),
    })),
  };
}

/** Marca como leídos todos los avisos (o solo los indicados). */
export async function markNotificationsRead(
  viewerId: string,
  ids?: readonly string[],
  db?: CommunityDb,
): Promise<{ updated: number }> {
  const client = resolveDb(db);
  const result = await client.communityNotification.updateMany({
    where: {
      customerId: viewerId,
      readAt: null,
      ...(ids && ids.length > 0 ? { id: { in: [...ids] } } : {}),
    },
    data: { readAt: new Date() },
  });
  return { updated: result.count };
}
