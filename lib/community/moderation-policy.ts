/**
 * Filtro previo de contenido · Fase 2 Comunidad 2027 (Apéndice §13).
 *
 * Qué hace: revisa el texto **antes** de guardarlo y decide entre tres
 * resultados. Nunca borra nada y nunca sanciona a nadie.
 *
 * - `PUBLISH` → se guarda en `PUBLISHED`.
 * - `PENDING` → señal blanda (spam, enlaces repetidos, insultos, frecuencia o
 *   duplicado). Se guarda en `PENDING`: solo lo ve su autora y queda en la cola
 *   de moderación para una persona.
 * - `HIDE` → **riesgo alto** (amenaza explícita o datos personales expuestos).
 *   Se guarda en `HIDDEN` de inmediato y se avisa por correo a la autora, que
 *   puede apelar. Aun así la fila no se borra: se conserva como evidencia.
 *
 * El umbral de 3 reportes para ocultar se eliminó a propósito: la visibilidad
 * la decide una persona, no un contador. Los reportes solo alimentan la cola.
 *
 * Módulo puro (sin Prisma ni red) para poder probarlo con `node --test` y para
 * que el mismo veredicto se pueda recalcular en el panel.
 */
import { readFeatureFlag, type FeatureEnv } from "../features";
import { MODERATION_SIGNAL_LABELS, APPEAL_WINDOW_DAYS } from "./types";

export type ModerationSignal = keyof typeof MODERATION_SIGNAL_LABELS;
export type FilterAction = "PUBLISH" | "PENDING" | "HIDE";

export interface FilterVerdict {
  action: FilterAction;
  signals: ModerationSignal[];
  /** Motivo legible que verá la autora. `null` si se publica. */
  reason: string | null;
}

/** Quién firma las decisiones automáticas en `moderatedBy`. */
export const AUTO_MODERATOR = "system:auto-filter";

/** Ventana y tope de frecuencia (§13: «límite de frecuencia»). */
export const FREQUENCY_WINDOW_MINUTES = 60;
export const POST_FREQUENCY_LIMIT = 6;
export const COMMENT_FREQUENCY_LIMIT = 20;

/** Señales que se ocultan de inmediato (riesgo alto). El resto va a revisión. */
export const HIGH_RISK_SIGNALS: readonly ModerationSignal[] = ["THREATS", "PII"] as const;

/** ¿Está encendida la moderación? Apagada, todo se publica directo. */
export function moderationFeatureEnabled(
  env: Partial<Record<string, string | undefined>> = process.env as FeatureEnv,
): boolean {
  return readFeatureFlag("FEATURE_DK_MODERATION", env as FeatureEnv);
}

const THREAT_PATTERNS: readonly RegExp[] = [
  /te\s+voy\s+a\s+(matar|golpear|buscar|encontrar|destruir)/i,
  /voy\s+a\s+(matarte|golpearte|hacerte\s+da[nñ]o)/i,
  /s[eé]\s+d[oó]nde\s+vives/i,
  /te\s+vas\s+a\s+arrepentir/i,
  /vas\s+a\s+pagar\s+por\s+esto/i,
  /ojal[aá]\s+te\s+mueras/i,
];

const PII_PATTERNS: readonly RegExp[] = [
  // Correo electrónico.
  /[\w.+-]+@[\w-]+\.[a-z]{2,}/i,
  // Teléfono mexicano: 10 dígitos con separadores opcionales.
  /(?:\+?52[\s.-]?)?(?:\d[\s.-]?){10}\b/,
  // Domicilio explícito.
  /\b(calle|avenida|av\.|colonia|col\.|domicilio)\s+[a-záéíóúñ0-9]/i,
  // RFC / CURP.
  /\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/,
];

const SPAM_PATTERNS: readonly RegExp[] = [
  /c[oó]digo\s+promo/i,
  /\bpromoci[oó]n\b/i,
  /\bdescuento\b/i,
  /\bcup[oó]n\b/i,
  /gana\s+dinero/i,
  /criptomoneda/i,
  /\binvierte\b/i,
  /s[ií]gueme/i,
  /compra(r)?\s+ahora/i,
  /\boferta\b/i,
  /link\s+en\s+(la\s+)?bio/i,
];

const INSULT_PATTERNS: readonly RegExp[] = [
  /pendej/i,
  /\bidiota\b/i,
  /imb[eé]cil/i,
  /est[uú]pid/i,
  /\bp[uú]t[ao]s?\b/i,
  /\bzorra\b/i,
  /\bperra\b/i,
  /maldit/i,
  /c[aá]llate/i,
  /no\s+sirves/i,
];

const LINK_PATTERN = /https?:\/\/[^\s]+|www\.[^\s]+/gi;
const SHORTENER_PATTERN = /(bit\.ly|t\.co|tinyurl\.com|wa\.me|t\.me|goo\.gl|is\.gd)/i;

/** URLs del texto, normalizadas sin el slash final. */
export function extractLinks(text: string): string[] {
  const found = text.match(LINK_PATTERN) ?? [];
  return found.map((link) => link.replace(/[.,;:!?)]+$/, "").replace(/\/$/, ""));
}

function countMatches(text: string, patterns: readonly RegExp[]): number {
  return patterns.reduce((total, pattern) => (pattern.test(text) ? total + 1 : total), 0);
}

/**
 * Señales detectadas en un texto, sin decidir nada todavía. Exportada porque el
 * panel de moderación la usa para explicar por qué el filtro marcó algo.
 */
export function inspectText(text: string): ModerationSignal[] {
  const body = text ?? "";
  const signals: ModerationSignal[] = [];

  if (countMatches(body, THREAT_PATTERNS) > 0) signals.push("THREATS");
  if (countMatches(body, PII_PATTERNS) > 0) signals.push("PII");

  const links = extractLinks(body);
  const repeatedLink = new Set(links).size < links.length;
  if (links.length >= 3 || repeatedLink || SHORTENER_PATTERN.test(body)) signals.push("LINKS");

  const spamHits = countMatches(body, SPAM_PATTERNS);
  // Una sola palabra promocional puede ser conversación legítima («la oferta
  // del curso»); dos señales, o una con enlace, ya parecen promoción.
  if (spamHits >= 2 || (spamHits >= 1 && links.length > 0)) signals.push("SPAM");

  if (countMatches(body, INSULT_PATTERNS) > 0) signals.push("INSULTS");

  return signals;
}

/** Normaliza para comparar duplicados: sin acentos, signos ni mayúsculas. */
export function normalizeForDuplicate(text: string): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ReviewInput {
  body: string;
  /** Publicaciones o comentarios de la misma autora en la última hora. */
  recentCount?: number;
  /** Tope aplicable según el tipo de contenido. */
  frequencyLimit?: number;
  /** El texto coincide con algo que la autora acaba de publicar. */
  duplicate?: boolean;
}

/** Motivo legible para la autora; se guarda en `moderationReason`. */
function reasonFor(signals: readonly ModerationSignal[], hidden: boolean): string {
  const labels = signals.map((signal) => MODERATION_SIGNAL_LABELS[signal]);
  const list = labels.length > 1 ? `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}` : labels[0];
  if (hidden) {
    return `Tu publicación se ocultó de inmediato porque el filtro detectó ${list}. Una moderadora la revisará; puedes apelar durante los próximos ${APPEAL_WINDOW_DAYS} días.`;
  }
  return `Tu publicación quedó en revisión porque el filtro detectó ${list}. Mientras la revisamos, solo tú puedes verla; puedes editarla o apelar.`;
}

/**
 * Veredicto del filtro. Prioriza el riesgo alto: si hay amenaza o datos
 * personales, se oculta de inmediato aunque también haya spam.
 */
export function reviewContent(input: ReviewInput): FilterVerdict {
  const body = input.body ?? "";
  const signals = inspectText(body);

  const recentCount = Math.max(0, Math.floor(input.recentCount ?? 0));
  const frequencyLimit = input.frequencyLimit ?? POST_FREQUENCY_LIMIT;
  if (recentCount >= frequencyLimit) signals.push("FREQUENCY");
  if (input.duplicate) signals.push("DUPLICATE");

  const unique = [...new Set(signals)];

  if (unique.some((signal) => HIGH_RISK_SIGNALS.includes(signal))) {
    return { action: "HIDE", signals: unique, reason: reasonFor(unique, true) };
  }
  if (unique.length > 0) {
    return { action: "PENDING", signals: unique, reason: reasonFor(unique, false) };
  }
  return { action: "PUBLISH", signals: [], reason: null };
}

/** Estado que se guarda para un veredicto. */
export function verdictStatus(verdict: FilterVerdict): "PUBLISHED" | "PENDING" | "HIDDEN" {
  if (verdict.action === "HIDE") return "HIDDEN";
  if (verdict.action === "PENDING") return "PENDING";
  return "PUBLISHED";
}
