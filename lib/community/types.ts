/**
 * Tipos y constantes del feed · Fase 2 Comunidad 2027.
 *
 * Módulo isomorfo (cliente y servidor): no importa Prisma ni nada de Node.
 * Los enums replican 1:1 los de `prisma/schema.prisma` para que la UI y los
 * `handler.ts` hablen el mismo vocabulario sin arrastrar el cliente generado
 * al bundle del navegador.
 */

export const COMMUNITY_POST_VISIBILITIES = ["COMMUNITY", "GROUP"] as const;
export type CommunityPostVisibility = (typeof COMMUNITY_POST_VISIBILITIES)[number];

export const COMMUNITY_REACTION_TYPES = ["LIKE", "LOVE", "CELEBRATE", "INSIGHT"] as const;
export type CommunityReactionType = (typeof COMMUNITY_REACTION_TYPES)[number];

export const COMMUNITY_GROUP_VISIBILITIES = ["PUBLIC", "MEMBERS", "PRIVATE"] as const;
export type CommunityGroupVisibility = (typeof COMMUNITY_GROUP_VISIBILITIES)[number];

export const COMMUNITY_REPORT_REASONS = [
  "SPAM",
  "HARASSMENT",
  "MISINFORMATION",
  "INAPPROPRIATE",
  "OTHER",
] as const;
export type CommunityReportReason = (typeof COMMUNITY_REPORT_REASONS)[number];

export const COMMUNITY_REPORT_TARGETS = ["POST", "COMMENT", "MEMBER"] as const;
export type CommunityReportTarget = (typeof COMMUNITY_REPORT_TARGETS)[number];

export const COMMUNITY_NOTIFICATION_TYPES = [
  "COMMENT",
  "REACTION",
  "GROUP_JOIN",
  "MODERATION",
] as const;
export type CommunityNotificationType = (typeof COMMUNITY_NOTIFICATION_TYPES)[number];

/** A los 3 reportes abiertos distintos el contenido se oculta solo. */
export const REPORT_AUTO_HIDE_THRESHOLD = 3;

/** Tope de publicaciones por página del feed. */
export const FEED_PAGE_SIZE = 10;
export const FEED_MAX_PAGE_SIZE = 30;

/** Nombre visible cuando el perfil es privado o no existe. */
export const HIDDEN_MEMBER_LABEL = "Miembro de la comunidad";

/** Etiquetas para la UI (español, sin jerga técnica). */
export const REACTION_LABELS: Readonly<Record<CommunityReactionType, string>> = {
  LIKE: "Me resuena",
  LOVE: "Con amor",
  CELEBRATE: "Celebro",
  INSIGHT: "Me ilumina",
};

export const REACTION_GLYPHS: Readonly<Record<CommunityReactionType, string>> = {
  LIKE: "✦",
  LOVE: "♥",
  CELEBRATE: "☀",
  INSIGHT: "☾",
};

export const REPORT_REASON_LABELS: Readonly<Record<CommunityReportReason, string>> = {
  SPAM: "Spam o promoción",
  HARASSMENT: "Acoso o ataque",
  MISINFORMATION: "Información falsa",
  INAPPROPRIATE: "Contenido inapropiado",
  OTHER: "Otro motivo",
};

export const GROUP_VISIBILITY_LABELS: Readonly<Record<CommunityGroupVisibility, string>> = {
  PUBLIC: "Abierto",
  MEMBERS: "Solo miembros",
  PRIVATE: "Por invitación",
};

/** Autora de un post o comentario, ya resuelta para pintar. */
export interface CommunityAuthorDto {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  /** Iniciales para el avatar sin imagen. */
  initials: string;
  /** El perfil es privado: se muestra `HIDDEN_MEMBER_LABEL` a las demás. */
  isPrivate: boolean;
  /** `true` cuando quien mira es la propia autora. */
  isViewer: boolean;
}

export interface PostMediaDto {
  id: string;
  type: "IMAGE" | "VIDEO" | "LINK";
  url: string;
  alt: string;
  position: number;
}

export interface CommunityGroupRefDto {
  id: string;
  slug: string;
  name: string;
}

export interface CommunityPostDto {
  id: string;
  author: CommunityAuthorDto;
  body: string;
  visibility: CommunityPostVisibility;
  group: CommunityGroupRefDto | null;
  media: PostMediaDto[];
  createdAt: string;
  commentCount: number;
  reactionCount: number;
  /** Reacción de quien mira, o `null`. */
  myReaction: CommunityReactionType | null;
  saved: boolean;
  /** Solo para la autora: la moderación ocultó la publicación. */
  hidden: boolean;
  canEdit: boolean;
}

export interface CommunityCommentDto {
  id: string;
  postId: string;
  author: CommunityAuthorDto;
  body: string;
  parentId: string | null;
  createdAt: string;
  canEdit: boolean;
}

export interface CommunityGroupDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  coverUrl: string | null;
  visibility: CommunityGroupVisibility;
  memberCount: number;
  isMember: boolean;
  /** `true` si quien mira creó el grupo. */
  isOwner: boolean;
  createdAt: string;
}

export interface CommunityNotificationDto {
  id: string;
  type: CommunityNotificationType;
  body: string;
  postId: string | null;
  groupId: string | null;
  actor: CommunityAuthorDto | null;
  read: boolean;
  createdAt: string;
}

export interface BlockedMemberDto {
  id: string;
  customerId: string;
  displayName: string;
  blockedAt: string;
}

export interface FeedPage {
  posts: CommunityPostDto[];
  /** Cursor opaco para la página siguiente, o `null` si no hay más. */
  nextCursor: string | null;
}
