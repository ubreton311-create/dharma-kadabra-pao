import assert from "node:assert/strict";
import test from "node:test";

import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

/**
 * Bitácora (fase visual): saneado de lo que llega del navegador.
 *
 * La bitácora se guarda en el dispositivo, así que lo guardado puede venir de
 * otra versión, de otra cuenta o manipulado. `sanitizeEntries` es la puerta.
 */
const {
  JOURNAL_MAX_BODY,
  JOURNAL_MAX_ENTRIES,
  addEntry,
  entryId,
  excerpt,
  journalStreak,
  lastEntry,
  moodLabel,
  removeEntry,
  sanitizeEntries,
  wordCount,
} = await import("../lib/member/journal.ts");

const entry = (overrides = {}) => ({
  id: "j-1",
  createdAt: "2026-01-05T18:00:00.000Z",
  prompt: "¿Qué estás sosteniendo?",
  body: "Sostengo la mudanza.",
  mood: "calma",
  ...overrides,
});

test("una entrada completa se conserva", () => {
  const [clean] = sanitizeEntries([entry()]);
  assert.equal(clean.id, "j-1");
  assert.equal(clean.mood, "calma");
  assert.equal(clean.createdAt, "2026-01-05T18:00:00.000Z");
});

test("se descarta lo que no tiene forma de entrada", () => {
  const result = sanitizeEntries([
    null,
    "texto",
    42,
    {},
    { id: "sin-fecha", body: "hola" },
    { id: "sin-cuerpo", createdAt: "2026-01-05T18:00:00.000Z" },
    { id: "fecha-mala", createdAt: "ayer", body: "hola" },
    entry(),
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "j-1");
  assert.deepEqual(sanitizeEntries({}), []);
  assert.deepEqual(sanitizeEntries(undefined), []);
});

test("el cuerpo se recorta y se limpia de CRLF", () => {
  const long = "a".repeat(JOURNAL_MAX_BODY + 500);
  const [clean] = sanitizeEntries([entry({ body: `linea\r\n${long}` })]);
  assert.ok(clean.body.length <= JOURNAL_MAX_BODY);
  assert.ok(!clean.body.includes("\r"));
});

test("un ánimo desconocido queda en null", () => {
  const [clean] = sanitizeEntries([entry({ mood: "eufórica-inventada" })]);
  assert.equal(clean.mood, null);
  assert.equal(moodLabel(clean.mood), null);
  assert.equal(moodLabel("calma"), "En calma");
});

test("los ids repetidos se quedan una sola vez", () => {
  const result = sanitizeEntries([
    entry({ body: "primera" }),
    entry({ body: "segunda" }),
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].body, "primera");
});

test("se ordena de la más reciente a la más antigua", () => {
  const result = sanitizeEntries([
    entry({ id: "vieja", createdAt: "2025-12-01T10:00:00.000Z" }),
    entry({ id: "nueva", createdAt: "2026-02-01T10:00:00.000Z" }),
    entry({ id: "media", createdAt: "2026-01-01T10:00:00.000Z" }),
  ]);
  assert.deepEqual(result.map((item) => item.id), ["nueva", "media", "vieja"]);
  assert.equal(lastEntry(result).id, "nueva");
});

test("se respeta el tope de entradas", () => {
  const many = Array.from({ length: JOURNAL_MAX_ENTRIES + 20 }, (_, index) =>
    entry({
      id: `j-${index}`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    }),
  );
  assert.equal(sanitizeEntries(many).length, JOURNAL_MAX_ENTRIES);
});

test("añadir y borrar mantienen el orden y el saneado", () => {
  const start = sanitizeEntries([entry({ id: "j-1" })]);
  const added = addEntry(start, entry({ id: "j-2", createdAt: "2026-01-06T10:00:00.000Z" }));
  assert.deepEqual(added.map((item) => item.id), ["j-2", "j-1"]);
  assert.deepEqual(removeEntry(added, "j-2").map((item) => item.id), ["j-1"]);
  assert.deepEqual(removeEntry(added, "no-existe").length, 2);
});

test("el extracto corta en palabra y añade puntos suspensivos", () => {
  assert.equal(excerpt("  hola   mundo  "), "hola mundo");
  const long = excerpt("palabra ".repeat(40), 40);
  assert.ok(long.endsWith("…"));
  assert.ok(long.length <= 41);
});

test("wordCount ignora espacios de más", () => {
  assert.equal(wordCount("  una   tarde   tranquila "), 3);
  assert.equal(wordCount("   "), 0);
});

test("la racha cuenta días seguidos desde hoy", () => {
  const now = new Date("2026-01-05T20:00:00Z"); // domingo 12:00 en Tijuana
  const streak = journalStreak(
    [
      entry({ id: "hoy", createdAt: "2026-01-05T18:00:00.000Z" }),
      entry({ id: "ayer", createdAt: "2026-01-04T18:00:00.000Z" }),
      entry({ id: "anteayer", createdAt: "2026-01-03T18:00:00.000Z" }),
      entry({ id: "suelta", createdAt: "2025-12-28T18:00:00.000Z" }),
    ],
    now,
  );
  assert.equal(streak, 3);
});

test("la racha no se rompe por no haber escrito hoy", () => {
  const now = new Date("2026-01-05T20:00:00Z");
  const streak = journalStreak([entry({ createdAt: "2026-01-04T18:00:00.000Z" })], now);
  assert.equal(streak, 1);
});

test("sin entradas la racha es cero", () => {
  assert.equal(journalStreak([], new Date("2026-01-05T20:00:00Z")), 0);
});

test("el identificador es legible y estable", () => {
  const id = entryId(new Date("2026-01-05T18:00:00.000Z"), "abc12345");
  assert.match(id, /^j-[a-z0-9]+-abc12345$/);
  assert.equal(id, entryId(new Date("2026-01-05T18:00:00.000Z"), "abc12345"));
});
