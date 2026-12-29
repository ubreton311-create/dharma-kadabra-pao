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

/**
 * Estados editoriales que la UI puede llegar a mostrar. `REMOVED` no aparece
 * nunca (ni para su autora), por eso queda fuera del DTO visible.
 *
 * El ocultado automático por número de reportes se retiró (§13): un contador
 * no decide visibilidad. Solo el filtro previo oculta de inmediato, y únicamente
 * ante amenazas, datos personales expuestos o riesgo alto.
 */
export const COMMUNITY_CONTENT_STATUSES = ["PUBLISHED", "PENDING", "HIDDEN"] as const;
export type CommunityContentStatus = (typeof COMMUNITY_CONTENT_STATUSES)[number];

export const CONTENT_STATUS_LABELS: Readonly<Record<CommunityContentStatus | "REMOVED", string>> = {
  PUBLISHED: "Publicado",
  PENDING: "En revisión",
  HIDDEN: "Oculto por moderación",
  REMOVED: "Retirado",
};

/** Ventana para apelar una decisión de moderación (§13). */
export const APPEAL_WINDOW_DAYS = 15;

/** Etiquetas de las señales del filtro previo, en lenguaje de la clienta. */
export const MODERATION_SIGNAL_LABELS = {
  THREATS: "amenaza",
  PII: "datos personales expuestos",
  SPAM: "spam o promoción",
  LINKS: "enlaces repetidos",
  INSULTS: "insultos",
  FREQUENCY: "demasiadas publicaciones seguidas",
  DUPLICATE: "publicación repetida",
} as const;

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
  /** Estado editorial visible para quien mira. */
  status: CommunityContentStatus;
  /** Solo para la autora: la moderación ocultó la publicación. */
  hidden: boolean;
  /** Solo para la autora: el filtro previo la dejó en revisión. */
  pending: boolean;
  /** Motivo que verá la autora (nunca datos de quien reportó). */
  moderationReason: string | null;
  canEdit: boolean;
}

export interface CommunityCommentDto {
  id: string;
  postId: string;
  author: CommunityAuthorDto;
  body: string;
  parentId: string | null;
  createdAt: string;
  status: CommunityContentStatus;
  /** Solo para la autora: el comentario espera revisión. */
  pending: boolean;
  moderationReason: string | null;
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

/** Elemento de la cola de moderación (panel administrativo). */
export interface ModerationQueueItemDto {
  id: string;
  targetType: "POST" | "COMMENT";
  targetId: string;
  authorId: string;
  authorName: string;
  body: string;
  // La cola es superficie de staff: a diferencia del DTO visible para la
  // miembro, aquí sí puede aparecer `REMOVED` (retirado y apelado).
  status: CommunityContentStatus | "REMOVED";
  moderationReason: string | null;
  moderatedBy: string | null;
  moderatedAt: string | null;
  appealStatus: "NONE" | "REQUESTED" | "UPHELD" | "OVERTURNED";
  openReports: number;
  createdAt: string;
}

/** Invitación de un solo uso (§3). El token en claro solo se devuelve al crearla. */
export interface CommunityInviteDto {
  id: string;
  email: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface CommunityWaitlistDto {
  id: string;
  email: string;
  note: string;
  status: "PENDING" | "INVITED" | "REJECTED" | "ARCHIVED";
  invitedAt: string | null;
  createdAt: string;
}

export interface CommunityModeratorDto {
  id: string;
  customerId: string;
  displayName: string;
  grantedBy: string;
  grantedAt: string;
  revokedAt: string | null;
  reason: string;
}

export interface FeedPage {
  posts: CommunityPostDto[];
  /** Cursor opaco para la página siguiente, o `null` si no hay más. */
  nextCursor: string | null;
}
