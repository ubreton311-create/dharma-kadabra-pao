import assert from "node:assert/strict";
import test from "node:test";

import { registerHooks } from "node:module";

// Los servicios importan sin extensión (`../features`); aquí se resuelve a .ts
// y se sustituye Prisma, igual que el resto de tests de comunidad.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../prisma" || specifier === "./prisma") {
      return { url: "data:text/javascript,export const prisma = {};", shortCircuit: true };
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

/**
 * Filtro previo de contenido (Apéndice §13).
 *
 * Reglas que se fijan aquí:
 * - Nunca borra: solo decide entre publicar, dejar en revisión u ocultar.
 * - Ocultado inmediato **solo** ante amenazas, datos personales o riesgo alto.
 * - Spam, enlaces repetidos, insultos, frecuencia y duplicados van a revisión.
 */
const {
  AUTO_MODERATOR,
  COMMENT_FREQUENCY_LIMIT,
  POST_FREQUENCY_LIMIT,
  extractLinks,
  inspectText,
  moderationFeatureEnabled,
  normalizeForDuplicate,
  reviewContent,
  verdictStatus,
} = await import("../lib/community/moderation-policy.ts");

test("un texto limpio se publica sin motivo ni señales", () => {
  const verdict = reviewContent({ body: "Hoy hice mi primera limpieza de casa. Gracias por acompañarme." });
  assert.equal(verdict.action, "PUBLISH");
  assert.deepEqual(verdict.signals, []);
  assert.equal(verdict.reason, null);
  assert.equal(verdictStatus(verdict), "PUBLISHED");
});

test("una amenaza explícita se oculta de inmediato", () => {
  const verdict = reviewContent({ body: "Sé dónde vives, te voy a buscar." });
  assert.equal(verdict.action, "HIDE");
  assert.ok(verdict.signals.includes("THREATS"));
  assert.equal(verdictStatus(verdict), "HIDDEN");
  assert.match(verdict.reason, /apelar/i);
});

test("los datos personales expuestos también se ocultan, aunque no haya agresión", () => {
  for (const body of [
    "Mi correo es ana.ejemplo@correo.com",
    "Mi teléfono es 664 123 4567",
    "Vivo en Calle Rosas 12, colonia Centro",
  ]) {
    const verdict = reviewContent({ body });
    assert.equal(verdict.action, "HIDE", body);
    assert.ok(verdict.signals.includes("PII"), body);
  }
});

test("el riesgo alto gana sobre el spam: si hay amenaza, se oculta", () => {
  const verdict = reviewContent({ body: "Promoción con descuento. Te voy a matar." });
  assert.equal(verdict.action, "HIDE");
  assert.ok(verdict.signals.includes("THREATS"));
  assert.ok(verdict.signals.includes("SPAM"));
});

test("promoción con enlace va a revisión, no se borra", () => {
  const verdict = reviewContent({
    body: "Descuento especial, compra ahora en https://tienda.example.com/promo",
  });
  assert.equal(verdict.action, "PENDING");
  assert.ok(verdict.signals.includes("SPAM"));
  assert.equal(verdictStatus(verdict), "PENDING");
});

test("tres enlaces, un enlace repetido o un acortador se marcan como enlaces", () => {
  assert.ok(inspectText("mira https://a.example.com y https://b.example.com y https://c.example.com").includes("LINKS"));
  assert.ok(inspectText("https://a.example.com y otra vez https://a.example.com").includes("LINKS"));
  assert.ok(inspectText("pásate por bit.ly/algo").includes("LINKS"));
  assert.equal(inspectText("https://a.example.com").includes("LINKS"), false);
});

test("un insulto va a revisión (no se oculta solo)", () => {
  const verdict = reviewContent({ body: "Eres una idiota, no sirves para esto." });
  assert.equal(verdict.action, "PENDING");
  assert.ok(verdict.signals.includes("INSULTS"));
});

test("el exceso de frecuencia y el duplicado también van a revisión", () => {
  const frequent = reviewContent({
    body: "Texto normal",
    recentCount: POST_FREQUENCY_LIMIT,
    frequencyLimit: POST_FREQUENCY_LIMIT,
  });
  assert.equal(frequent.action, "PENDING");
  assert.ok(frequent.signals.includes("FREQUENCY"));

  const below = reviewContent({
    body: "Texto normal",
    recentCount: POST_FREQUENCY_LIMIT - 1,
    frequencyLimit: POST_FREQUENCY_LIMIT,
  });
  assert.equal(below.action, "PUBLISH");

  const duplicate = reviewContent({ body: "Texto normal", duplicate: true });
  assert.equal(duplicate.action, "PENDING");
  assert.ok(duplicate.signals.includes("DUPLICATE"));
});

test("los comentarios usan un tope de frecuencia más alto que las publicaciones", () => {
  assert.ok(COMMENT_FREQUENCY_LIMIT > POST_FREQUENCY_LIMIT);
  const verdict = reviewContent({
    body: "Gracias por compartir",
    recentCount: POST_FREQUENCY_LIMIT, // ya sería exceso en un post
    frequencyLimit: COMMENT_FREQUENCY_LIMIT,
  });
  assert.equal(verdict.action, "PUBLISH");
});

test("normaliza duplicados sin acentos, signos ni mayúsculas", () => {
  assert.equal(normalizeForDuplicate("¡Hola, ¿qué tal?!"), "hola que tal");
  assert.equal(normalizeForDuplicate("HOLA   que TAL"), normalizeForDuplicate("hola, qué tal"));
});

test("extrae enlaces limpios (sin puntuación final)", () => {
  assert.deepEqual(extractLinks("Ver https://a.example.com/x, y https://b.example.com/."), [
    "https://a.example.com/x",
    "https://b.example.com",
  ]);
});

test("la moderación está apagada por defecto y su firma automática es identificable", () => {
  assert.equal(moderationFeatureEnabled({}), false);
  assert.equal(moderationFeatureEnabled({ FEATURE_DK_MODERATION: "true" }), true);
  assert.equal(AUTO_MODERATOR, "system:auto-filter");
});
