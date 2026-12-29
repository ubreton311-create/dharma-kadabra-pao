/**
 * Perfil extendido de la clienta · Fase 1 Comunidad 2027.
 *
 * Esquema y tipos compartidos por el formulario (`MemberProfileForm`), la
 * página `/mi-cuenta/perfil` y la API `/api/mi-cuenta/perfil`, para que el
 * cliente y el servidor validen exactamente lo mismo. La fila vive en
 * `MemberProfile`, colgada de `Customer` (la identidad de `/mi-cuenta`).
 */
import { z } from "zod";

export const MEMBER_PROFILE_VISIBILITIES = ["PUBLIC", "MEMBERS", "PRIVATE"] as const;

export type MemberProfileVisibility = (typeof MEMBER_PROFILE_VISIBILITIES)[number];

/** Intereses ofrecidos en el formulario (la API acepta texto acotado). */
export const PROFILE_INTEREST_OPTIONS = [
  "Runas",
  "Registros Akáshicos",
  "Tarot",
  "Magia lunar",
  "Aromaterapia",
  "Meditación",
  "Astrología",
  "Herbolaria",
  "Limpiezas energéticas",
  "Diario personal",
] as const;

export const memberProfileSchema = z.object({
  displayName: z.string().trim().max(80).default(""),
  bio: z.string().trim().max(500).default(""),
  interests: z
    .array(z.string().trim().min(1).max(40))
    .max(20)
    .default([])
    .transform((interests) => [...new Set(interests)]),
  visibility: z.enum(MEMBER_PROFILE_VISIBILITIES).default("MEMBERS"),
  // Opt-in de correos de actividad de la comunidad (Apéndice §4). Apagado por
  // defecto; los avisos de moderación no dependen de este campo.
  emailActivityOptIn: z.boolean().default(false),
});

export type MemberProfileValues = z.infer<typeof memberProfileSchema>;

/** Entrada del formulario: los campos con default llegan opcionales. */
export type MemberProfileInput = z.input<typeof memberProfileSchema>;

/** Forma serializada (fechas ISO) que devuelve la API y consume la UI. */
export interface MemberProfileDto {
  id: string;
  customerId: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  interests: string[];
  visibility: MemberProfileVisibility;
  emailActivityOptIn: boolean;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
