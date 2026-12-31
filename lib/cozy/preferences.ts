/**
 * Preferencias de Cozy · PR 7A.
 *
 * Personalidad configurable por clienta: tono, concisión, idioma y follow-ups
 * (opt-in). Todo nace con valores por defecto, por lo que una clienta sin fila
 * de `CozyPreference` se comporta exactamente igual que antes.
 *
 * Los catálogos son cerrados y se normalizan defensivamente: un valor
 * desconocido cae al default, nunca se cuela al prompt.
 */

export const COZY_TONES = ["SERENA", "GUIA", "MAESTRA", "COACH"] as const;
export type CozyTone = (typeof COZY_TONES)[number];

export const COZY_CONCISENESS = ["BALANCEADA", "BREVE", "PROFUNDA"] as const;
export type CozyConciseness = (typeof COZY_CONCISENESS)[number];

export const COZY_LANGUAGES = ["es", "en", "pt"] as const;
export type CozyLanguage = (typeof COZY_LANGUAGES)[number];

/** Lo que la clienta puede cambiar; todo es opcional al guardar. */
export interface CozyPreferenceInput {
  tone?: string;
  conciseness?: string;
  language?: string;
  followupEnabled?: boolean;
}

export interface CozyPreferenceNormalized {
  tone: CozyTone;
  conciseness: CozyConciseness;
  language: CozyLanguage;
  followupEnabled: boolean;
}

/** Valores por defecto: SERENA, BALANCEADA, es, sin follow-ups. */
export const COZY_PREFERENCE_DEFAULT: CozyPreferenceNormalized = Object.freeze({
  tone: "SERENA",
  conciseness: "BALANCEADA",
  language: "es",
  followupEnabled: false,
});

/** Fila de Prisma (o doble de pruebas) con los cuatro campos de la preferencia. */
export interface CozyPreferenceRow {
  tone: string;
  conciseness: string;
  language: string;
  followupEnabled: boolean;
}

export function normalizarTono(valor: unknown): CozyTone {
  const valorNormal = typeof valor === "string" ? valor.trim().toUpperCase() : "";
  return (COZY_TONES as readonly string[]).includes(valorNormal)
    ? (valorNormal as CozyTone)
    : COZY_PREFERENCE_DEFAULT.tone;
}

export function normalizarConcision(valor: unknown): CozyConciseness {
  const valorNormal = typeof valor === "string" ? valor.trim().toUpperCase() : "";
  return (COZY_CONCISENESS as readonly string[]).includes(valorNormal)
    ? (valorNormal as CozyConciseness)
    : COZY_PREFERENCE_DEFAULT.conciseness;
}

export function normalizarIdioma(valor: unknown): CozyLanguage {
  const valorNormal = typeof valor === "string" ? valor.trim().toLowerCase() : "";
  return (COZY_LANGUAGES as readonly string[]).includes(valorNormal)
    ? (valorNormal as CozyLanguage)
    : COZY_PREFERENCE_DEFAULT.language;
}

export function normalizarFollowup(valor: unknown): boolean {
  return typeof valor === "boolean" ? valor : COZY_PREFERENCE_DEFAULT.followupEnabled;
}

/** Fila (o `null`) → preferencia válida. Nunca lanza ni expone un valor raro. */
export function preferenceFromRow(
  fila: CozyPreferenceRow | null | undefined,
): CozyPreferenceNormalized {
  if (!fila) return { ...COZY_PREFERENCE_DEFAULT };
  return {
    tone: normalizarTono(fila.tone),
    conciseness: normalizarConcision(fila.conciseness),
    language: normalizarIdioma(fila.language),
    followupEnabled: normalizarFollowup(fila.followupEnabled),
  };
}

/** Entrada de la clienta → preferencia completa (defaults + cambios válidos). */
export function preferenceFromInput(
  entrada: CozyPreferenceInput = {},
  previa: CozyPreferenceNormalized = COZY_PREFERENCE_DEFAULT,
): CozyPreferenceNormalized {
  const tone = normalizarTono(entrada.tone ?? previa.tone);
  const conciseness = normalizarConcision(entrada.conciseness ?? previa.conciseness);
  const language = normalizarIdioma(entrada.language ?? previa.language);
  const followupEnabled = normalizarFollowup(
    entrada.followupEnabled ?? previa.followupEnabled,
  );
  return { tone, conciseness, language, followupEnabled };
}

/** Etiquetas legibles para la UI (ES). */
export const TONO_LABELS: Record<CozyTone, string> = {
  SERENA: "Serena",
  GUIA: "Guía",
  MAESTRA: "Maestra",
  COACH: "Coach",
};

export const CONCISION_LABELS: Record<CozyConciseness, string> = {
  BALANCEADA: "Balanceada",
  BREVE: "Breve",
  PROFUNDA: "Profunda",
};

export const IDIOMA_LABELS: Record<CozyLanguage, string> = {
  es: "Español",
  en: "English",
  pt: "Português",
};
