/**
 * PR 6 · Cozy proactivo y directorio público: recomendaciones reales con
 * cursos y profesionales, respuesta cálida por carga, follow-up
 * `COZY_FOLLOWUP` respetuoso (uno a la vez, deduplicado, ventana corta),
 * catálogo ampliado sin acentos, directorio sin datos privados y guía de
 * onboarding del hub. Doble de base sin Postgres.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../src/generated/prisma") {
      return { url: "data:text/javascript,export class PrismaClient { constructor(){ throw new Error('sin base'); } }", shortCircuit: true };
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const RAIZ = new URL("../", import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, RAIZ), "utf8");

const {
  buscarSugerenciasReales,
  bloqueContextoCozy,
  respuestaCalidaPorCarga,
  cargaDesdeTexto,
  CARGAS_COZY_IDS,
  PALABRAS_CARGA,
} = await import("../lib/holistica/sugerencias.ts");
const {
  textosSeguimiento,
  crearSeguimientoCozy,
  detectarEventosRecientes,
  generarSeguimientosPendientes,
  listarSeguimientos,
} = await import("../lib/holistica/cozy-followup.ts");
const {
  CATALOGO_PRACTICAS_Y_NECESIDADES,
  buscarEnCatalogo,
  coincideConConsulta,
} = await import("../lib/holistica/catalogo.ts");
const { construirDirectorioPublico } = await import("../lib/holistica/directorio-publico.ts");
const { pasosOnboarding, mostrarGuiaOnboarding } = await import("../lib/member/onboarding.ts");

/* ------------------------------- catálogo ---------------------------------- */

test("el catálogo PR 6 cubre 30–60 prácticas y necesidades con alias sin acentos", () => {
  const practicas = CATALOGO_PRACTICAS_Y_NECESIDADES.filter((n) => n.categoria === "practica");
  const necesidades = CATALOGO_PRACTICAS_Y_NECESIDADES.filter((n) => n.categoria === "necesidad");
  const total = practicas.length + necesidades.length;
  assert.ok(total >= 40 && total <= 60, `total ${total}`);
  assert.ok(practicas.length >= 20);
  assert.ok(necesidades.length >= 12);
  for (const nombre of ["Reiki", "Respiración", "Meditación", "Runas", "Coaching", "Terapia corporal", "Baños de sonido", "Yoga", "Temazcal"]) {
    assert.ok(practicas.some((p) => p.etiqueta === nombre), `falta práctica ${nombre}`);
  }
  for (const nombre of ["Duelo", "Burnout", "Sueño", "Ansiedad", "Soledad", "Menopausia", "Estrés"]) {
    assert.ok(necesidades.some((n) => n.etiqueta === nombre), `falta necesidad ${nombre}`);
  }
  // Alias → etiqueta canónica, sin acentos.
  assert.equal(buscarEnCatalogo("insomnio")[0]?.etiqueta, "Sueño");
  assert.equal(coincideConConsulta(["Sueño"], "insomnio"), true);
  assert.equal(coincideConConsulta(["Respiración"], "respiracion"), true);
  assert.equal(coincideConConsulta(["Meditación"], "otra cosa"), false);
  // Los 13 primeros nodos conservan el orden del lienzo histórico.
  assert.deepEqual(
    CATALOGO_PRACTICAS_Y_NECESIDADES.slice(0, 13).map((n) => n.id),
    ["reiki", "respiracion", "duelo", "coaching", "meditacion", "runas", "terapia-corporal", "escritura", "burnout", "sueno", "ansiedad", "soledad", "cambios"],
  );
});

/* --------------------------- sugerencias de Cozy ---------------------------- */

function dbSugerencias(entrada = {}) {
  return {
    holisticExperience: { findMany: async () => entrada.experiencias ?? [] },
    holisticHouse: { findMany: async () => entrada.casas ?? [] },
    circle: { findMany: async () => entrada.circulos ?? [] },
    cityHub: { findMany: async () => entrada.nodos ?? [] },
    course: { findMany: async () => entrada.cursos ?? [] },
    houseProfessionalApplication: { findMany: async () => entrada.profesionales ?? [] },
  };
}

test("Cozy recomienda cursos publicados y profesionales aprobados reales de su ciudad", async () => {
  const db = dbSugerencias({
    cursos: [
      { title: "Respirar para dormir", category: "Calma", level: "Inicial", isFree: true, status: "PUBLISHED", description: "Respiración y descanso" },
    ],
    profesionales: [
      { name: "Valeria · Facilitadora", kind: "FACILITADOR", city: "Tijuana", focus: "Respiración", practices: ["Respiración", "Reiki"], status: "APPROVED", bookingUrl: "https://ejemplo.com/agendar" },
      { name: "Lejos · Coach", kind: "COACH", city: "Madrid", focus: "Respiración", practices: ["Respiración"], status: "APPROVED" },
    ],
  });
  const resultado = await buscarSugerenciasReales(db, { carga: "sueno", ciudad: "Tijuana", limite: 5 });
  assert.equal(resultado.sinDatos, false);
  const tipos = resultado.sugerencias.map((s) => s.tipo);
  assert.ok(tipos.includes("curso"), "recomienda un curso real");
  assert.ok(tipos.includes("profesional"), "recomienda una profesional aprobada de su ciudad");
  assert.ok(!resultado.sugerencias.some((s) => s.titulo.includes("Lejos")), "no recomienda a otra ciudad");
  const curso = resultado.sugerencias.find((s) => s.tipo === "curso");
  assert.equal(curso.destino, "/mi-cuenta/academia");
  const pro = resultado.sugerencias.find((s) => s.tipo === "profesional");
  assert.equal(pro.destino, "https://ejemplo.com/agendar");
  assert.match(pro.detalle, /Perfil aprobado/);
  const contexto = bloqueContextoCozy(resultado.sugerencias, "Tijuana");
  assert.match(contexto, /Respirar para dormir/);
  assert.match(contexto, /No inventes otros/);
});

test("respuesta cálida por carga: editorial en las seis del hub y nuevas sin diagnosticar", () => {
  assert.match(respuestaCalidaPorCarga("duelo"), /duelo|silencio/i);
  assert.match(respuestaCalidaPorCarga("menopausia"), /etapa|cuerpo/i);
  assert.match(respuestaCalidaPorCarga("carga-inexistente"), /Gracias por contármelo/);
  assert.deepEqual(CARGAS_COZY_IDS, ["sueno", "duelo", "ansiedad", "soledad", "burnout", "cambios", "menopausia", "estres", "proposito"]);
  assert.ok(PALABRAS_CARGA.menopausia.includes("menopausia"));
  // Conserva la detección histórica sin diagnosticar.
  assert.equal(cargaDesdeTexto("No puedo dormir y me siento agotada"), "sueno");
});

/* ------------------------------- follow-up ---------------------------------- */

function coincide(fila, donde = {}) {
  for (const [clave, cond] of Object.entries(donde)) {
    const valor = fila[clave];
    if (cond === undefined) continue;
    if (cond && typeof cond === "object" && !Array.isArray(cond)) {
      if (Array.isArray(cond.in)) { if (!cond.in.includes(valor)) return false; continue; }
      if ("gte" in cond) { if (new Date(valor ?? 0) < new Date(cond.gte)) return false; continue; }
      if ("lt" in cond) { if (!(new Date(valor ?? 0) < new Date(cond.lt))) return false; continue; }
      if (JSON.stringify(valor ?? null) !== JSON.stringify(cond)) return false;
      continue;
    }
    if (valor !== cond) return false;
  }
  return true;
}

function crearDbFollowup({ reservas = [], progresos = [], participaciones = [], sesiones = [], circulos = [], lecciones = [], experiencias = [], notificaciones = [], correos = [] } = {}) {
  const estado = { reservas, progresos, participaciones, sesiones, circulos, lecciones, experiencias, notificaciones, correos };
  let secuencia = 0;
  const nid = (p) => `${p}-${++secuencia}`;
  const db = {
    holisticNotification: {
      async create({ data }) {
        const fila = { id: nid("not"), readAt: null, emailedAt: null, actorId: null, conversationId: null, createdAt: new Date(), ...data };
        estado.notificaciones.push(fila);
        return fila;
      },
      async findMany({ where = {}, take } = {}) {
        const out = estado.notificaciones.filter((n) => coincide(n, where));
        return take ? out.slice(0, take) : out;
      },
      async count({ where = {} } = {}) { return estado.notificaciones.filter((n) => coincide(n, where)).length; },
    },
    customer: {
      async findUnique({ where }) {
        return where?.id === "c1" ? { id: "c1", email: "ana@example.com" } : null;
      },
    },
    emailOutbox: {
      async create({ data }) {
        const fila = { id: nid("mail"), createdAt: new Date(), status: "PENDING", ...data };
        estado.correos.push(fila);
        return fila;
      },
    },
    experienceReservation: {
      async findMany({ where = {} } = {}) { return estado.reservas.filter((r) => coincide(r, where)); },
    },
    holisticExperience: {
      async findMany({ where = {} } = {}) { return estado.experiencias.filter((e) => coincide(e, where)); },
    },
    lessonProgress: {
      async findMany({ where = {} } = {}) { return estado.progresos.filter((p) => coincide(p, where)); },
    },
    lesson: {
      async findMany({ where = {} } = {}) { return estado.lecciones.filter((l) => coincide(l, where)); },
    },
    circleParticipant: {
      async findMany({ where = {} } = {}) { return estado.participaciones.filter((p) => coincide(p, where)); },
    },
    circleSession: {
      async findMany({ where = {} } = {}) { return estado.sesiones.filter((s) => coincide(s, where)); },
    },
    circle: {
      async findMany({ where = {} } = {}) { return estado.circulos.filter((c) => coincide(c, where)); },
    },
  };
  return { db, estado };
}

const AHORA = new Date("2026-06-15T12:00:00Z");
const haceDias = (d) => new Date(AHORA.getTime() - d * 86_400_000);

test("textosSeguimiento pregunta «¿Cómo te sentiste después de…?» según el hecho", () => {
  assert.match(textosSeguimiento({ tipo: "reserva", refId: "r1", titulo: "Cena de conexión", cuando: AHORA }).title, /¿Cómo te sentiste después de apartar tu lugar/);
  assert.match(textosSeguimiento({ tipo: "circulo", refId: "s1", titulo: "Luna nueva", cuando: AHORA }).title, /después de la sesión/);
  assert.match(textosSeguimiento({ tipo: "leccion", refId: "l1", titulo: "Respirar", cuando: AHORA }).title, /después de completar/);
});

test("crearSeguimientoCozy crea un COZY_FOLLOWUP con correo en outbox y deduplica por evento", async () => {
  const { db, estado } = crearDbFollowup();
  const evento = { tipo: "leccion", refId: "curso1:lec1", titulo: "Respirar antes de decidir", cuando: AHORA };
  const primero = await crearSeguimientoCozy(db, "c1", evento);
  assert.equal(primero.creada, true);
  assert.equal(estado.notificaciones.length, 1);
  assert.equal(estado.notificaciones[0].kind, "COZY_FOLLOWUP");
  assert.match(estado.notificaciones[0].targetUrl, /seguimiento=leccion%3Acurso1%3Alec1/);
  assert.equal(estado.correos.length, 1, "el correo queda encolado en el outbox (sin Resend no se envía)");
  assert.equal(estado.correos[0].category, "holistica");
  const segundo = await crearSeguimientoCozy(db, "c1", evento);
  assert.equal(segundo.creada, false, "el mismo hecho no duplica el aviso");
  assert.equal(estado.notificaciones.length, 1);
});

test("generarSeguimientosPendientes: reserva confirmada reciente crea uno solo y respeta al que ya está sin leer", async () => {
  const { db, estado } = crearDbFollowup({
    reservas: [{ id: "r1", experienceId: "e1", folio: "DK-1", customerId: "c1", status: "CONFIRMED", updatedAt: haceDias(2), createdAt: haceDias(3) }],
    experiencias: [{ id: "e1", title: "Cena de conexión" }],
  });
  const gen = await generarSeguimientosPendientes(db, "c1", { ahora: AHORA });
  assert.equal(gen.creada, true);
  assert.equal(gen.evento?.tipo, "reserva");
  // Con ese pendiente sin leer, una segunda apertura no crea otro (aunque haya lección nueva).
  estado.progresos.push({ id: "p1", lessonId: "l1", customerId: "c1", completedAt: haceDias(1) });
  estado.lecciones.push({ id: "l1", title: "Bitácora" });
  const gen2 = await generarSeguimientosPendientes(db, "c1", { ahora: AHORA });
  assert.equal(gen2.creada, false);
  assert.equal(estado.notificaciones.length, 1);
  const lista = await listarSeguimientos(db, "c1");
  assert.equal(lista.length, 1);
  assert.equal(lista[0].kind, "COZY_FOLLOWUP");
  assert.match(lista[0].title, /Cena de conexión/);
});

test("detectarEventosRecientes cubre lección completada y sesión de círculo; la ventana corta descarta lo viejo", async () => {
  const { db } = crearDbFollowup({
    reservas: [{ id: "r-vieja", experienceId: "e1", folio: "DK-0", customerId: "c1", status: "CONFIRMED", updatedAt: haceDias(40), createdAt: haceDias(41) }],
    progresos: [{ id: "p1", lessonId: "l1", customerId: "c1", completedAt: haceDias(3) }],
    lecciones: [{ id: "l1", title: "Respirar antes de decidir" }],
    participaciones: [{ circleId: "cir1", customerId: "c1" }],
    circulos: [{ id: "cir1", name: "Círculo de Luna Nueva" }],
    sesiones: [{ id: "ses1", circleId: "cir1", title: "Luna nueva de junio", startsAt: haceDias(5) }],
  });
  const eventos = await detectarEventosRecientes(db, "c1", { ahora: AHORA });
  assert.deepEqual(eventos.map((e) => e.tipo).sort(), ["circulo", "leccion"]);
  assert.ok(!eventos.some((e) => e.refId === "r-vieja"), "la reserva de hace 40 días no irrumpe");
  const leccion = eventos.find((e) => e.tipo === "leccion");
  assert.equal(leccion.titulo, "Respirar antes de decidir");
});

/* --------------------------- directorio público ----------------------------- */

test("el directorio público publica lo publicado y filtra ciudad/búsqueda sin exponer datos privados", async () => {
  const db = {
    holisticHouse: {
      findMany: async () => [
        { slug: "casa-zen", name: "Casa Zen", kind: "CASA", city: "Rosarito", stateRegion: "Baja California", country: "México", timezone: "America/Tijuana", hostName: "Elena", description: "Cenas de conexión", capacity: 8, isVerified: true, isDemo: false, practices: ["Meditación", "Respiración"], needs: ["Soledad"], bookingUrl: null, schedule: [{ day: "Sábado", time: "19:30" }], contactEmail: "secreto@example.com", contactPhone: "6640000000" },
      ],
    },
    holisticExperience: {
      findMany: async () => [
        { slug: "cena-zen", title: "Cena de conexión", kind: "CENA", city: "Rosarito", country: "México", timezone: "America/Tijuana", capacity: 8, priceMXN: 750, description: "Mesa pequeña", includes: "2 tiempos", isDemo: false, practices: ["Respiración"], needs: [], house: { name: "Casa Zen" } },
      ],
    },
    circle: {
      findMany: async () => [
        { slug: "luna", name: "Luna Nueva", theme: "Intención", description: "Círculo mensual", city: "Tijuana", timezone: "America/Tijuana", capacity: 12, mode: "En línea", durationMinutes: 75, status: "ACTIVE", isPublic: true },
        { slug: "cerrado", name: "Cerrado", theme: "X", city: "Tijuana", timezone: "America/Tijuana", capacity: 6, mode: "En línea", durationMinutes: 60, status: "CLOSED", isPublic: true },
      ],
    },
  };
  const dir = await construirDirectorioPublico(db, {});
  assert.equal(dir.disponible, true);
  assert.equal(dir.casas.length, 1);
  assert.equal(dir.casas[0].isVerified, true);
  assert.match(dir.casas[0].agenda, /Sábado/);
  assert.equal(dir.circulos.length, 1, "el círculo CLOSED no se publica");
  assert.ok(!JSON.stringify(dir).includes("secreto@example.com"), "sin correos privados");
  assert.ok(!JSON.stringify(dir).includes("6640000000"), "sin teléfonos privados");
  assert.equal(dir.totales.practicas + dir.totales.necesidades, CATALOGO_PRACTICAS_Y_NECESIDADES.length);

  const porCiudad = await construirDirectorioPublico(db, { ciudad: "tijuana" });
  assert.equal(porCiudad.casas.length, 0);
  assert.equal(porCiudad.circulos.length, 1);

  const porQ = await construirDirectorioPublico(db, { q: "respiracion" });
  assert.equal(porQ.casas.length, 1, "la búsqueda sin acentos encuentra Respiración");
  assert.ok(porQ.practicasYNecesidades.some((n) => n.etiqueta === "Respiración"));

  const sinBase = await construirDirectorioPublico(null, {});
  assert.equal(sinBase.disponible, false);
  assert.equal(sinBase.casas.length, 0);
});

/* -------------------------------- onboarding -------------------------------- */

test("la guía de onboarding muestra los 5 pasos en orden y se oculta solo con ambos perfiles", () => {
  const pasos = pasosOnboarding({ perfilHolistico: false, perfilMiembroCompleto: false });
  assert.deepEqual(pasos.map((p) => p.id), ["perfil-holistico", "match", "comunidad", "casas", "cozy"]);
  assert.ok(pasos.every((p) => p.href.length > 0 && p.titulo.length > 0));
  assert.equal(pasos[0].completado, false);
  const conPerfiles = pasosOnboarding({ perfilHolistico: true, perfilMiembroCompleto: true });
  assert.equal(conPerfiles[0].completado, true);
  assert.equal(conPerfiles[2].completado, true);
  assert.equal(mostrarGuiaOnboarding({ perfilHolistico: true, perfilMiembroCompleto: true }), false);
  assert.equal(mostrarGuiaOnboarding({ perfilHolistico: true, perfilMiembroCompleto: false }), true);
  assert.equal(mostrarGuiaOnboarding({ perfilHolistico: false, perfilMiembroCompleto: false }), true);
});

test("la página del hub y la de Cozy enlazan la guía PR 6 sin tocar la beta", () => {
  const hub = leer("app/mi-cuenta/page.tsx");
  assert.match(hub, /pasosOnboarding/);
  assert.match(hub, /FEATURE_DK_OPEN_BETA/);
  const cozy = leer("app/mi-cuenta/cozy/page.tsx");
  assert.match(cozy, /¿Qué llevas cargando a solas\?/);
  assert.match(cozy, /generarSeguimientosPendientes/);
  assert.match(cozy, /respuestaCalidaPorCarga/);
  const features = leer("lib/features.ts");
  assert.match(features, /FEATURE_DK_OPEN_BETA/);
  assert.match(features, /"FEATURE_DK_OPEN_BETA"/);
});
