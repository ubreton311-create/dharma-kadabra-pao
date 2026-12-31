/**
 * PR 3 · Match holístico real + Cozy conectado + panel/métricas.
 *
 * Núcleo puro con doble de base (sin Postgres): reciprocidad MUTUAL, interés
 * privado, «Pasar» persistido, opt-in, semillas etiquetadas, degradación
 * honesta de Cozy, moderación ADMIN y agregados reales del reporte.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

/* Los módulos .ts del repo se importan con extensiones implícitas. */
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
  aPerfilMatch,
  combinarMazo,
  perfilHolisticoSchema,
  interesSchema,
  primeraIncidenciaMatch,
  registrarInteres,
  guardarPerfilHolistico,
  perfilPropio,
  listarPerfilesPublicos,
  listarMisIntereses,
  listarMutuos,
  metricasMatch,
  INTENCION_MATCH,
} = await import("../lib/holistica/match.ts");
const {
  PERFILES_SEMILLA,
  leerMazoMatch,
  leerPanelMatch,
  ejecutarAccionMatch,
} = await import("../lib/holistica/match-servidor.ts");
const {
  PALABRAS_CARGA,
  cargaDesdeTexto,
  buscarSugerenciasReales,
  bloqueContextoCozy,
  sugerenciaHonesta,
} = await import("../lib/holistica/sugerencias.ts");
const { loadDashboardReport } = await import("../lib/dashboard/metrics.ts");

/* ------------------------------- doble de BD ------------------------------- */

function filaPerfil(cambios = {}) {
  return {
    id: "p1", customerId: "c1", displayName: "Luz", ageRange: null,
    city: "Tijuana", stateRegion: "Baja California", country: "México",
    timezone: "America/Tijuana", intentions: ["amor", "tribu"],
    practices: ["Meditación"], lifeMoment: "Nuevo ciclo", frase: "Con calma",
    isDiscoverable: true, showCity: true, isDemo: false,
    createdAt: new Date("2026-01-01T00:00:00Z"), ...cambios,
  };
}

function crearDb(perfiles = [], intereses = []) {
  const estado = { perfiles: [...perfiles], intereses: [...intereses], transacciones: [] };
  const donde = (fila, where = {}) => {
    for (const [clave, valor] of Object.entries(where)) {
      if (clave === "OR") {
        if (!Array.isArray(valor) || !valor.some((parte) => donde(fila, parte))) return false;
        continue;
      }
      if (clave === "status" && typeof valor === "object" && Array.isArray(valor.in)) {
        if (!valor.in.includes(fila.status)) return false;
        continue;
      }
      if (clave === "customerId" && typeof valor === "object" && Array.isArray(valor.in)) {
        if (!valor.in.includes(fila.customerId)) return false;
        continue;
      }
      if (fila[clave] !== valor) return false;
    }
    return true;
  };
  const delegate = {
    async findMany({ where } = {}) { return estado.perfiles.filter((f) => donde(f, where)); },
    async findUnique({ where }) { return estado.perfiles.find((f) => donde(f, where)) ?? null; },
    async findFirst({ where } = {}) { return estado.perfiles.find((f) => donde(f, where)) ?? null; },
    async upsert({ where, create, update }) {
      const existe = estado.perfiles.find((f) => donde(f, where));
      if (existe) { Object.assign(existe, update); return existe; }
      const fila = { ...filaPerfil(), ...create };
      estado.perfiles.push(fila);
      return fila;
    },
    async update({ where, data }) {
      const fila = estado.perfiles.find((f) => donde(f, where));
      if (!fila) throw new Error("no existe");
      Object.assign(fila, data);
      return fila;
    },
  };
  const interesDelegate = {
    async findMany({ where } = {}) { return estado.intereses.filter((f) => donde(f, where)); },
    async findFirst({ where } = {}) { return estado.intereses.find((f) => donde(f, where)) ?? null; },
    async create({ data }) {
      const fila = { id: `i${estado.intereses.length + 1}`, status: "PENDING", note: "", ...data };
      estado.intereses.push(fila);
      return fila;
    },
    async update({ where, data }) {
      const fila = estado.intereses.find((f) => donde(f, where));
      if (!fila) throw new Error("no existe");
      Object.assign(fila, data);
      return fila;
    },
    async updateMany({ where, data }) {
      const filas = estado.intereses.filter((f) => donde(f, where));
      filas.forEach((f) => Object.assign(f, data));
      return { count: filas.length };
    },
    async count({ where } = {}) { return estado.intereses.filter((f) => donde(f, where)).length; },
  };
  const db = {
    holisticMatchProfile: delegate,
    matchInterest: interesDelegate,
    async $transaction(operacion, opciones) {
      estado.transacciones.push(opciones);
      return operacion({ holisticMatchProfile: delegate, matchInterest: interesDelegate });
    },
  };
  return { db, estado };
}

/* -------------------------- esquema 100% aditivo --------------------------- */

test("el bloque PR 3 es aditivo y no duplica MemberProfile ni Circle", () => {
  const schema = leer("prisma/schema.prisma");
  assert.equal((schema.match(/^model MemberProfile /gm) ?? []).length, 1);
  assert.equal((schema.match(/^model Circle /gm) ?? []).length, 1);
  assert.equal((schema.match(/^model HolisticMatchProfile /gm) ?? []).length, 1);
  assert.equal((schema.match(/^model MatchInterest /gm) ?? []).length, 1);
  assert.match(schema, /enum MatchInterestStatus/);
  assert.match(schema, /PENDING\n\s+MUTUAL\n\s+DECLINED\n\s+BLOCKED/);
  assert.match(schema, /customerId\s+String\s+@unique/);
  assert.match(schema, /isDiscoverable\s+Boolean\s+@default\(false\)/);
  assert.match(schema, /isDemo\s+Boolean\s+@default\(false\)/);
  assert.match(schema, /@@unique\(\[fromCustomerId, toProfileId, intention\]\)/);
  assert.match(schema, /holisticMatchProfile\s+HolisticMatchProfile\?/);
  assert.match(schema, /matchInterestsFrom\s+MatchInterest\[\]\s+@relation\("MatchInterestFrom"\)/);
  assert.match(schema, /matchInterestsTo\s+MatchInterest\[\]\s+@relation\("MatchInterestTo"\)/);
  assert.ok(schema.indexOf("model HolisticMatchProfile") > schema.indexOf("model CityHub"), "el bloque PR 3 va después del PR 2");
});

test("el dispatcher registra los cinco endpoints nuevos bajo holistica/match", () => {
  const ruta = leer("app/api/[...path]/route.ts");
  for (const clave of ["holistica/match/perfiles", "holistica/match/perfil", "holistica/match/intereses", "holistica/match/admin", "holistica/match/cozy"]) {
    assert.ok(ruta.includes(`"${clave}"`), `falta ${clave}`);
  }
  assert.match(ruta, /"holistica\/match\/admin": \{ GET: matchAdmin.GET, PATCH: matchAdmin.PATCH \}/);
});

/* ------------------------------- DTO y mazo -------------------------------- */

test("el DTO público nunca expone customerId, correo ni notas", () => {
  const dto = aPerfilMatch(filaPerfil({ email: "privado@ejemplo.com", note: "secreto" }));
  assert.equal(dto.id, "p1");
  assert.equal(dto.displayName, "Luz");
  assert.ok(!("customerId" in dto));
  assert.ok(!("email" in dto));
  assert.ok(!("note" in dto));
  assert.ok(!JSON.stringify(dto).includes("privado@ejemplo.com"));
});

test("showCity=false oculta ciudad, estado y país", () => {
  const dto = aPerfilMatch(filaPerfil({ showCity: false }));
  assert.equal(dto.city, "");
  assert.equal(dto.stateRegion, "");
  assert.equal(dto.country, "");
  assert.equal(dto.showCity, false);
});

test("el opt-in de visibilidad está apagado por defecto", () => {
  const datos = perfilHolisticoSchema.parse({
    displayName: "Luz", city: "Tijuana", intentions: ["amor"], timezone: "America/Tijuana",
  });
  assert.equal(datos.isDiscoverable, false);
  assert.equal(datos.showCity, true);
  assert.equal(datos.country, "México");
});

test("el formulario valida intenciones, zona IANA y longitud del nombre", () => {
  assert.equal(perfilHolisticoSchema.safeParse({ displayName: "L", city: "Tijuana", intentions: ["amor"] }).success, false);
  assert.equal(perfilHolisticoSchema.safeParse({ displayName: "Luz", city: "Tijuana", intentions: ["inexistente"] }).success, false);
  assert.equal(perfilHolisticoSchema.safeParse({ displayName: "Luz", city: "Tijuana", intentions: [] }).success, false);
  assert.equal(perfilHolisticoSchema.safeParse({ displayName: "Luz", city: "Tijuana", intentions: ["amor"], timezone: "no-es-una-zona" }).success, false);
  const fallo = perfilHolisticoSchema.safeParse({ displayName: "L", city: "Tijuana", intentions: ["amor"] });
  assert.match(primeraIncidenciaMatch(fallo.error), /cómo quieres/);
});

test("interesSchema solo acepta las cuatro intenciones y dos acciones", () => {
  assert.deepEqual(INTENCION_MATCH, ["amor", "tribu", "proposito", "sanacion"]);
  assert.equal(interesSchema.parse({ toProfileId: "p1", intention: "amor" }).accion, "interes");
  assert.equal(interesSchema.safeParse({ toProfileId: "p1", intention: "otra" }).success, false);
  assert.equal(interesSchema.safeParse({ toProfileId: "p1", intention: "amor", accion: "borrar" }).success, false);
});

test("combinarMazo pone reales primero y completa con semillas etiquetadas", () => {
  const real = aPerfilMatch(filaPerfil({ id: "real", city: "Tijuana", intentions: ["amor"] }));
  const mazo = combinarMazo([real], PERFILES_SEMILLA, { intencion: "amor", ciudad: "Tijuana", minimo: 4 });
  assert.equal(mazo[0].id, "real");
  assert.equal(mazo[0].isDemo, false);
  assert.equal(mazo.length, 2, "con filtro de ciudad solo entran las semillas de esa ciudad");
  assert.ok(mazo.slice(1).every((p) => p.isDemo));
});

test("el mazo filtra por intención y ciudad normalizada (sin acentos)", () => {
  const mazo = combinarMazo([], PERFILES_SEMILLA, { intencion: "sanacion", ciudad: "MÉRIDA", minimo: 4 });
  assert.equal(mazo.length, 1);
  assert.equal(mazo[0].city, "Mérida");
  assert.ok(mazo[0].intentions.includes("sanacion"));
  assert.equal(combinarMazo([], PERFILES_SEMILLA, { intencion: "proposito", ciudad: "Tijuana" }).length, 0);
});

test("los excluidos (Pasar / PENDING / MUTUAL) no vuelven a aparecer", () => {
  const mazo = combinarMazo([], PERFILES_SEMILLA, { intencion: "amor", excluidos: ["semilla-valeria"], minimo: 4 });
  assert.ok(!mazo.some((p) => p.id === "semilla-valeria"));
});

test("las cuatro semillas son de código, isDemo y no inventan clientas", () => {
  assert.equal(PERFILES_SEMILLA.length, 4);
  for (const perfil of PERFILES_SEMILLA) {
    assert.equal(perfil.isDemo, true);
    assert.ok(perfil.id.startsWith("semilla-"));
    assert.ok(!("customerId" in perfil));
    assert.ok(perfil.compat, "la compatibilidad de semilla es ilustrativa");
    assert.ok(perfil.displayName.length > 1);
  }
  const servidor = leer("lib/holistica/match-servidor.ts");
  assert.match(servidor, /no representan clientas reales/);
});

/* -------------------------- reciprocidad del interés ---------------------- */

test("el interés nace PENDING (privado) y usa transacción Serializable", async () => {
  const { db, estado } = crearDb([filaPerfil()]);
  const resultado = await registrarInteres(db, "c2", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" });
  assert.equal(resultado.ok, true);
  assert.equal(resultado.estado, "PENDING");
  assert.equal(estado.intereses.length, 1);
  assert.deepEqual(estado.transacciones[0], { isolationLevel: "Serializable" });
  assert.equal(estado.intereses[0].fromCustomerId, "c2");
  assert.equal(estado.intereses[0].toCustomerId, "c1");
});

test("MUTUAL solo cuando la otra persona ya declaró la misma intención", async () => {
  const { db, estado } = crearDb(
    [filaPerfil(), filaPerfil({ id: "p2", customerId: "c2", displayName: "Mar" })],
    [{ id: "i0", fromCustomerId: "c1", toProfileId: "p2", toCustomerId: "c2", intention: "amor", status: "PENDING", note: "" }],
  );
  const resultado = await registrarInteres(db, "c2", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" });
  assert.equal(resultado.estado, "MUTUAL");
  assert.equal(estado.intereses.find((i) => i.id === "i0").status, "MUTUAL");
});

test("no hay MUTUAL si la intención recíproca es distinta", async () => {
  const { db } = crearDb(
    [filaPerfil()],
    [{ id: "i0", fromCustomerId: "c1", toProfileId: "px", toCustomerId: "c2", intention: "tribu", status: "PENDING", note: "" }],
  );
  const resultado = await registrarInteres(db, "c2", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" });
  assert.equal(resultado.estado, "PENDING");
});

test("el @@unique se respeta: repetir el interés no duplica filas", async () => {
  const { db, estado } = crearDb([filaPerfil()]);
  const datos = { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" };
  await registrarInteres(db, "c2", datos);
  const segunda = await registrarInteres(db, "c2", datos);
  assert.equal(segunda.ok, true);
  assert.equal(estado.intereses.length, 1);
});

test("«Pasar» persiste DECLINED; BLOCKED no se puede reactivar", async () => {
  const { db, estado } = crearDb([filaPerfil()]);
  const pasar = await registrarInteres(db, "c2", { toProfileId: "p1", intention: "amor", accion: "pasar", nota: "" });
  assert.equal(pasar.estado, "DECLINED");
  assert.equal(estado.intereses[0].status, "DECLINED");
  estado.intereses[0].status = "BLOCKED";
  const intento = await registrarInteres(db, "c2", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" });
  assert.equal(intento.ok, false);
  assert.equal(intento.code, "NO_DISPONIBLE");
});

test("no se puede marcar el perfil propio ni uno no descubrible", async () => {
  const { db } = crearDb([filaPerfil()]);
  assert.equal((await registrarInteres(db, "c1", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" })).code, "PROPIO");
  const { db: db2 } = crearDb([filaPerfil({ isDiscoverable: false })]);
  assert.equal((await registrarInteres(db2, "c2", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" })).code, "NO_DISPONIBLE");
});

test("la nota de «Intención especial» queda privada en el interés", async () => {
  const { db, estado } = crearDb([filaPerfil()]);
  await registrarInteres(db, "c2", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "Nos conocimos en el círculo" });
  assert.equal(estado.intereses[0].note, "Nos conocimos en el círculo");
  const publico = await listarPerfilesPublicos(db);
  assert.ok(!JSON.stringify(publico).includes("Nos conocimos"));
});

test("errores de base devuelven ERROR_BD sin fingir un match", async () => {
  const db = { ...crearDb().db, $transaction: async () => { throw new Error("caída"); } };
  const resultado = await registrarInteres(db, "c2", { toProfileId: "p1", intention: "amor", accion: "interes", nota: "" });
  assert.deepEqual(resultado, { ok: false, code: "ERROR_BD", error: "No pudimos guardar tu intención. Inténtalo en unos minutos." });
});

/* ------------------------------ perfil propio ------------------------------ */

test("guardarPerfilHolistico hace upsert y jamás acepta isDemo del cliente", async () => {
  const { db, estado } = crearDb();
  const datos = perfilHolisticoSchema.parse({ displayName: "Luz", city: "Tijuana", intentions: ["amor"], isDiscoverable: true });
  const resultado = await guardarPerfilHolistico(db, "c1", datos);
  assert.equal(resultado.ok, true);
  assert.equal(resultado.creado, true);
  assert.equal(estado.perfiles[0].isDemo, false);
  assert.equal(estado.perfiles[0].isDiscoverable, true);
  const otra = await guardarPerfilHolistico(db, "c1", { ...datos, displayName: "Luz María" });
  assert.equal(otra.creado, false);
  assert.equal(estado.perfiles.length, 1);
});

test("sin base, guardar el perfil degrada con error honesto", async () => {
  const resultado = await guardarPerfilHolistico(null, "c1", perfilHolisticoSchema.parse({ displayName: "Luz", city: "Tijuana", intentions: ["amor"] }));
  assert.equal(resultado.ok, false);
  assert.match(resultado.error, /aún no está disponible/);
});

test("listarPerfilesPublicos solo lee isDiscoverable y tolera fallos", async () => {
  const { db } = crearDb([filaPerfil(), filaPerfil({ id: "p2", customerId: "c2", isDiscoverable: false })]);
  assert.equal((await listarPerfilesPublicos(db)).length, 1);
  assert.equal((await listarPerfilesPublicos(null)).length, 0);
  assert.deepEqual(await listarPerfilesPublicos({ holisticMatchProfile: { findMany: async () => { throw new Error("x"); } } }), []);
});

test("perfilPropio y listarMisIntereses no leen datos de terceras personas", async () => {
  const { db } = crearDb(
    [filaPerfil()],
    [
      { id: "i1", fromCustomerId: "c2", toProfileId: "p1", toCustomerId: "c1", intention: "amor", status: "MUTUAL", note: "" },
      { id: "i2", fromCustomerId: "c3", toProfileId: "px", toCustomerId: "c4", intention: "amor", status: "PENDING", note: "" },
    ],
  );
  assert.equal((await perfilPropio(db, "c1"))?.displayName, "Luz");
  const mios = await listarMisIntereses(db, "c1");
  assert.equal(mios.length, 1);
  assert.equal(mios[0].id, "i1");
});

test("listarMutuos devuelve el nombre de la otra parte y un enlace a su ciudad", async () => {
  const { db } = crearDb(
    [filaPerfil(), filaPerfil({ id: "p2", customerId: "c2", displayName: "Mar", city: "Mérida" })],
    [{ id: "i1", fromCustomerId: "c1", toProfileId: "p2", toCustomerId: "c2", intention: "amor", status: "MUTUAL", note: "" }],
  );
  const mutuos = await listarMutuos(db, "c1");
  assert.equal(mutuos.length, 1);
  assert.equal(mutuos[0].displayName, "Mar");
  assert.equal(mutuos[0].ciudad, "Mérida");
  assert.match(mutuos[0].destino, /#casas/);
  assert.ok(!JSON.stringify(mutuos).includes("customerId"));
  assert.deepEqual(await listarMutuos(db, "c9"), []);
});

test("metricasMatch agrega MUTUAL por intención y ciudad", async () => {
  const { db } = crearDb(
    [filaPerfil(), filaPerfil({ id: "p2", customerId: "c2", city: "Mérida" })],
    [
      { id: "i1", fromCustomerId: "c1", toProfileId: "p2", toCustomerId: "c2", intention: "amor", status: "MUTUAL", note: "" },
      { id: "i2", fromCustomerId: "c2", toProfileId: "p1", toCustomerId: "c1", intention: "amor", status: "MUTUAL", note: "" },
      { id: "i3", fromCustomerId: "c1", toProfileId: "p2", toCustomerId: "c2", intention: "tribu", status: "PENDING", note: "" },
    ],
  );
  const metricas = await metricasMatch(db);
  assert.equal(metricas.mutuos, 2);
  assert.deepEqual(metricas.porIntencion, [{ intention: "amor", total: 2 }]);
  assert.equal(metricas.porCiudad.reduce((n, x) => n + x.total, 0), 2);
  assert.equal(await metricasMatch(null), null);
});

/* ---------------------------- mazo del servidor ---------------------------- */

test("el mazo del servidor declara datosReales=false y cae a semillas sin base", async () => {
  const mazo = await leerMazoMatch({ intencion: "amor" });
  assert.equal(mazo.datosReales, false);
  assert.equal(mazo.perfiles.length, 3, "tres semillas declaran la intención amor");
  assert.ok(mazo.perfiles.every((p) => p.isDemo));
  assert.equal(mazo.perfilPropio, null);
  assert.deepEqual(mazo.mutuos, []);
});

test("el panel ADMIN lista perfiles sin notas y con métricas agregadas", async () => {
  const panel = await leerPanelMatch();
  assert.equal(panel.disponible, false);
  assert.deepEqual(panel.perfiles, []);
  const vista = leer("components/dashboard/red-holistica-panel.tsx");
  assert.match(vista, /\{ id: "match", label: "Match \/ Perfiles" \}/);
  assert.match(vista, /marcar-demo/);
  assert.match(vista, /bloquear/);
  assert.match(vista, /\/api\/holistica\/match\/admin/);
});

test("ejecutarAccionMatch valida acciones y nunca borra perfiles", async () => {
  assert.equal((await ejecutarAccionMatch("borrar", "p1")).code, "VALIDACION");
  assert.equal((await ejecutarAccionMatch("marcar-demo", "p1")).code, "SIN_BASE");
  const codigo = leer("lib/holistica/match-servidor.ts");
  assert.ok(!codigo.includes(".delete("), "el panel de match no elimina filas");
  assert.match(codigo, /ACCIONES_ADMIN/);
});

/* ----------------------------- Cozy conectado ------------------------------ */

test("cargaDesdeTexto reconoce la carga sin diagnosticar", () => {
  assert.equal(cargaDesdeTexto("No puedo dormir y me siento agotada"), "sueno");
  assert.equal(cargaDesdeTexto("Perdí a alguien muy cercano"), "duelo");
  assert.equal(cargaDesdeTexto("hola"), "");
  assert.ok(PALABRAS_CARGA.ansiedad.includes("respiración"));
});

function dbSugerencias(entrada = {}) {
  return {
    holisticExperience: { findMany: async () => entrada.experiencias ?? [] },
    holisticHouse: { findMany: async () => entrada.casas ?? [] },
    circle: { findMany: async () => entrada.circulos ?? [] },
    cityHub: { findMany: async () => entrada.nodos ?? [] },
  };
}

test("Cozy consulta experiencias PUBLICADAS, casas ACTIVAS, círculos y CityHub", async () => {
  const where = [];
  const db = {
    holisticExperience: { findMany: async (args) => { where.push(["experiencias", args.where]); return []; } },
    holisticHouse: { findMany: async (args) => { where.push(["casas", args.where]); return []; } },
    circle: { findMany: async (args) => { where.push(["circulos", args.where]); return []; } },
    cityHub: { findMany: async (args) => { where.push(["nodos", args.where]); return []; } },
  };
  await buscarSugerenciasReales(db, { carga: "ansiedad", ciudad: "Tijuana" });
  assert.deepEqual(where.find((x) => x[0] === "experiencias")[1], { status: "PUBLISHED" });
  assert.deepEqual(where.find((x) => x[0] === "casas")[1], { status: "ACTIVE" });
  assert.deepEqual(where.find((x) => x[0] === "circulos")[1], { isPublic: true });
});

test("sin coincidencia real, Cozy lo dice y ofrece lista de espera", async () => {
  const resultado = await buscarSugerenciasReales(null, { carga: "duelo", ciudad: "Tijuana" });
  assert.equal(resultado.sinDatos, true);
  assert.equal(resultado.sugerencias.length, 1);
  assert.equal(resultado.sugerencias[0].tipo, "espera");
  assert.equal(resultado.sugerencias[0].destino, "#lista");
  assert.match(resultado.sugerencias[0].titulo, /Todavía no hay una propuesta publicada/);
  assert.match(bloqueContextoCozy(resultado.sugerencias, "Tijuana"), /ofrece la lista de espera/);
  assert.equal(sugerenciaHonesta("Mérida").ciudad, "Mérida");
});

test("las semillas de la BD no cuentan como propuesta real", async () => {
  const db = dbSugerencias({
    experiencias: [{ title: "Cena semilla", city: "Tijuana", status: "PUBLISHED", isDemo: true }],
    nodos: [{ city: "Tijuana", status: "ACTIVE", source: "seed" }],
  });
  const resultado = await buscarSugerenciasReales(db, { carga: "soledad", ciudad: "Tijuana" });
  assert.equal(resultado.sinDatos, true);
  assert.equal(resultado.sugerencias[0].tipo, "espera");
  assert.ok(resultado.ejemplos.length >= 1, "los ejemplos se entregan aparte y etiquetados");
});

test("con datos reales solo se recomienda lo publicado y activo de su ciudad", async () => {
  const db = dbSugerencias({
    experiencias: [
      { title: "Respiración y calma", city: "Tijuana", priceMXN: 750, isDemo: false, practices: ["Respiración"] },
      { title: "Retiro de otra ciudad", city: "Mérida", isDemo: false },
    ],
    casas: [{ name: "Casa Real", city: "Tijuana", isDemo: false, capacity: 8 }],
    circulos: [{ name: "Círculo de calma", city: "Tijuana", theme: "Ansiedad", isPublic: true, status: "ACTIVE" }],
  });
  const resultado = await buscarSugerenciasReales(db, { carga: "ansiedad", ciudad: "Tijuana", limite: 3 });
  assert.equal(resultado.sinDatos, false);
  assert.ok(resultado.sugerencias.every((s) => s.tipo !== "espera" && !s.esDemo));
  const contexto = bloqueContextoCozy(resultado.sugerencias, "Tijuana");
  assert.match(contexto, /No inventes otros círculos/);
  assert.match(contexto, /Respiración y calma/);
  assert.match(contexto, /Casa Real/);
  assert.ok(!contexto.includes("Retiro de otra ciudad"));
});

test("el bloque de Cozy etiqueta explícitamente los ejemplos semilla", () => {
  const bloque = bloqueContextoCozy([
    { tipo: "experiencia", titulo: "Ejemplo", detalle: "x", destino: "#casas", ciudad: "Tijuana", esDemo: true },
  ], "Tijuana");
  assert.match(bloque, /Ejemplo \/ Semilla/);
  assert.match(bloque, /Nunca presentes un ejemplo como dato confirmado/);
});

test("Cozy sigue usando DeepSeek y memoria opt-in apagada por defecto", () => {
  const proveedor = leer("lib/cozy/provider.ts");
  assert.match(proveedor, /deepseek|DEEPSEEK/i);
  const handler = leer("app/api/cozy/conversations/[id]/messages/handler.ts");
  assert.match(handler, /resolverProveedor/);
  assert.match(handler, /bloqueContextoCozy/);
  assert.match(handler, /buscarSugerenciasReales/);
  assert.match(handler, /cozyMemoryEnabled\(\)/);
  const servicio = leer("lib/cozy/service.ts");
  assert.match(servicio, /contextoRed/);
  assert.match(servicio, /bloqueMemoria\(entrada\.memorias\)/);
  const acceso = leer("lib/cozy/access.ts");
  assert.match(acceso, /FEATURE_DK_COZY_MEMORY/);
  const legacy = leer("app/api/cozy/handler.ts");
  assert.ok(legacy.length > 100, "el endpoint legacy /api/cozy sigue intacto");
});

test("la sección «¿Qué llevas cargando a solas?» consulta la API real antes de sugerir", () => {
  const showcase = leer("components/red-holistica/cozy-comunidad.tsx");
  assert.match(showcase, /\/api\/holistica\/match\/cozy/);
  assert.match(showcase, /sinDatos/);
  assert.match(showcase, /lista de espera/);
  assert.match(showcase, /Ejemplo \/ Semilla/);
  assert.match(showcase, /role="tablist"/);
});

test("/mi-cuenta/cozy pinta la red real u ofrece la lista de espera", () => {
  const pagina = leer("app/mi-cuenta/cozy/page.tsx");
  assert.match(pagina, /buscarSugerenciasReales/);
  assert.match(pagina, /Todavía no hay una propuesta publicada/);
  assert.match(pagina, /Dejar mi interés en la lista de espera/);
  assert.match(pagina, /perfilPropio/);
});

/* --------------------------- UI del mazo y copy ---------------------------- */

test("el mazo consume la API real y ya no depende de perfilesDemo", () => {
  const mazo = leer("components/red-holistica/match-demo.tsx");
  assert.match(mazo, /\/api\/holistica\/match\/perfiles/);
  assert.match(mazo, /\/api\/holistica\/match\/intereses/);
  assert.match(mazo, /\/api\/holistica\/match\/perfil/);
  assert.ok(!mazo.includes("perfilesDemo"), "ya no usa los perfiles de ejemplo estáticos");
  assert.match(mazo, /Ejemplo \/ Semilla/);
  assert.match(mazo, /Match consciente/);
  assert.match(mazo, /isDiscoverable: form.isDiscoverable/);
  assert.match(mazo, /rh-match-ciudad/);
  assert.match(mazo, /setPointerCapture/);
  assert.match(mazo, /rh:tab/);
});

test("el endpoint de intereses no persiste sobre semillas de código", () => {
  const handler = leer("app/api/holistica/match/intereses/handler.ts");
  assert.match(handler, /startsWith\("semilla-"\)/);
  assert.match(handler, /202/);
  assert.match(handler, /sesionMatch/);
});

test("el panel y la API de match aplican guardia ADMIN/ENGINEER", () => {
  const handler = leer("app/api/holistica/match/admin/handler.ts");
  assert.match(handler, /authorize\("holisticaAdmin", "GET"\)/);
  assert.match(handler, /authorize\("holisticaAdmin", "PATCH"\)/);
  const rbac = leer("lib/rbac-config.ts");
  assert.match(rbac, /holisticaAdmin: \{\n\s+GET: \["ADMIN", "ENGINEER"\]/);
});

test("/mi-cuenta muestra el estado real del match de la clienta", () => {
  const pagina = leer("app/mi-cuenta/page.tsx");
  assert.match(pagina, /leerMazoMatch/);
  assert.match(pagina, /Match holístico/);
  assert.match(pagina, /red-holistica#como-funciona/);
});

/* ------------------------------- reportes --------------------------------- */

test("el reporte incluye el bloque holístico con conteos reales y degradación", async () => {
  const contador = (valor, where) => ({ count: async (args) => (args?.where ? (JSON.stringify(args.where) === JSON.stringify(where) ? valor : valor) : valor) });
  const db = {
    customer: contador(4), membership: contador(1), contentReport: contador(0),
    communityInvite: contador(0), communityWaitlist: contador(0), communityModerator: contador(0),
    post: contador(0),
    membershipList: { findMany: async () => [] },
    communityWaitlistList: { findMany: async () => [] },
    entitlementGrant: { findMany: async () => [] },
    course: { findMany: async () => [] }, lesson: { findMany: async () => [] },
    enrollment: { findMany: async () => [] }, lessonProgress: { findMany: async () => [] },
    cozyConversation: contador(0), cozyMessage: contador(0), auditLog: { findMany: async () => [] },
    experienceReservation: contador(3), holisticHouse: contador(2),
    houseProfessionalApplication: contador(1), matchInterest: contador(5),
    holisticMatchProfile: contador(4),
    /* PR 4: mensajería consciente, solo conteos agregados. */
    matchMessage: contador(7), matchConversation: contador(6),
    matchReport: contador(2),
  };
  const reporte = await loadDashboardReport(new Date("2026-01-01T00:00:00Z"), db);
  assert.deepEqual(reporte.holistica, {
    reservas: 3, casasActivas: 2, solicitudesPendientes: 1, matchesMutuos: 5, perfilesVisibles: 4,
    mensajes: 7, conversacionesActivas: 6, conversacionesBloqueadas: 6, reportesPendientes: 2,
  });
  const vista = leer("app/dashboard/reportes/view.tsx");
  assert.match(vista, /Reservas de experiencias/);
  assert.match(vista, /Casas activas/);
  assert.match(vista, /Solicitudes pendientes/);
  assert.match(vista, /Matches mutuos/);
  assert.match(vista, /Mensajes conscientes publicados/);
  assert.match(vista, /Reportes de conversación pendientes/);
  assert.match(vista, /blocks.length/);
});

test("sin delegados del bloque holístico, el reporte degradado a null y no a cero", async () => {
  const db = {
    customer: { count: async () => 1 }, membership: { count: async () => 0 },
    contentReport: { count: async () => 0 }, communityInvite: { count: async () => 0 },
    communityWaitlist: { count: async () => 0 }, communityModerator: { count: async () => 0 },
    post: { count: async () => 0 },
    membershipList: { findMany: async () => [] }, communityWaitlistList: { findMany: async () => [] },
    entitlementGrant: { findMany: async () => [] }, course: { findMany: async () => [] },
    lesson: { findMany: async () => [] }, enrollment: { findMany: async () => [] },
    lessonProgress: { findMany: async () => [] }, cozyConversation: { count: async () => 0 },
    cozyMessage: { count: async () => 0 }, auditLog: { findMany: async () => [] },
  };
  const reporte = await loadDashboardReport(new Date("2026-01-01T00:00:00Z"), db);
  assert.equal(reporte.holistica, null);
});

/* ---------------------------------- seed ---------------------------------- */

test("seed:matches es idempotente y no inventa clientas ni perfiles", () => {
  const seed = leer("scripts/seed-matches.mjs");
  assert.match(seed, /sin inventar usuarios\/clientas|sin inventar/i);
  assert.ok(!seed.includes(".create("), "el seed de match no inserta");
  assert.ok(!seed.includes(".upsert("), "el seed de match no inserta");
  assert.match(seed, /holisticMatchProfile\.count/);
  assert.match(seed, /matchInterest\.count/);
  assert.match(seed, /SEMILLAS_CODIGO/);
  const pkg = leer("package.json");
  assert.match(pkg, /"seed:matches": "node scripts\/seed-matches.mjs"/);
  const holistica = leer("scripts/seed-holistica.mjs");
  assert.match(holistica, /Match \(PR 3\)/);
});
