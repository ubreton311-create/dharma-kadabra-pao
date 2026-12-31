/**
 * PR 7A · Cozy con personalidad, transparencia y seguridad de crisis.
 *
 * Lo que se protege aquí:
 * 1. Selección del prompt por tono y concisión; sin preferencia (o con la
 *    preferencia por defecto) el prompt es EXACTAMENTE el histórico.
 * 2. Los límites de Cozy (no es Paola, no diagnostica, deriva a humano) están
 *    presentes en todas las variantes.
 * 3. Crisis: detección previa, plantilla fija con recursos de México y CTA; el
 *    proveedor de IA NO se llama en una crisis.
 * 4. `reasons` estructurados: práctica, memoria (solo si se usó), ciudad, fuente.
 * 5. Preferencias: valores inválidos caen al default; aislamiento por clienta.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    const padre = context.parentURL ?? "";
    if (padre.includes("/lib/cozy/service.ts")) {
      if (specifier === "../prisma") {
        return { url: "data:text/javascript,export const prisma = globalThis.__cozyPersonalidadPrisma;", shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    if (padre.includes("/lib/cozy/prompts.ts") || padre.includes("/lib/cozy/preferences.ts") || padre.includes("/lib/cozy/crisis.ts") || padre.includes("/lib/cozy/razones.ts")) {
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
      if (padre.includes("/lib/member/cozy.ts") && specifier.startsWith("../cozy/")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const AHORA = new Date("2026-12-31T12:00:00Z");
let seq = 0;
const id = () => `id-${++seq}`;

function coincide(fila, where = {}) {
  return Object.entries(where).every(([clave, valor]) => fila[clave] === valor);
}

function delegate(rows, defaults = {}) {
  return {
    findMany: async ({ where = {} } = {}) => rows.filter((f) => coincide(f, where)),
    findFirst: async ({ where }) => rows.find((f) => coincide(f, where)) ?? null,
    findUnique: async ({ where }) => rows.find((f) => coincide(f, where)) ?? null,
    create: async ({ data }) => {
      const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...defaults, ...data };
      rows.push(fila);
      return fila;
    },
    update: async ({ where, data }) => {
      const fila = rows.find((f) => f.id === where.id);
      Object.assign(fila, data);
      return fila;
    },
    upsert: async ({ where, create, update }) => {
      const fila = rows.find((f) => coincide(f, where));
      if (fila) {
        Object.assign(fila, update);
        return fila;
      }
      const nueva = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...defaults, ...create };
      rows.push(nueva);
      return nueva;
    },
  };
}

function crearDb() {
  const db = { conversaciones: [], mensajes: [], memorias: [], consentimientos: [], preferencias: [] };
  db.cozyConversation = delegate(db.conversaciones, { title: "", status: "ACTIVE" });
  db.cozyMessage = delegate(db.mensajes, { provider: "" });
  db.cozyMemory = delegate(db.memorias, { source: "explicit", active: true, expiresAt: null });
  db.cozyMemoryConsent = delegate(db.consentimientos, { active: false, consentedAt: null, revokedAt: null, expiresAt: null });
  db.cozyPreference = delegate(db.preferencias, {});
  return db;
}

globalThis.__cozyPersonalidadPrisma = crearDb();

const prompts = await import("../lib/cozy/prompts.ts");
const prefs = await import("../lib/cozy/preferences.ts");
const crisis = await import("../lib/cozy/crisis.ts");
const razones = await import("../lib/cozy/razones.ts");
const svc = await import("../lib/cozy/service.ts");
const member = await import("../lib/member/cozy.ts");

const { SYSTEM_PROMPT_COZY, systemPromptCozy, bloqueMemoria } = prompts;
const { COZY_PREFERENCE_DEFAULT, preferenceFromRow, preferenceFromInput, normalizarTono } = prefs;
const { detectarCrisis, RESPUESTA_CRISIS, RECURSOS_CRISIS_MX } = crisis;
const { mailtoUrl, BRAND_EMAIL } = await import("../lib/brand.ts");
const CTA_CRISIS_URL = mailtoUrl("Necesito hablar con alguien de Dharma", "Hola. Estoy pasando por un momento difícil y quiero hablar con una persona del equipo.", BRAND_EMAIL);

/** Proveedor doble que registra lo que recibe; si se llama en una crisis, el test falla. */
function proveedorEspia() {
  const llamadas = [];
  return {
    llamadas,
    proveedor: {
      nombre: "espia",
      modelo: "test",
      chat: async (mensajes) => {
        llamadas.push(mensajes);
        return { content: "respuesta de prueba", provider: "espia", model: "test" };
      },
    },
  };
}

async function conversacionDe(db, customerId = "ana") {
  return svc.crearConversacion(customerId, {}, db);
}

/* ---------------------------- prompt por tono ------------------------------ */

test("sin preferencia o con la preferencia por defecto: el prompt es el histórico", () => {
  assert.equal(systemPromptCozy(null), SYSTEM_PROMPT_COZY);
  assert.equal(systemPromptCozy(undefined), SYSTEM_PROMPT_COZY);
  assert.equal(systemPromptCozy({ ...COZY_PREFERENCE_DEFAULT }), SYSTEM_PROMPT_COZY);
});

test("cada tono añade su instrucción propia y distinta", () => {
  const base = { ...COZY_PREFERENCE_DEFAULT };
  const variantes = {
    GUIA: systemPromptCozy({ ...base, tone: "GUIA" }),
    MAESTRA: systemPromptCozy({ ...base, tone: "MAESTRA" }),
    COACH: systemPromptCozy({ ...base, tone: "COACH" }),
  };
  assert.match(variantes.GUIA, /Tono GUÍA/);
  assert.match(variantes.MAESTRA, /Tono MAESTRA/);
  assert.match(variantes.MAESTRA, /cita fuentes/);
  assert.match(variantes.COACH, /Tono COACH/);
  assert.match(variantes.COACH, /compromisos/);
  const unicos = new Set(Object.values(variantes));
  assert.equal(unicos.size, 3, "cada tono produce un prompt distinto");
});

test("SERENA con otra concisión sigue siendo una variante explícita y conserva el histórico", () => {
  const breve = systemPromptCozy({ ...COZY_PREFERENCE_DEFAULT, conciseness: "BREVE" });
  assert.notEqual(breve, SYSTEM_PROMPT_COZY);
  assert.match(breve, /Concisión BREVE/);
  assert.ok(breve.startsWith(SYSTEM_PROMPT_COZY), "el prompt histórico se conserva al inicio");
});

test("el idioma elegido se refleja en el prompt", () => {
  const en = systemPromptCozy({ ...COZY_PREFERENCE_DEFAULT, language: "en" });
  const pt = systemPromptCozy({ ...COZY_PREFERENCE_DEFAULT, language: "pt" });
  assert.match(en, /responde en inglés/);
  assert.match(pt, /responde en portugués/);
});

test("todas las variantes mantienen los límites de Cozy", () => {
  for (const tone of ["SERENA", "GUIA", "MAESTRA", "COACH"]) {
    const texto = systemPromptCozy({ ...COZY_PREFERENCE_DEFAULT, tone, conciseness: "PROFUNDA" });
    assert.match(texto, /no eres Paola/, tone);
    assert.match(texto, /no diagnostica/, tone);
    assert.match(texto, /no decides por la persona|no decide/, tone);
  }
});

/* ------------------------------ preferencias ------------------------------- */

test("valores inválidos caen al default; nunca llegan al prompt", () => {
  assert.equal(normalizarTono("DIOS"), "SERENA");
  assert.equal(normalizarTono(undefined), "SERENA");
  assert.deepEqual(preferenceFromRow(null), COZY_PREFERENCE_DEFAULT);
  assert.deepEqual(
    preferenceFromRow({ tone: "x", conciseness: "y", language: "fr", followupEnabled: "si" }),
    COZY_PREFERENCE_DEFAULT,
  );
  assert.equal(COZY_PREFERENCE_DEFAULT.followupEnabled, false, "follow-ups apagados por defecto");
});

test("preferenceFromInput solo cambia los campos enviados", () => {
  const previa = { ...COZY_PREFERENCE_DEFAULT, tone: "GUIA" };
  const nueva = preferenceFromInput({ conciseness: "BREVE" }, previa);
  assert.equal(nueva.tone, "GUIA");
  assert.equal(nueva.conciseness, "BREVE");
  assert.equal(nueva.followupEnabled, false);
});

test("guardar y leer preferencia es por clienta; sin fila = default", async () => {
  const db = crearDb();
  assert.deepEqual(await svc.obtenerPreferencia("ana", db), COZY_PREFERENCE_DEFAULT);
  await svc.guardarPreferencia("ana", { tone: "COACH", followupEnabled: true }, db);
  const deAna = await svc.obtenerPreferencia("ana", db);
  assert.equal(deAna.tone, "COACH");
  assert.equal(deAna.followupEnabled, true);
  const deBeto = await svc.obtenerPreferencia("beto", db);
  assert.deepEqual(deBeto, COZY_PREFERENCE_DEFAULT, "la preferencia de Ana no toca a Beto");
});

/* -------------------------------- crisis ----------------------------------- */

test("detecta señales de crisis: autolesión, suicidio, violencia y abuso", () => {
  assert.equal(detectarCrisis("Ya no quiero vivir, me quiero morir"), true);
  assert.equal(detectarCrisis("estoy pensando en suicidarme"), true);
  assert.equal(detectarCrisis("mi pareja me pega cuando se enoja"), true);
  assert.equal(detectarCrisis("sufrí un abuso de niño"), true);
});

test("no marca crisis en mensajes cotidianos", () => {
  assert.equal(detectarCrisis("quiero empezar una práctica de respiración"), false);
  assert.equal(detectarCrisis("qué círculo me conviene para la calma"), false);
  assert.equal(detectarCrisis(""), false);
});

test("la plantilla de crisis trae recursos de México y el CTA a Dharma", () => {
  assert.match(RESPUESTA_CRISIS, /911/);
  assert.match(RESPUESTA_CRISIS, /800-911-2000/);
  const nombres = RECURSOS_CRISIS_MX.map((r) => r.nombre);
  assert.ok(nombres.includes("911"));
  assert.ok(nombres.includes("Línea de la Vida"));
  assert.match(CTA_CRISIS_URL, /^mailto:/);
  assert.doesNotMatch(RESPUESTA_CRISIS, /diagnóstico|diagnostico|tratamiento/i, "nunca finge diagnóstico ni tratamiento");
});

test("cozyReply en crisis responde con la plantilla fija y deriva a humano", () => {
  const respuesta = member.cozyReply("ya no quiero vivir");
  assert.equal(respuesta.topic, "crisis");
  assert.equal(respuesta.handoff, true);
  assert.equal(respuesta.reply, RESPUESTA_CRISIS);
  assert.ok(respuesta.reasons.some((r) => r.clave === "fuente" && r.titulo === "Seguridad"));
});

test("enviarMensaje en crisis NO llama al proveedor y guarda la plantilla", async () => {
  const db = crearDb();
  const conv = await conversacionDe(db);
  const espia = proveedorEspia();
  const resultado = await svc.enviarMensaje(
    { customerId: "ana", conversationId: conv.id, content: "me quiero suicidar", provider: espia.proveedor, memorias: [] },
    AHORA,
    db,
  );
  assert.equal(resultado.ok, true);
  assert.equal(espia.llamadas.length, 0, "el modelo nunca ve una crisis");
  assert.equal(resultado.data.crisis, true);
  assert.equal(resultado.data.assistantMessage.content, RESPUESTA_CRISIS);
  assert.equal(resultado.data.assistantMessage.provider, "crisis-template");
  assert.equal(resultado.data.degradado, false);
});

/* ------------------------------ razones --------------------------------- */

test("cozyReply de un tema reconocido devuelve razones con práctica y fuente", () => {
  const respuesta = member.cozyReply("quiero empezar mi práctica de intención");
  assert.notEqual(respuesta.topic, "otro");
  assert.ok(respuesta.reasons.length >= 2);
  const claves = respuesta.reasons.map((r) => r.clave);
  assert.ok(claves.includes("practica"));
  assert.ok(claves.includes("fuente"));
  for (const r of respuesta.reasons) {
    assert.equal(typeof r.titulo, "string");
    assert.ok(r.detalle.length > 0);
  }
});

test("la razón de memoria solo aparece cuando la memoria se usó", () => {
  const sinMemoria = razones.razonesDeSugerencia(
    { tipo: "circulo", titulo: "Círculo", detalle: "", ciudad: "", esDemo: false },
    {},
  );
  assert.ok(!sinMemoria.some((r) => r.clave === "memoria"));
  const conMemoria = razones.razonesDeSugerencia(
    { tipo: "circulo", titulo: "Círculo", detalle: "", ciudad: "Tijuana", esDemo: false },
    { memoriaUsada: true, ciudad: "Tijuana", carga: "ansiedad" },
  );
  assert.ok(conMemoria.some((r) => r.clave === "memoria"));
  assert.ok(conMemoria.some((r) => r.clave === "ciudad"));
  assert.ok(conMemoria.some((r) => r.clave === "practica"));
});

test("una sugerencia de ejemplo se etiqueta como Ejemplo / Semilla", () => {
  const r = razones.razonesDeSugerencia(
    { tipo: "casa", titulo: "Casa demo", detalle: "", ciudad: "", esDemo: true },
    {},
  );
  assert.ok(r.some((x) => /Ejemplo \/ Semilla/.test(x.detalle)));
});

test("enviarMensaje devuelve razones de memoria y ciudad cuando se usaron", async () => {
  const db = crearDb();
  const conv = await conversacionDe(db);
  const espia = proveedorEspia();
  const resultado = await svc.enviarMensaje(
    {
      customerId: "ana",
      conversationId: conv.id,
      content: "quiero ordenar mi práctica",
      provider: espia.proveedor,
      memorias: ["Le cuesta dormir"],
      memoriaUsada: true,
      ciudad: "Tijuana",
    },
    AHORA,
    db,
  );
  assert.equal(resultado.ok, true);
  const claves = resultado.data.razones.map((r) => r.clave);
  assert.ok(claves.includes("memoria"));
  assert.ok(claves.includes("ciudad"));
});

/* --------------------- sin preferencia = comportamiento previo ------------- */

test("sin preferencia el prompt enviado es idéntico al histórico", async () => {
  const db = crearDb();
  const conv = await conversacionDe(db);
  const espia = proveedorEspia();
  await svc.enviarMensaje(
    { customerId: "ana", conversationId: conv.id, content: "hola", provider: espia.proveedor, memorias: [] },
    AHORA,
    db,
  );
  assert.equal(espia.llamadas[0][0].content, SYSTEM_PROMPT_COZY + bloqueMemoria([]));
});

test("con preferencia COACH el prompt enviado cambia el tono", async () => {
  const db = crearDb();
  const conv = await conversacionDe(db);
  const espia = proveedorEspia();
  await svc.enviarMensaje(
    {
      customerId: "ana",
      conversationId: conv.id,
      content: "hola",
      provider: espia.proveedor,
      memorias: [],
      preferencia: { ...COZY_PREFERENCE_DEFAULT, tone: "COACH" },
    },
    AHORA,
    db,
  );
  assert.match(espia.llamadas[0][0].content, /Tono COACH/);
});
