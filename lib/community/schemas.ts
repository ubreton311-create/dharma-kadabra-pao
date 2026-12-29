/**
 * Validación compartida · Fase 2 Comunidad 2027.
 *
 * Los `handler.ts` validan con estos esquemas antes de llamar a los servicios,
 * y la UI reutiliza las mismas constantes (topes de longitud, tipos de
 * reacción) para que cliente y servidor nunca discrepen.
 */
import { z } from "zod";
import { COMMENT_MAX_LENGTH, POST_MAX_LENGTH, POST_MAX_MEDIA } from "./posts";
import {
  COMMUNITY_GROUP_VISIBILITIES,
  COMMUNITY_POST_VISIBILITIES,
  COMMUNITY_REACTION_TYPES,
  COMMUNITY_REPORT_REASONS,
  COMMUNITY_REPORT_TARGETS,
} from "./types";

export const mediaSchema = z.object({
  type: z.enum(["IMAGE", "VIDEO", "LINK"]).default("IMAGE"),
  url: z.string().trim().url("Cada archivo necesita una dirección válida.").max(2048),
  alt: z.string().trim().max(200).default(""),
});

export const createPostSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, "Escribe algo antes de publicar.")
      .max(POST_MAX_LENGTH, `La publicación no puede pasar de ${POST_MAX_LENGTH} caracteres.`),
    visibility: z.enum(COMMUNITY_POST_VISIBILITIES).default("COMMUNITY"),
    groupId: z.string().trim().min(1).nullable().optional(),
    media: z.array(mediaSchema).max(POST_MAX_MEDIA).default([]),
  })
  .refine((value) => value.visibility !== "GROUP" || Boolean(value.groupId), {
    message: "Elige el grupo donde publicar.",
    path: ["groupId"],
  });

export const updatePostSchema = z.object({
  body: z.string().trim().min(1).max(POST_MAX_LENGTH).optional(),
  visibility: z.enum(COMMUNITY_POST_VISIBILITIES).optional(),
  groupId: z.string().trim().min(1).nullable().optional(),
});

export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Escribe un comentario.")
    .max(COMMENT_MAX_LENGTH, `El comentario no puede pasar de ${COMMENT_MAX_LENGTH} caracteres.`),
  parentId: z.string().trim().min(1).nullable().optional(),
});

export const reactionSchema = z.object({
  // Sin `type`, reaccionar equivale al pulgar de siempre.
  type: z.enum(COMMUNITY_REACTION_TYPES).default("LIKE"),
});

export const reportSchema = z.object({
  targetType: z.enum(COMMUNITY_REPORT_TARGETS),
  targetId: z.string().trim().min(1, "Falta el contenido reportado."),
  reason: z.enum(COMMUNITY_REPORT_REASONS),
  details: z.string().trim().max(500).default(""),
});

export const blockSchema = z.object({
  customerId: z.string().trim().min(1, "Falta la persona a bloquear."),
});

export const groupSchema = z.object({
  name: z.string().trim().min(3, "El nombre del grupo es demasiado corto.").max(60),
  description: z.string().trim().max(400).default(""),
  visibility: z.enum(COMMUNITY_GROUP_VISIBILITIES).default("MEMBERS"),
  slug: z.string().trim().max(48).optional(),
  coverUrl: z.string().trim().url().max(2048).nullable().optional(),
});

/** Decisión de moderación (panel): exige motivo escrito. */
export const moderationDecisionSchema = z.object({
  targetType: z.enum(["POST", "COMMENT"]),
  targetId: z.string().trim().min(1, "Falta el contenido."),
  decision: z.enum(["PUBLISHED", "PENDING", "HIDDEN", "REMOVED"]),
  reason: z
    .string()
    .trim()
    .min(3, "Explica el motivo de la decisión.")
    .max(400, "El motivo no puede pasar de 400 caracteres."),
  resolutionNote: z.string().trim().max(400).optional(),
});

/** Resolución de una apelación. */
export const appealResolutionSchema = z.object({
  targetType: z.enum(["POST", "COMMENT"]),
  targetId: z.string().trim().min(1, "Falta el contenido."),
  outcome: z.enum(["UPHELD", "OVERTURNED"]),
  reason: z.string().trim().min(3, "Explica la resolución.").max(400),
});

/** Apelación de la autora. */
export const appealSchema = z.object({
  message: z.string().trim().max(600).optional(),
});

/** Invitación de un solo uso. */
export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Escribe un correo válido."),
});

export const inviteRedeemSchema = z.object({
  token: z.string().trim().min(10, "Falta el código de la invitación."),
});

/** Lista de espera: solo correo y una nota breve. */
export const waitlistSchema = z.object({
  email: z.string().trim().toLowerCase().email("Escribe un correo válido."),
  note: z.string().trim().max(240).default(""),
});

export const waitlistPatchSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  status: z.enum(["PENDING", "INVITED", "REJECTED", "ARCHIVED"]).default("INVITED"),
});

/** Permiso de moderación acotado. */
export const moderatorGrantSchema = z.object({
  customerId: z.string().trim().min(1, "Falta la persona."),
  reason: z.string().trim().max(240).default(""),
});

export const notificationsPatchSchema = z.object({
  ids: z.array(z.string().trim().min(1)).max(50).optional(),
});

export type CreatePostValues = z.infer<typeof createPostSchema>;
export type GroupValues = z.infer<typeof groupSchema>;
