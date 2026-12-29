/**
 * Bitácora · Dharma Kadabra 2027
 *
 * El cuaderno de la persona socia: una consigna, un texto y, si quiere, un
 * ánimo. Esta fase guarda las entradas **sólo en su dispositivo**
 * (`localStorage`); no viajan al servidor hasta que la bitácora tenga su
 * sección en el Apéndice y la persona lo autorice explícitamente.
 *
 * Por eso todo lo que entra desde el navegador se sanea aquí: la bitácora es
 * texto libre y puede venir de una versión anterior, de otra cuenta o
 * manipulada. `sanitizeEntries` es la única puerta.
 *
 * Nada de HTML: las entradas se pintan como texto en React (que escapa solo).
 */

import { localDateKey } from "./circles";

export const JOURNAL_STORAGE_KEY = "dk:bitacora:entries:v1";
export const JOURNAL_MAX_ENTRIES = 120;
export const JOURNAL_MAX_BODY = 4000;

export interface JournalMood {
  id: string;
  label: string;
}

export const JOURNAL_MOODS: readonly JournalMood[] = [
  { id: "calma", label: "En calma" },
  { id: "gratitud", label: "Agradecida" },
  { id: "movimiento", label: "En movimiento" },
  { id: "duda", label: "Con duda" },
  { id: "cansancio", label: "Cansada" },
] as const;

export interface JournalEntry {
  id: string;
  /** ISO 8601 en UTC. */
  createdAt: string;
  prompt: string;
  body: string;
  /** `null` si la persona no eligió ánimo. */
  mood: string | null;
}

const MOOD_IDS = new Set(JOURNAL_MOODS.map((mood) => mood.id));

export function moodLabel(id: string | null): string | null {
  if (!id) return null;
  return JOURNAL_MOODS.find((mood) => mood.id === id)?.label ?? null;
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

function isValidIso(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const time = Date.parse(value);
  return Number.isFinite(time);
}

/**
 * Convierte cualquier valor en una lista de entradas válidas:
 * - solo objetos con `id`, `createdAt` válido y cuerpo no vacío;
 * - texto recortado a `JOURNAL_MAX_BODY`, sin repetir ids;
 * - ordenadas de la más reciente a la más antigua; tope `JOURNAL_MAX_ENTRIES`.
 */
export function sanitizeEntries(value: unknown): JournalEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const entries: JournalEntry[] = [];

  for (const raw of value) {
    if (typeof raw !== "object" || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const id = cleanText(record.id, 80);
    const body = cleanText(record.body, JOURNAL_MAX_BODY);
    if (!id || !body || seen.has(id)) continue;
    if (!isValidIso(record.createdAt)) continue;
    const prompt = cleanText(record.prompt, 200);
    const mood = typeof record.mood === "string" && MOOD_IDS.has(record.mood) ? record.mood : null;
    seen.add(id);
    entries.push({ id, createdAt: new Date(record.createdAt).toISOString(), prompt, body, mood });
  }

  entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return entries.slice(0, JOURNAL_MAX_ENTRIES);
}

/** Añade una entrada al principio, saneando el resultado. */
export function addEntry(entries: readonly JournalEntry[], entry: JournalEntry): JournalEntry[] {
  return sanitizeEntries([entry, ...entries]);
}

export function removeEntry(entries: readonly JournalEntry[], id: string): JournalEntry[] {
  return sanitizeEntries(entries.filter((entry) => entry.id !== id));
}

/** Identificador estable y legible; no hace falta criptografía aquí. */
export function entryId(now: Date, salt = ""): string {
  const base = `${now.getTime().toString(36)}${salt ? `-${salt.slice(0, 8)}` : ""}`;
  return `j-${base}`;
}

export function excerpt(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function wordCount(text: string): number {
  const clean = text.trim();
  return clean ? clean.split(/\s+/).length : 0;
}

const DAY_MS = 86400000;

/**
 * Días seguidos con al menos una entrada, contando desde hoy (hora de
 * Tijuana). Si hoy todavía no hay nada, se cuentan los días anteriores hasta
 * ayer: la racha no se rompe por no haber escrito a primera hora.
 */
export function journalStreak(entries: readonly JournalEntry[], now: Date): number {
  const days = new Set(entries.map((entry) => localDateKey(new Date(entry.createdAt))));
  if (days.size === 0) return 0;

  let cursor = new Date(now.getTime());
  if (!days.has(localDateKey(cursor))) cursor = new Date(cursor.getTime() - DAY_MS);
  if (!days.has(localDateKey(cursor))) return 0;

  let streak = 0;
  while (days.has(localDateKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }
  return streak;
}

/** Última entrada (la más reciente) o `null`. */
export function lastEntry(entries: readonly JournalEntry[]): JournalEntry | null {
  return entries[0] ?? null;
}
