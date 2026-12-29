/**
 * Publicaciones, comentarios, reacciones y guardados · Fase 2 Comunidad 2027.
 *
 * Todas las funciones devuelven un resultado discriminado (`ok: true/false`)
 * en lugar de lanzar: los `handler.ts` lo traducen a HTTP y los tests lo leen
 * sin try/catch. La comprobación de visibilidad es la misma del feed
 * (`postViewDenial`), de modo que el detalle y el listado nunca se contradicen.
 */
import { resolveDb, type CommunityDb } from "./db";
import { notifyModeration } from "./email";
import {
  AUTO_MODERATOR,
  COMMENT_FREQUENCY_LIMIT,
  FREQUENCY_WINDOW_MINUTES,
  POST_FREQUENCY_LIMIT,
  moderationFeatureEnabled,
  normalizeForDuplicate,
  reviewContent,
  verdictStatus,
} from "./moderation-policy";
import { loadViewerContext, postViewDenial, toAuthorDto, toPostDto, type PostRow } from "./feed";
import { notify } from "./notifications";
import type {
  CommunityCommentDto,
  CommunityPostDto,
  CommunityPostVisibility,
  CommunityReactionType,
} from "./types";

export type CommunityFailure = {
  ok: false;
  status: 400 | 403 | 404 | 409;
  error: string;
  code?: string;
};

export type CommunityResult<T> = { ok: true; data: T } | CommunityFailure;

export const POST_MAX_LENGTH = 2000;
export const COMMENT_MAX_LENGTH = 800;
export const POST_MAX_MEDIA = 4;

const POST_INCLUDE = (viewerId: string) => ({
  author: {
    select: {
      id: true,
      name: true,
      memberProfile: { select: { displayName: true, avatarUrl: true, visibility: true } },
    },
  },
  group: { select: { id: true, slug: true, name: true } },
  media: { orderBy: { position: "asc" as const } },
  reactions: { where: { customerId: viewerId }, select: { type: true } },
  savedBy: { where: { customerId: viewerId }, select: { id: true } },
});

const notFound = (error = "No encontramos esa publicación."): CommunityFailure => ({
  ok: false,
  status: 404,
  error,
  code: "NOT_FOUND",
});

const invalid = (error: string, code = "INVALID"): CommunityFailure => ({ ok: false, status: 400, error, code });

/**
 * Aplica el filtro previo (§13) y devuelve lo que hay que guardar.
 *
 * Con `FEATURE_DK_MODERATION` apagado todo se publica; con el flag encendido,
 * el veredicto decide entre `PUBLISHED`, `PENDING` (revisión humana) y `HIDDEN`
 * (riesgo alto). Nunca borra: la fila se guarda igual y su autora conserva el
 * contenido para editarlo o apelar.
 */
async function evaluateSubmission(
  client: CommunityDb,
  input: { authorId: string; body: string; kind: "post" | "comment" },
): Promise<{
  status: "PUBLISHED" | "PENDING" | "HIDDEN";
  moderationReason: string | null;
  moderatedBy: string | null;
  moderatedAt: Date | null;
}> {
  const clean = { status: "PUBLISHED" as const, moderationReason: null, moderatedBy: null, moderatedAt: null };
  if (!moderationFeatureEnabled()) return clean;

  const since = new Date(Date.now() - FREQUENCY_WINDOW_MINUTES * 60_000);
  const recent = (await (input.kind === "post"
    ? client.post.findMany({
        where: { authorId: input.authorId, createdAt: { gte: since }, status: { not: "REMOVED" } },
        select: { body: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      })
    : client.comment.findMany({
        where: { authorId: input.authorId, createdAt: { gte: since }, status: { not: "REMOVED" } },
        select: { body: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      }))) as Array<{ body: string }>;

  const normalized = normalizeForDuplicate(input.body);
  const duplicate = recent.some((row) => normalizeForDuplicate(row.body) === normalized);

  const verdict = reviewContent({
    body: input.body,
    recentCount: recent.length,
    frequencyLimit: input.kind === "post" ? POST_FREQUENCY_LIMIT : COMMENT_FREQUENCY_LIMIT,
    duplicate,
  });

  if (verdict.action === "PUBLISH") return clean;
  return {
    status: verdictStatus(verdict),
    moderationReason: verdict.reason,
    moderatedBy: AUTO_MODERATOR,
    moderatedAt: new Date(),
  };
}

export interface CreatePostInput {
  authorId: string;
  body: string;
  visibility?: CommunityPostVisibility;
  groupId?: string | null;
  media?: Array<{ type?: "IMAGE" | "VIDEO" | "LINK"; url: string; alt?: string }>;
}

/**
 * Publica en el feed o en un grupo. En modo `GROUP` exige que el grupo exista
 * y que la autora sea miembro; un grupo `PRIVATE` sin membresía se rechaza
 * igual que uno inexistente (no se filtra su existencia).
 */
export async function createPost(
  input: CreatePostInput,
  db?: CommunityDb,
): Promise<CommunityResult<CommunityPostDto>> {
  const client = resolveDb(db);
  const body = input.body?.trim() ?? "";
  if (!body) return invalid("Escribe algo antes de publicar.");
  if (body.length > POST_MAX_LENGTH) {
    return invalid(`La publicación no puede pasar de ${POST_MAX_LENGTH} caracteres.`);
  }
  const media = (input.media ?? []).filter((item) => item?.url);
  if (media.length > POST_MAX_MEDIA) {
    return invalid(`Adjunta como máximo ${POST_MAX_MEDIA} archivos.`);
  }

  const visibility: CommunityPostVisibility = input.visibility ?? "COMMUNITY";
  let groupId: string | null = null;

  if (visibility === "GROUP") {
    if (!input.groupId) return invalid("Elige el grupo donde publicar.");
    const membership = await client.groupMembership.findUnique({
      where: { groupId_customerId: { groupId: input.groupId, customerId: input.authorId } },
      select: { id: true },
    });
    if (!membership) {
      return {
        ok: false,
        status: 403,
        error: "Únete al grupo antes de publicar en él.",
        code: "NOT_GROUP_MEMBER",
      };
    }
    groupId = input.groupId;
  }

  const moderation = await evaluateSubmission(client, {
    authorId: input.authorId,
    body,
    kind: "post",
  });

  const created = await client.post.create({
    data: {
      authorId: input.authorId,
      body,
      visibility,
      groupId,
      ...moderation,
      ...(media.length > 0
        ? {
            media: {
              create: media.map((item, index) => ({
                type: item.type ?? "IMAGE",
                url: item.url,
                alt: item.alt ?? "",
                position: index,
              })),
            },
          }
        : {}),
    },
    include: POST_INCLUDE(input.authorId),
  });

  if (moderation.status !== "PUBLISHED") {
    // §13: la autora se entera de inmediato y por escrito, con el motivo y la
    // vía de apelación. El aviso nunca incluye datos de terceros.
    await notifyModeration({
      customerId: input.authorId,
      targetType: "POST",
      targetId: created.id,
      decision: moderation.status,
      reason: moderation.moderationReason,
      excerpt: body,
      postId: created.id,
    }, client).catch((error) => console.error("[community] Aviso de moderación:", error));
  }

  return { ok: true, data: toPostDto(created as PostRow, input.authorId) };
}

/** Detalle de una publicación, con las mismas reglas que el feed. */
export async function getPost(
  postId: string,
  viewerId: string,
  db?: CommunityDb,
): Promise<CommunityResult<CommunityPostDto>> {
  const client = resolveDb(db);
  const row = (await client.post.findUnique({
    where: { id: postId },
    include: POST_INCLUDE(viewerId),
  })) as PostRow | null;
  if (!row) return notFound();

  const context = await loadViewerContext(client, viewerId);
  const denial = postViewDenial(row, { viewerId, ...context });
  if (denial) return notFound();

  return { ok: true, data: toPostDto(row, viewerId) };
}

export interface UpdatePostInput {
  postId: string;
  viewerId: string;
  body?: string;
  visibility?: CommunityPostVisibility;
  groupId?: string | null;
}

/** Edita el texto o el destino. Solo la autora puede, y no si fue retirada. */
export async function updatePost(
  input: UpdatePostInput,
  db?: CommunityDb,
): Promise<CommunityResult<CommunityPostDto>> {
  const client = resolveDb(db);
  const row = (await client.post.findUnique({
    where: { id: input.postId },
    include: POST_INCLUDE(input.viewerId),
  })) as PostRow | null;
  if (!row) return notFound();
  if (row.authorId !== input.viewerId) {
    return { ok: false, status: 403, error: "Solo la autora puede editar esta publicación.", code: "FORBIDDEN" };
  }
  if (row.status === "REMOVED") return notFound();

  const body = input.body === undefined ? row.body : input.body.trim();
  if (!body) return invalid("La publicación no puede quedar vacía.");
  if (body.length > POST_MAX_LENGTH) {
    return invalid(`La publicación no puede pasar de ${POST_MAX_LENGTH} caracteres.`);
  }

  const visibility = input.visibility ?? row.visibility;
  let groupId = input.groupId === undefined ? row.groupId : input.groupId;
  if (visibility === "GROUP") {
    if (!groupId) return invalid("Elige el grupo donde publicar.");
    const membership = await client.groupMembership.findUnique({
      where: { groupId_customerId: { groupId, customerId: input.viewerId } },
      select: { id: true },
    });
    if (!membership) {
      return { ok: false, status: 403, error: "Únete al grupo antes de publicar en él.", code: "NOT_GROUP_MEMBER" };
    }
  } else {
    groupId = null;
  }

  const updated = await client.post.update({
    where: { id: input.postId },
    data: { body, visibility, groupId },
    include: POST_INCLUDE(input.viewerId),
  });
  return { ok: true, data: toPostDto(updated as PostRow, input.viewerId) };
}

/**
 * Retira una publicación (baja lógica: `REMOVED`). Se conserva la fila para no
 * romper comentarios, reacciones y reportes ya registrados.
 */
export async function removePost(
  postId: string,
  viewerId: string,
  db?: CommunityDb,
): Promise<CommunityResult<{ id: string }>> {
  const client = resolveDb(db);
  const row = (await client.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, status: true },
  })) as { id: string; authorId: string; status: string } | null;
  if (!row || row.status === "REMOVED") return notFound();
  if (row.authorId !== viewerId) {
    return { ok: false, status: 403, error: "Solo la autora puede retirar esta publicación.", code: "FORBIDDEN" };
  }

  await client.post.update({ where: { id: postId }, data: { status: "REMOVED" } });
  return { ok: true, data: { id: postId } };
}

/** Comprueba que quien mira puede ver el post y devuelve la fila. */
async function loadVisiblePost(
  client: CommunityDb,
  postId: string,
  viewerId: string,
): Promise<CommunityResult<{ row: PostRow; blockedIds: string[] }>> {
  const row = (await client.post.findUnique({
    where: { id: postId },
    include: POST_INCLUDE(viewerId),
  })) as PostRow | null;
  if (!row) return notFound();

  const context = await loadViewerContext(client, viewerId);
  const denial = postViewDenial(row, { viewerId, ...context });
  if (denial) return notFound();

  return { ok: true, data: { row, blockedIds: context.blockedIds } };
}

export interface AddCommentInput {
  postId: string;
  authorId: string;
  body: string;
  parentId?: string | null;
}

/**
 * Comenta una publicación visible. Mantiene `commentCount` (el feed no agrega
 * por fila) y avisa a la autora del post, nunca a quien comenta.
 */
export async function addComment(
  input: AddCommentInput,
  db?: CommunityDb,
): Promise<CommunityResult<CommunityCommentDto>> {
  const client = resolveDb(db);
  const body = input.body?.trim() ?? "";
  if (!body) return invalid("Escribe un comentario.");
  if (body.length > COMMENT_MAX_LENGTH) {
    return invalid(`El comentario no puede pasar de ${COMMENT_MAX_LENGTH} caracteres.`);
  }

  const visible = await loadVisiblePost(client, input.postId, input.authorId);
  if (!visible.ok) return visible;
  const { row } = visible.data;

  if (input.parentId) {
    const parent = (await client.comment.findUnique({
      where: { id: input.parentId },
      select: { id: true, postId: true },
    })) as { id: string; postId: string } | null;
    if (!parent || parent.postId !== input.postId) {
      return invalid("El comentario al que respondes ya no está disponible.", "PARENT_NOT_FOUND");
    }
  }

  const moderation = await evaluateSubmission(client, {
    authorId: input.authorId,
    body,
    kind: "comment",
  });

  const created = await client.comment.create({
    data: {
      postId: input.postId,
      authorId: input.authorId,
      body,
      parentId: input.parentId ?? null,
      ...moderation,
    },
    include: {
      author: {
        select: {
          id: true,
          name: true,
          memberProfile: { select: { displayName: true, avatarUrl: true, visibility: true } },
        },
      },
    },
  });

  // Un comentario en revisión no suma al contador ni avisa a la autora del
  // post: para el resto de la comunidad todavía no existe.
  if (moderation.status === "PUBLISHED") {
    await client.post.update({
      where: { id: input.postId },
      data: { commentCount: { increment: 1 } },
    });

    await notify(client, {
      customerId: row.authorId,
      actorId: input.authorId,
      type: "COMMENT",
      postId: input.postId,
      body: "comentó tu publicación",
    });
  } else {
    await notifyModeration({
      customerId: input.authorId,
      targetType: "COMMENT",
      targetId: created.id,
      decision: moderation.status,
      reason: moderation.moderationReason,
      excerpt: body,
      postId: input.postId,
    }, client).catch((error) => console.error("[community] Aviso de moderación:", error));
  }

  return {
    ok: true,
    data: {
      id: created.id,
      postId: created.postId,
      author: toAuthorDto(created.author, input.authorId),
      body: created.body,
      parentId: created.parentId ?? null,
      createdAt: new Date(created.createdAt).toISOString(),
      status: moderation.status,
      pending: moderation.status === "PENDING",
      moderationReason: moderation.moderationReason,
      canEdit: created.authorId === input.authorId,
    },
  };
}

/** Comentarios de una publicación, sin los de personas bloqueadas. */
export async function listComments(
  postId: string,
  viewerId: string,
  db?: CommunityDb,
): Promise<CommunityResult<CommunityCommentDto[]>> {
  const client = resolveDb(db);
  const visible = await loadVisiblePost(client, postId, viewerId);
  if (!visible.ok) return visible;
  const { blockedIds } = visible.data;

  const rows = await client.comment.findMany({
    where: {
      postId,
      // Lo propio en revisión u oculto sigue visible para su autora, con aviso.
      OR: [
        { status: "PUBLISHED" },
        { status: { in: ["PENDING", "HIDDEN"] }, authorId: viewerId },
      ],
      ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
    },
    orderBy: { createdAt: "asc" },
    include: {
      author: {
        select: {
          id: true,
          name: true,
          memberProfile: { select: { displayName: true, avatarUrl: true, visibility: true } },
        },
      },
    },
  });

  return {
    ok: true,
    data: rows.map((row) => ({
      id: row.id,
      postId: row.postId,
      author: toAuthorDto(row.author, viewerId),
      body: row.body,
      parentId: row.parentId ?? null,
      createdAt: new Date(row.createdAt).toISOString(),
      status: (row.status ?? "PUBLISHED") as "PUBLISHED" | "PENDING" | "HIDDEN",
      pending: row.status === "PENDING",
      moderationReason: row.moderationReason ?? null,
      canEdit: row.authorId === viewerId,
    })),
  };
}

export interface ToggleReactionResult {
  active: boolean;
  type: CommunityReactionType | null;
  count: number;
}

/**
 * Reacciona o retira la reacción (una sola por persona y publicación):
 *
 * - Sin reacción → se crea y sube el contador.
 * - Misma reacción → se retira y baja el contador.
 * - Reacción distinta → se cambia y el contador no se mueve.
 */
export async function toggleReaction(
  input: { postId: string; customerId: string; type: CommunityReactionType },
  db?: CommunityDb,
): Promise<CommunityResult<ToggleReactionResult>> {
  const client = resolveDb(db);
  const visible = await loadVisiblePost(client, input.postId, input.customerId);
  if (!visible.ok) return visible;
  const { row } = visible.data;

  const current = (await client.reaction.findUnique({
    where: { postId_customerId: { postId: input.postId, customerId: input.customerId } },
    select: { id: true, type: true },
  })) as { id: string; type: CommunityReactionType } | null;

  if (current && current.type === input.type) {
    await client.reaction.delete({ where: { id: current.id } });
    const updated = await client.post.update({
      where: { id: input.postId },
      data: { reactionCount: { decrement: 1 } },
      select: { reactionCount: true },
    });
    return { ok: true, data: { active: false, type: null, count: Math.max(0, updated.reactionCount) } };
  }

  if (current) {
    await client.reaction.update({ where: { id: current.id }, data: { type: input.type } });
    return { ok: true, data: { active: true, type: input.type, count: row.reactionCount } };
  }

  await client.reaction.create({
    data: { postId: input.postId, customerId: input.customerId, type: input.type },
  });
  const updated = await client.post.update({
    where: { id: input.postId },
    data: { reactionCount: { increment: 1 } },
    select: { reactionCount: true },
  });

  await notify(client, {
    customerId: row.authorId,
    actorId: input.customerId,
    type: "REACTION",
    postId: input.postId,
    body: "reaccionó a tu publicación",
  });

  return { ok: true, data: { active: true, type: input.type, count: updated.reactionCount } };
}

/** Quita la reacción si existe (idempotente). */
export async function clearReaction(
  input: { postId: string; customerId: string },
  db?: CommunityDb,
): Promise<CommunityResult<ToggleReactionResult>> {
  const client = resolveDb(db);
  const current = (await client.reaction.findUnique({
    where: { postId_customerId: { postId: input.postId, customerId: input.customerId } },
    select: { id: true },
  })) as { id: string } | null;

  if (!current) {
    const post = (await client.post.findUnique({
      where: { id: input.postId },
      select: { reactionCount: true },
    })) as { reactionCount: number } | null;
    return { ok: true, data: { active: false, type: null, count: post?.reactionCount ?? 0 } };
  }

  await client.reaction.delete({ where: { id: current.id } });
  const updated = await client.post.update({
    where: { id: input.postId },
    data: { reactionCount: { decrement: 1 } },
    select: { reactionCount: true },
  });
  return { ok: true, data: { active: false, type: null, count: Math.max(0, updated.reactionCount) } };
}

/** Guarda una publicación (idempotente). */
export async function savePost(
  input: { postId: string; customerId: string },
  db?: CommunityDb,
): Promise<CommunityResult<{ saved: boolean }>> {
  const client = resolveDb(db);
  const visible = await loadVisiblePost(client, input.postId, input.customerId);
  if (!visible.ok) return visible;

  const existing = await client.savedPost.findUnique({
    where: { postId_customerId: { postId: input.postId, customerId: input.customerId } },
    select: { id: true },
  });
  if (!existing) {
    await client.savedPost.create({ data: { postId: input.postId, customerId: input.customerId } });
  }
  return { ok: true, data: { saved: true } };
}

/** Quita el guardado (idempotente). */
export async function unsavePost(
  input: { postId: string; customerId: string },
  db?: CommunityDb,
): Promise<CommunityResult<{ saved: boolean }>> {
  const client = resolveDb(db);
  await client.savedPost.deleteMany({
    where: { postId: input.postId, customerId: input.customerId },
  });
  return { ok: true, data: { saved: false } };
}
