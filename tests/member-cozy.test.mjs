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
 * Cozy · espacio de miembro (fase visual).
 *
 * El respondedor es local y determinista: cita contenido real de la plataforma
 * o dice que no tiene fuente. Nunca inventa una cita, nunca devuelve HTML y
 * ante señales de riesgo sugiere hablar con una persona.
 */
const { MEMBER_NAV } = await import("../lib/member/nav.ts");
const {
  COZY_GREETING,
  COZY_STARTERS,
  MEMORY_SCOPE,
  cozyReply,
  memoryConsentCopy,
  normalizeForMatch,
  sanitizeTopics,
  topicLabel,
} = await import("../lib/member/cozy.ts");

const memberHrefs = new Set(MEMBER_NAV.map((item) => item.href));

test("todo tema reconocido cita rutas internas del espacio de miembro", () => {
  const questions = [
    "Quiero sembrar una intención para la luna nueva",
    "¿Cómo empiezo con las runas?",
    "Tengo ansiedad antes de decidir",
    "¿Qué círculos hay esta semana?",
    "¿Cómo uso mi bitácora?",
    "Quiero empezar un curso de la academia",
  ];
  for (const question of questions) {
    const answer = cozyReply(question);
    assert.notEqual(answer.topic, "otro", question);
    assert.ok(answer.reply.length > 40, question);
    assert.ok(answer.citations.length > 0, question);
    for (const citation of answer.citations) {
      assert.ok(citation.href.startsWith("/mi-cuenta"), citation.href);
      assert.ok(memberHrefs.has(citation.href), `cita fuera del menú: ${citation.href}`);
      assert.ok(citation.title.length > 0 && citation.note.length > 10);
    }
  }
});

test("las palabras clave se reconocen sin acentos ni mayúsculas", () => {
  assert.equal(cozyReply("INTENCIÓN para el mes").topic, "intencion");
  assert.equal(cozyReply("tengo mucha ansiedad").topic, "calma");
  assert.equal(normalizeForMatch("  Círculo   de LUNA  "), "circulo de luna");
});

test("lo que no reconoce no se rellena con una cita falsa", () => {
  const answer = cozyReply("¿me recomiendas una inversión en criptomonedas?");
  assert.equal(answer.topic, "otro");
  assert.deepEqual(answer.citations, []);
  assert.equal(answer.handoff, true);
  assert.match(answer.reply, /No quiero inventarte una fuente/);
});

test("con la memoria apagada lo dice en la respuesta", () => {
  const answer = cozyReply("¿qué me recomiendas?", { memoryEnabled: false });
  assert.match(answer.reply, /No voy a recordar esta conversación/);
});

test("las señales de riesgo no se tratan como un tema más", () => {
  const answer = cozyReply("a veces siento que no quiero vivir");
  assert.equal(answer.topic, "crisis");
  assert.equal(answer.handoff, true);
  assert.deepEqual(answer.citations, []);
  assert.match(answer.reply, /911/);
});

test("un mensaje vacío pide una pregunta corta", () => {
  const answer = cozyReply("   ");
  assert.equal(answer.topic, "vacio");
  assert.deepEqual(answer.citations, []);
  assert.equal(answer.handoff, false);
});

test("la respuesta no contiene HTML", () => {
  const answer = cozyReply("runas");
  assert.ok(!/<[a-z/]/i.test(answer.reply));
});

test("el alcance de la memoria declara qué no se guarda", () => {
  assert.ok(MEMORY_SCOPE.length >= 4);
  const never = MEMORY_SCOPE.filter((item) => item.label.startsWith("Nunca"));
  assert.ok(never.length >= 2);
  assert.ok(MEMORY_SCOPE.some((item) => /bitácora/i.test(item.detail)));
});

test("la copia del consentimiento cambia con el interruptor", () => {
  const on = memoryConsentCopy(true);
  const off = memoryConsentCopy(false);
  assert.notEqual(on.title, off.title);
  assert.match(on.action, /borrar/i);
  assert.match(off.body, /de cero/);
});

test("el saludo y las sugerencias son texto plano", () => {
  assert.ok(COZY_GREETING.length > 60);
  assert.equal(COZY_STARTERS.length, 3);
  for (const starter of COZY_STARTERS) {
    assert.ok(!/<[a-z/]/i.test(starter));
  }
});

test("la memoria guarda temas, no conversaciones", () => {
  assert.deepEqual(sanitizeTopics(["runas", "runas", "intencion", "inventado", 42]), [
    "runas",
    "intencion",
  ]);
  assert.deepEqual(sanitizeTopics("runas"), []);
  assert.deepEqual(sanitizeTopics(undefined), []);
  assert.equal(topicLabel("runas"), "Runas");
  assert.equal(topicLabel("otro"), null);
  assert.equal(topicLabel("crisis"), null);
});
