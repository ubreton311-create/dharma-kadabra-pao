import assert from "node:assert/strict";
import test from "node:test";

/**
 * Feature flags server-side (Apéndice §6).
 *
 * Lo que se prueba aquí es el contrato de seguridad del interruptor: ningún
 * flag de acceso viaja con `NEXT_PUBLIC_`, el parser solo acepta `true`/`false`
 * y todo nace apagado.
 */
const {
  FEATURE_DEFAULTS,
  FEATURE_KEYS,
  FEATURES,
  anyCommunityFeatureEnabled,
  enabledFeatureKeys,
  featureEnabled,
  parseFeatureFlag,
  readFeatureFlag,
} = await import("../lib/features.ts");

test("existen los flags conocidos; nacen apagados salvo landing holística y beta abierta", () => {
  assert.deepEqual(FEATURE_KEYS, [
    "FEATURE_DK_MEMBER_PROFILE",
    "FEATURE_DK_COMMUNITY",
    "FEATURE_DK_MODERATION",
    "FEATURE_DK_GROUPS",
    "FEATURE_DK_NOTIFICATIONS",
    "FEATURE_DK_MEDIA",
    "FEATURE_DK_ACADEMIA",
    "FEATURE_DK_COZY_RAG",
    "FEATURE_DK_COZY_V2",
    "FEATURE_DK_COZY_MEMORY",
    "FEATURE_DK_CIRCLES",
    "FEATURE_DK_JOURNAL",
    "FEATURE_DK_HOLISTIC_LANDING",
    "FEATURE_DK_OPEN_BETA",
  ]);
  assert.equal(
    FEATURE_KEYS.every(
      (key) =>
        FEATURE_DEFAULTS[key] ===
        (key === "FEATURE_DK_HOLISTIC_LANDING" || key === "FEATURE_DK_OPEN_BETA"),
    ),
    true,
  );
  assert.equal(readFeatureFlag("FEATURE_DK_COMMUNITY", {}), false);
  assert.equal(readFeatureFlag("FEATURE_DK_MODERATION", {}), false);
  // La landing holística y la beta abierta nacen encendidas (decisión de
  // producto/reunión): solo un "false" explícito las apaga; un valor inválido
  // cae al default encendido.
  assert.equal(readFeatureFlag("FEATURE_DK_HOLISTIC_LANDING", {}), true);
  assert.equal(readFeatureFlag("FEATURE_DK_HOLISTIC_LANDING", { FEATURE_DK_HOLISTIC_LANDING: "false" }), false);
  assert.equal(readFeatureFlag("FEATURE_DK_HOLISTIC_LANDING", { FEATURE_DK_HOLISTIC_LANDING: "1" }), true);
  assert.equal(readFeatureFlag("FEATURE_DK_OPEN_BETA", {}), true);
  assert.equal(readFeatureFlag("FEATURE_DK_OPEN_BETA", { FEATURE_DK_OPEN_BETA: "false" }), false);
  assert.equal(readFeatureFlag("FEATURE_DK_OPEN_BETA", { FEATURE_DK_OPEN_BETA: "1" }), true);
});

test("ningún flag de acceso se expone con NEXT_PUBLIC_", () => {
  const publicKeys = Object.keys(FEATURES).filter((key) => key.startsWith("NEXT_PUBLIC_"));
  assert.deepEqual(publicKeys, []);
  // Un valor público arbitrario (aunque sea `true`) no enciende ningún flag
  // privado. Los alias heredados son la única excepción y están documentados.
  assert.equal(readFeatureFlag("FEATURE_DK_MODERATION", { NEXT_PUBLIC_FEATURE_DK_MODERATION: "true" }), false);
  assert.equal(readFeatureFlag("FEATURE_DK_GROUPS", { NEXT_PUBLIC_FEATURE_DK_GROUPS: "true" }), false);
});

test("el parser es estricto: solo true/false, sin importar mayúsculas ni espacios", () => {
  assert.equal(parseFeatureFlag("true"), true);
  assert.equal(parseFeatureFlag("TRUE"), true);
  assert.equal(parseFeatureFlag("  true  "), true);
  assert.equal(parseFeatureFlag("false"), false);
  assert.equal(parseFeatureFlag("1"), false);
  assert.equal(parseFeatureFlag("0"), false);
  assert.equal(parseFeatureFlag("si"), false);
  assert.equal(parseFeatureFlag(""), false);
  assert.equal(parseFeatureFlag(undefined), false);
});

test("la variable privada manda sobre el alias heredado", () => {
  assert.equal(readFeatureFlag("FEATURE_DK_MEMBER_PROFILE", { FEATURE_DK_MEMBER_PROFILE: "true" }), true);
  assert.equal(readFeatureFlag("FEATURE_DK_MEMBER_PROFILE", { NEXT_PUBLIC_COMMUNITY_ENABLED: "1" }), true);
  assert.equal(
    readFeatureFlag("FEATURE_DK_MEMBER_PROFILE", {
      FEATURE_DK_MEMBER_PROFILE: "false",
      NEXT_PUBLIC_COMMUNITY_ENABLED: "1",
    }),
    false,
  );
});

test("enabledFeatureKeys y anyCommunityFeatureEnabled reflejan el entorno inyectado", () => {
  const env = { FEATURE_DK_COMMUNITY: "true", FEATURE_DK_MEDIA: "true" };
  // Sin variable propia mandan los defaults: landing holística y beta abierta
  // nacen encendidas (decisión de producto), el resto apagado.
  assert.deepEqual(enabledFeatureKeys(env), [
    "FEATURE_DK_COMMUNITY",
    "FEATURE_DK_MEDIA",
    "FEATURE_DK_HOLISTIC_LANDING",
    "FEATURE_DK_OPEN_BETA",
  ]);
  assert.equal(anyCommunityFeatureEnabled(env), true);
  assert.equal(anyCommunityFeatureEnabled({}), false);
  // La moderación vive aparte del feed: se puede tener feed sin moderación.
  assert.equal(featureEnabled("FEATURE_DK_MODERATION", env), false);
});

test("en el navegador ningún flag se resuelve como encendido", () => {
  globalThis.window = {};
  try {
    assert.equal(readFeatureFlag("FEATURE_DK_COMMUNITY", { FEATURE_DK_COMMUNITY: "true" }), false);
  } finally {
    delete globalThis.window;
  }
});
