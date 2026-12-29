/**
 * Feed privado · Fase 2 Comunidad 2027.
 *
 * Aquí vive la única definición de «qué puede ver quién». Las reglas son
 * deliberadamente explícitas y puras (`buildPostWhere`, `canViewPost`,
 * `toAuthorDto`) para poder probarlas sin base de datos; `listFeed` es la
 * parte que consulta.
 *
 * Reglas de visibilidad del feed:
 *
 * - `PUBLISHED` para todo el mundo. `PENDING` (en revisión) y `HIDDEN`
 *   (oculto por moderación) solo los ve **su autora**, con el aviso y el motivo;
 *   `REMOVED` no se ve en ningún sitio, ni siquiera para ella.
 * - Quien bloqueó y quien fue bloqueado dejan de verse en AMBAS direcciones.
 * - Una publicación `GROUP` solo se ve si eres miembro de ese grupo.
 * - Una publicación `COMMUNITY` la ve cualquier miembro con `COMMUNITY_ACCESS`.
 */
import { resolveDb, type CommunityDb } from "./db";
import {
  FEED_MAX_PAGE_SIZE,
  FEED_PAGE_SIZE,
  HIDDEN_MEMBER_LABEL,
  type CommunityAuthorDto,
  type CommunityPostDto,
  type CommunityReactionType,
  type FeedPage,
} from "./types";

/** Autor tal como llega de Prisma con el perfil extendido incluido. */
export interface AuthorRow {
  id: string;
  name: string;
  memberProfile?: {
    displayName: string;
    avatarUrl: string | null;
    visibility: "PUBLIC" | "MEMBERS" | "PRIVATE";
  } | null;
}

/** Fila de `Post` con las relaciones que pinta el feed. */
export interface PostRow {
  id: string;
  authorId: string;
  groupId: string | null;
  body: string;
  visibility: "COMMUNITY" | "GROUP";
  status: "PUBLISHED" | "PENDING" | "HIDDEN" | "REMOVED";
  moderationReason?: string | null;
  moderatedBy?: string | null;
  moderatedAt?: Date | null;
  appealStatus?: "NONE" | "REQUESTED" | "UPHELD" | "OVERTURNED" | null;
  commentCount: number;
  reactionCount: number;
  createdAt: Date;
  author: AuthorRow;
  group?: { id: string; slug: string; name: string } | null;
  media?: Array<{ id: string; type: "IMAGE" | "VIDEO" | "LINK"; url: string; alt: string; position: number }>;
  reactions?: Array<{ type: CommunityReactionType }>;
  savedBy?: Array<{ id: string }>;
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Nombre visible de una autora. Un perfil `PRIVATE` se reduce a la etiqueta
 * neutra para el resto de la comunidad (la propia autora sí se ve a sí misma);
 * sin perfil se cae al nombre de la cuenta.
 */
export function toAuthorDto(author: AuthorRow, viewerId: string): CommunityAuthorDto {
  const isViewer = author.id === viewerId;
  const profile = author.memberProfile ?? null;
  const isPrivate = profile?.visibility === "PRIVATE";
  const baseName = profile?.displayName?.trim() || author.name?.trim() || HIDDEN_MEMBER_LABEL;
  const displayName = isPrivate && !isViewer ? HIDDEN_MEMBER_LABEL : baseName;

  return {
    id: author.id,
    displayName,
    avatarUrl: isPrivate && !isViewer ? null : (profile?.avatarUrl ?? null),
    initials: initialsOf(displayName),
    isPrivate,
    isViewer,
  };
}

/** Tope de página: nunca más de `FEED_MAX_PAGE_SIZE`. */
export function clampPageSize(raw?: number | null): number {
  if (!raw || !Number.isFinite(raw) || raw <= 0) return FEED_PAGE_SIZE;
  return Math.min(Math.floor(raw), FEED_MAX_PAGE_SIZE);
}

export interface FeedWhereOptions {
  viewerId: string;
  /** Personas ocultas en ambas direcciones (bloqueos). */
  blockedIds: readonly string[];
  /** Grupos de los que quien mira es miembro. */
  memberGroupIds: readonly string[];
  /** Limita el feed a un grupo concreto. */
  groupId?: string | null;
}

/**
 * `where` de Prisma para el feed. Puro: el mismo objeto se usa en el feed
 * general, en la página de un grupo y en el listado de una autora.
 */
export function buildPostWhere({
  viewerId,
  blockedIds,
  memberGroupIds,
  groupId,
}: FeedWhereOptions): Record<string, unknown> {
  const where: Record<string, unknown> = {};

  if (blockedIds.length > 0) where.authorId = { notIn: [...blockedIds] };

  if (groupId) {
    where.groupId = groupId;
    where.visibility = "GROUP";
    // En el feed del grupo, lo que está en revisión u oculto solo lo ve su autora.
    where.OR = [
      { status: "PUBLISHED" },
      { status: { in: ["PENDING", "HIDDEN"] }, authorId: viewerId },
    ];
    return where;
  }

  where.OR = [
    { status: "PUBLISHED", visibility: "COMMUNITY" },
    { status: "PUBLISHED", visibility: "GROUP", groupId: { in: [...memberGroupIds] } },
    // Una publicación propia de un grupo al que ya no perteneces se sigue
    // mostrando: es tuya y no depende de la membresía.
    { status: "PUBLISHED", visibility: "GROUP", authorId: viewerId },
    // Lo propio en revisión u oculto sigue visible para su autora, con aviso.
    { status: "PENDING", authorId: viewerId },
    { status: "HIDDEN", authorId: viewerId },
  ];

  return where;
}

export interface PostViewContext {
  viewerId: string;
  blockedIds: readonly string[];
  memberGroupIds: readonly string[];
}

export type PostViewDenial = "REMOVED" | "PENDING" | "HIDDEN" | "BLOCKED" | "NOT_GROUP_MEMBER";

/** `null` si se puede ver; si no, el motivo (para responder 404/403). */
export function postViewDenial(
  post: Pick<PostRow, "authorId" | "status" | "visibility" | "groupId">,
  context: PostViewContext,
): PostViewDenial | null {
  if (post.status === "REMOVED") return "REMOVED";
  if (post.status === "PENDING" && post.authorId !== context.viewerId) return "PENDING";
  if (post.status === "HIDDEN" && post.authorId !== context.viewerId) return "HIDDEN";
  if (context.blockedIds.includes(post.authorId)) return "BLOCKED";
  if (post.visibility === "GROUP") {
    if (!post.groupId) return "NOT_GROUP_MEMBER";
    if (!context.memberGroupIds.includes(post.groupId)) return "NOT_GROUP_MEMBER";
  }
  return null;
}

/** Convierte la fila de Prisma en el DTO que consume la UI. */
export function toPostDto(post: PostRow, viewerId: string): CommunityPostDto {
  const myReaction = post.reactions?.[0]?.type ?? null;
  return {
    id: post.id,
    author: toAuthorDto(post.author, viewerId),
    body: post.body,
    visibility: post.visibility,
    group: post.group ? { id: post.group.id, slug: post.group.slug, name: post.group.name } : null,
    media: (post.media ?? []).map((item) => ({
      id: item.id,
      type: item.type,
      url: item.url,
      alt: item.alt,
      position: item.position,
    })),
    createdAt: post.createdAt.toISOString(),
    commentCount: post.commentCount,
    reactionCount: post.reactionCount,
    myReaction,
    saved: (post.savedBy?.length ?? 0) > 0,
    status: post.status === "REMOVED" ? "HIDDEN" : post.status,
    hidden: post.status === "HIDDEN",
    pending: post.status === "PENDING",
    moderationReason: post.moderationReason ?? null,
    canEdit: post.authorId === viewerId && post.status !== "REMOVED",
  };
}

/** Ids de las personas bloqueadas, en ambas direcciones. */
export async function loadBlockedIds(db: CommunityDb, viewerId: string): Promise<string[]> {
  const rows = await db.userBlock.findMany({
    where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
    select: { blockerId: true, blockedId: true },
  });
  const ids = new Set<string>();
  for (const row of rows) {
    ids.add(row.blockerId === viewerId ? row.blockedId : row.blockerId);
  }
  return [...ids];
}

/** Grupos en los que participa quien mira. */
export async function loadMemberGroupIds(db: CommunityDb, viewerId: string): Promise<string[]> {
  const rows = await db.groupMembership.findMany({
    where: { customerId: viewerId },
    select: { groupId: true },
  });
  return [...new Set(rows.map((row: { groupId: string }) => row.groupId))];
}

export async function loadViewerContext(
  db: CommunityDb,
  viewerId: string,
): Promise<{ blockedIds: string[]; memberGroupIds: string[] }> {
  const [blockedIds, memberGroupIds] = await Promise.all([
    loadBlockedIds(db, viewerId),
    loadMemberGroupIds(db, viewerId),
  ]);
  return { blockedIds, memberGroupIds };
}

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

export interface ListFeedOptions {
  viewerId: string;
  groupId?: string | null;
  cursor?: string | null;
  limit?: number | null;
  /** Autor concreto (p. ej. el perfil de una miembro). */
  authorId?: string | null;
}

/**
 * Página de feed. Paginación por cursor (`id` de la última publicación): no
 * usa `offset`, así que insertar arriba no duplica filas entre páginas.
 */
export async function listFeed(
  options: ListFeedOptions,
  db?: CommunityDb,
): Promise<FeedPage> {
  const client = resolveDb(db);
  const { viewerId } = options;
  const limit = clampPageSize(options.limit);
  const context = await loadViewerContext(client, viewerId);

  // Un feed de grupo solo se sirve a quien puede entrar: sin membresía, un
  // grupo `MEMBERS`/`PRIVATE` devuelve página vacía (nunca sus publicaciones).
  if (options.groupId) {
    const group = (await client.communityGroup.findUnique({
      where: { id: options.groupId },
      select: { id: true, visibility: true },
    })) as { id: string; visibility: "PUBLIC" | "MEMBERS" | "PRIVATE" } | null;
    const isMember = context.memberGroupIds.includes(options.groupId);
    if (!group) return { posts: [], nextCursor: null };
    if (!isMember && group.visibility !== "PUBLIC") return { posts: [], nextCursor: null };
  }

  const where = buildPostWhere({
    viewerId,
    blockedIds: context.blockedIds,
    memberGroupIds: context.memberGroupIds,
    groupId: options.groupId,
  });
  if (options.authorId) where.authorId = options.authorId;

  const rows: PostRow[] = await client.post.findMany({
    where,
    include: POST_INCLUDE(viewerId),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
  });

  const page = rows.slice(0, limit);
  return {
    posts: page.map((row) => toPostDto(row, viewerId)),
    nextCursor: rows.length > limit ? (page[page.length - 1]?.id ?? null) : null,
  };
}
