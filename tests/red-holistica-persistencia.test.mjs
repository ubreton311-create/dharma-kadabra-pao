/**
 * PR 2 · Persistencia del ecosistema holístico.
 *
 * Protege, sin necesitar PostgreSQL:
 *  1. Schemas Zod y helpers puros (slug, clave IANA, folio, importe informativo).
 *  2. Cupo real en `$transaction`: sin sobrecupo, `partySize`, copa, cancelación
 *     que libera lugar, estados honestos del error.
 *  3. `HouseProfessionalApplication` + compatibilidad con `CommunityWaitlist`.
 *  4. Ciudades dinámicas: CityHub + casas/eventos + waitlist; cifras solo reales.
 *  5. Operaciones ADMIN, RBAC y contrato HTTP de los handlers reales.
 *  6. Bloque de schema, seed idempotente, rutas y navegación del panel.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") {
      return asModule(`
        export const NextResponse = {
          json(body, init = {}) {
            return new Response(JSON.stringify(body), {
              status: init.status ?? 200,
              headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
            });
          },
        };
      `);
    }
    if (specifier === "../features") {
      return asModule("export const featureEnabled = () => globalThis.__holFlag !== false;");
    }
    if (specifier === "../../../../lib/holistica/servidor") {
      return asModule(`
        export const cargarDbEcosistema = async () => globalThis.__holDb ?? null;
        export const leerPanelHolistico = async () => globalThis.__holPanel ?? { disponible: false, nodos: [], casas: [], experiencias: [], reservas: [], solicitudes: [], cupos: [] };
      `);
    }
    if (specifier === "../../../../lib/rbac") {
      return asModule(`
        export const authorize = async () => globalThis.__holAuth;
        export const getCustomerPrincipal = async () => globalThis.__holCustomer ?? null;
      `);
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const eco = await import("../lib/holistica/ecosistema.ts");
const servidor = await import("../lib/holistica/servidor.ts");
const vista = await import("../lib/holistica/panel-view.ts");
const { canPerform, isRouteAllowedForRole } = await import("../lib/rbac-config.ts");

const casasHandler = await import("../app/api/holistica/casas/handler.ts");
const experienciasHandler = await import("../app/api/holistica/experiencias/handler.ts");
const reservasHandler = await import("../app/api/holistica/reservas/handler.ts");
const solicitudesCasaHandler = await import("../app/api/holistica/solicitudes-casa/handler.ts");
const adminHandler = await import("../app/api/holistica/admin/handler.ts");

/* ------------------------------- dobles ---------------------------------- */

const EXP_BASE = {
  id: "exp-zen", slug: "cena-conexion-casa-zen", title: "Cena de conexión · 2 tiempos", houseId: "casa-zen",
  house: { name: "Casa Zen", hostName: "Elena" }, city: "Rosarito", stateRegion: "Baja California",
  country: "México", timezone: "America/Tijuana", kind: "CENA", startsAt: "2027-04-10T02:30:00.000Z",
  endsAt: null, capacity: 8, priceMXN: 750, extraCopaMXN: 150, description: "Mesa pequeña",
  includes: "2 tiempos", status: "PUBLISHED", isDemo: false, practices: ["Meditación"], needs: ["Soledad"],
};
const CASA_BASE = {
  id: "casa-zen", slug: "casa-zen-rosarito", name: "Casa Zen", kind: "CASA", city: "Rosarito",
  stateRegion: "Baja California", country: "México", timezone: "America/Tijuana", hostName: "Elena",
  description: "Casa de ejemplo", capacity: 8, status: "ACTIVE", isVerified: true, isDemo: false,
  practices: ["Meditación"], needs: ["Soledad"],
};

function coincide(fila, where = {}) {
  return Object.entries(where).every(([clave, valor]) => {
    const actual = fila[clave];
    if (valor && typeof valor === "object" && Array.isArray(valor.in)) return valor.in.includes(actual);
    return actual === valor;
  });
}

/** Doble estructural de `EcosistemaDb` con estado en memoria y transacción real. */
function crearDb({
  experiencias = [{ ...EXP_BASE }],
  casas = [{ ...CASA_BASE }],
  reservas = [],
  solicitudes = [],
  nodos = [],
  falla = false,
} = {}) {
  const estado = { experiencias, casas, reservas, solicitudes, nodos, waitlist: [], llamadas: [] };
  const tx = {
    holisticExperience: {
      findUnique: async ({ where }) => estado.experiencias.find((e) => e.id === where.id) ?? null,
    },
    experienceReservation: {
      aggregate: async ({ where }) => ({
        _sum: {
          partySize: estado.reservas
            .filter((r) => r.experienceId === where.experienceId && where.status.in.includes(r.status))
            .reduce((n, r) => n + r.partySize, 0),
        },
      }),
      create: async ({ data }) => {
        if (falla) throw new Error("db caída");
        const fila = { id: `res-${estado.reservas.length + 1}`, ...data, createdAt: new Date() };
        estado.reservas.push(fila);
        estado.llamadas.push(["reserva.create", data]);
        return fila;
      },
    },
  };
  const actualizar = (coleccion, id, data) => {
    const fila = estado[coleccion].find((x) => x.id === id);
    if (!fila) {
      const error = new Error("not found");
      error.code = "P2025";
      throw error;
    }
    Object.assign(fila, data);
    estado.llamadas.push([`${coleccion}.update`, { id, data }]);
    return fila;
  };
  const crear = (coleccion, data) => {
    const fila = { id: `${coleccion}-${estado[coleccion].length + 1}`, ...data };
    estado[coleccion].push(fila);
    estado.llamadas.push([`${coleccion}.create`, data]);
    return fila;
  };
  const db = {
    estado,
    $transaction: async (operacion, opciones) => {
      estado.llamadas.push(["$transaction", opciones]);
      return operacion(tx);
    },
    ...tx,
    cityHub: {
      findMany: async (args = {}) => estado.nodos.filter((f) => coincide(f, args.where)).slice(0, args.take ?? 500),
      findUnique: async ({ where }) => estado.nodos.find((f) => f.id === where.id) ?? null,
      create: async ({ data }) => crear("nodos", data),
      update: async ({ where, data }) => actualizar("nodos", where.id, data),
    },
    holisticHouse: {
      findMany: async (args = {}) => estado.casas.filter((f) => coincide(f, args.where)).slice(0, args.take ?? 500),
      create: async ({ data }) => crear("casas", data),
      update: async ({ where, data }) => actualizar("casas", where.id, data),
    },
    holisticExperience: {
      ...tx.holisticExperience,
      findMany: async (args = {}) => estado.experiencias
        .filter((f) => coincide(f, args.where))
        .map((f) => (args.include?.house ? { ...f, house: estado.casas.find((c) => c.id === f.houseId) ?? null } : f))
        .slice(0, args.take ?? 500),
      create: async ({ data }) => crear("experiencias", data),
      update: async ({ where, data }) => actualizar("experiencias", where.id, data),
    },
    experienceReservation: {
      ...tx.experienceReservation,
      findMany: async (args = {}) => estado.reservas.filter((f) => coincide(f, args.where)).slice(0, args.take ?? 500),
      findUnique: async ({ where }) => estado.reservas.find((f) => f.id === where.id) ?? null,
      update: async ({ where, data }) => actualizar("reservas", where.id, data),
    },
    houseProfessionalApplication: {
      findMany: async (args = {}) => estado.solicitudes.filter((f) => coincide(f, args.where)).slice(0, args.take ?? 500),
      findFirst: async (args = {}) => estado.solicitudes.find((f) => coincide(f, args.where)) ?? null,
      create: async ({ data }) => crear("solicitudes", data),
      update: async ({ where, data }) => actualizar("solicitudes", where.id, data),
    },
    communityWaitlist: {
      upsert: async ({ where, create }) => {
        const previa = estado.waitlist.find((f) => f.email === where.email);
        if (previa) return previa;
        estado.waitlist.push(create);
        estado.llamadas.push(["waitlist.create", create]);
        return create;
      },
    },
  };
  return db;
}

const RESERVA = {
  experienciaId: "exp-zen",
  nombre: "Ana Pérez",
  correo: "  Ana@Example.COM ",
  telefono: "",
  partySize: 1,
  wantsCopa: false,
  notas: "",
  consentimiento: true,
  origen: "red-holistica",
  web: "",
};
const SOLICITUD = {
  perfil: "Casa holística",
  nombre: "Casa del Mar",
  correo: "Hola@CasaDelMar.mx",
  ciudad: "Mérida",
  estado: "Yucatán",
  pais: "México",
  zona: "America/Merida",
  descripcion: "Abrimos una casa para círculos pequeños y cenas conscientes.",
  consentimiento: true,
  origen: "red-holistica",
  web: "",
};

/* --------------------------- schemas y helpers ---------------------------- */

test("reservaSchema normaliza correo, aplica defaults y exige consentimiento", () => {
  const datos = eco.reservaSchema.parse({ ...RESERVA, telefono: undefined, partySize: undefined, wantsCopa: undefined, notas: undefined, origen: undefined, web: undefined });
  assert.equal(datos.correo, "ana@example.com");
  assert.equal(datos.partySize, 1);
  assert.equal(datos.wantsCopa, false);
  assert.equal(datos.origen, "red-holistica");
  assert.equal(eco.reservaSchema.safeParse({ ...RESERVA, consentimiento: false }).success, false);
  assert.equal(eco.reservaSchema.safeParse({ ...RESERVA, partySize: 11 }).success, false);
  assert.equal(eco.reservaSchema.safeParse({ ...RESERVA, correo: "ana@" }).success, false);
});

test("solicitudCasaSchema y nodoSchema validan perfil, descripción y zona IANA", () => {
  const datos = eco.solicitudCasaSchema.parse(SOLICITUD);
  assert.equal(datos.correo, "hola@casadelmar.mx");
  assert.equal(eco.solicitudCasaSchema.safeParse({ ...SOLICITUD, descripcion: "corta" }).success, false);
  assert.equal(eco.solicitudCasaSchema.safeParse({ ...SOLICITUD, perfil: "Astronauta" }).success, false);
  assert.equal(eco.nodoSchema.safeParse({ ciudad: "Punta Arenas", timezone: "America/Santiago" }).success, true);
  assert.equal(eco.nodoSchema.safeParse({ ciudad: "Punta Arenas", timezone: "no-es-iana" }).success, false);
  assert.equal(eco.PERFIL_A_KIND["Facilitador/a"], "FACILITADOR");
});

test("accionAdminSchema exige motivo al rechazar y aplica defaults al crear", () => {
  assert.equal(eco.accionAdminSchema.safeParse({ entidad: "solicitud", accion: "rechazar", id: "s1", motivo: "sin" }).success, false);
  const crear = eco.accionAdminSchema.parse({
    entidad: "experiencia", accion: "crear",
    datos: { titulo: "Cena de conexión · 2 tiempos", ciudad: "Rosarito", capacidad: 12, precioMXN: 750, copaMXN: 150, estado: "PUBLISHED" },
  });
  assert.equal(crear.datos.timezone, "America/Tijuana");
  assert.equal(crear.datos.kind, "CENA");
  assert.equal(crear.datos.capacidad, 12);
  assert.equal(crear.datos.copaMXN, 150);
  assert.equal(eco.accionAdminSchema.safeParse({ entidad: "otra", accion: "crear" }).success, false);
});

test("helpers: slug, clave de ciudad, cupo, folio determinista e importe informativo", () => {
  assert.equal(eco.slugDe("Casa Zen · Rosarito"), "casa-zen-rosarito");
  assert.equal(eco.claveHub("Mérida", "México"), "merida|mexico");
  assert.equal(eco.cupoRestante(8, 11), 0);
  assert.equal(eco.cupoRestante(8, 3), 5);
  assert.equal(eco.lugaresDe([{ status: "PENDING", partySize: 2 }, { status: "CANCELLED", partySize: 9 }, { status: "CONFIRMED", partySize: 1 }]), 3);
  const f = eco.folioReserva({ ahora: new Date("2027-03-01T00:00:00Z"), azar: () => 0 });
  assert.equal(f, "DK-RH-20270301-000");
  assert.equal(eco.importeEstimado(750, 150, true, 2), 1800);
  assert.equal(eco.importeEstimado(750, 150, false, 2), 1500);
  assert.equal(eco.importeEstimado(null, 150, true, 2), null);
});

test("los mappers públicos no inventan cifras y convierten fechas a ISO", () => {
  const casa = eco.aCasaPublica(CASA_BASE);
  assert.equal(casa.nombre, "Casa Zen");
  assert.deepEqual(casa.practicas, ["Meditación"]);
  const exp = eco.aExperienciaPublica(EXP_BASE, 3);
  assert.equal(exp.cupoRestante, 5);
  assert.equal(exp.lugaresTomados, 3);
  assert.equal(exp.tipo, "Cena de conexión");
  assert.equal(exp.extraCopaMXN, 150);
  assert.equal(exp.inicio, "2027-04-10T02:30:00.000Z");
  assert.equal(eco.aExperienciaPublica({ ...EXP_BASE, priceMXN: null }, 0).precioMXN, null);
});

/* ------------------------------ cupo real -------------------------------- */

test("crearReserva guarda en transacción, devuelve folio y cupo restante real", async () => {
  const db = crearDb();
  const resultado = await eco.crearReserva(db, eco.reservaSchema.parse(RESERVA), { azar: () => 0 });
  assert.equal(resultado.ok, true);
  assert.match(resultado.folio, /^DK-RH-\d{8}-[0-9A-Z]{3}$/);
  assert.equal(resultado.estado, "PENDING");
  assert.equal(resultado.cupoRestante, 7);
  assert.equal(resultado.importeEstimado, 750);
  assert.equal(db.estado.reservas.length, 1);
  assert.equal(db.estado.reservas[0].guestEmail, "ana@example.com");
  assert.equal(db.estado.reservas[0].status, "PENDING");
  assert.deepEqual(db.estado.llamadas.find((l) => l[0] === "$transaction")?.[1], { isolationLevel: "Serializable" });
});

test("partySize + wantsCopa: 2 lugares, copa $150 y folio con sesión de clienta", async () => {
  const db = crearDb();
  const resultado = await eco.crearReserva(
    db,
    eco.reservaSchema.parse({ ...RESERVA, partySize: 2, wantsCopa: true }),
    { customerId: "cust-1" },
  );
  assert.equal(resultado.ok, true);
  assert.equal(resultado.cupoRestante, 6);
  assert.equal(resultado.importeEstimado, 1800);
  assert.equal(resultado.quiereCopa, true);
  assert.equal(db.estado.reservas[0].customerId, "cust-1");
  assert.equal(db.estado.reservas[0].wantsCopa, true);
});

test("sin sobrecupo: la tercera solicitud recibe CUPO_AGOTADO con cupoRestante 0", async () => {
  const db = crearDb({ experiencias: [{ ...EXP_BASE, capacity: 2 }] });
  assert.equal((await eco.crearReserva(db, eco.reservaSchema.parse(RESERVA))).ok, true);
  assert.equal((await eco.crearReserva(db, eco.reservaSchema.parse(RESERVA))).ok, true);
  const tercera = await eco.crearReserva(db, eco.reservaSchema.parse(RESERVA));
  assert.equal(tercera.ok, false);
  assert.equal(tercera.code, "CUPO_AGOTADO");
  assert.equal(tercera.cupoRestante, 0);
  assert.equal(db.estado.reservas.length, 2);
});

test("partySize mayor al cupo restante se rechaza sin escribir nada", async () => {
  const db = crearDb({ experiencias: [{ ...EXP_BASE, capacity: 2 }], reservas: [
    { id: "r0", experienceId: "exp-zen", status: "CONFIRMED", partySize: 1 },
  ] });
  const resultado = await eco.crearReserva(db, eco.reservaSchema.parse({ ...RESERVA, partySize: 2 }));
  assert.equal(resultado.ok, false);
  assert.equal(resultado.code, "CUPO_AGOTADO");
  assert.equal(resultado.cupoRestante, 1);
  assert.equal(db.estado.reservas.length, 1);
});

test("una reserva CANCELLED libera el cupo", async () => {
  const db = crearDb({ experiencias: [{ ...EXP_BASE, capacity: 1 }], reservas: [
    { id: "r0", experienceId: "exp-zen", status: "CANCELLED", partySize: 1 },
  ] });
  const resultado = await eco.crearReserva(db, eco.reservaSchema.parse(RESERVA));
  assert.equal(resultado.ok, true);
  assert.equal(resultado.cupoRestante, 0);
});

test("experiencia inexistente, no publicada y copa no ofrecida: estados honestos", async () => {
  assert.equal((await eco.crearReserva(crearDb(), eco.reservaSchema.parse({ ...RESERVA, experienciaId: "no-existe" }))).code, "NO_ENCONTRADA");
  assert.equal((await eco.crearReserva(crearDb({ experiencias: [{ ...EXP_BASE, status: "DRAFT" }] }), eco.reservaSchema.parse(RESERVA))).code, "NO_PUBLICADA");
  const sinCopa = await eco.crearReserva(
    crearDb({ experiencias: [{ ...EXP_BASE, extraCopaMXN: null }] }),
    eco.reservaSchema.parse({ ...RESERVA, wantsCopa: true }),
  );
  assert.equal(sinCopa.code, "COPA_NO_OFRECIDA");
});

test("fallo de base devuelve ERROR_BD sin lanzar", async () => {
  const db = crearDb({ falla: true });
  const resultado = await eco.crearReserva(db, eco.reservaSchema.parse(RESERVA));
  assert.equal(resultado.ok, false);
  assert.equal(resultado.code, "ERROR_BD");
});

test("leerCatalogoPublico solo publica ACTIVE/PUBLISHED y calcula cupos", async () => {
  const db = crearDb({
    casas: [{ ...CASA_BASE }, { ...CASA_BASE, id: "c2", slug: "c2", status: "PENDING" }],
    experiencias: [{ ...EXP_BASE }, { ...EXP_BASE, id: "e2", slug: "e2", houseId: null, status: "DRAFT", capacity: 10 }],
    reservas: [{ id: "r1", experienceId: "exp-zen", status: "CONFIRMED", partySize: 3 }, { id: "r2", experienceId: "e2", status: "PENDING", partySize: 9 }],
  });
  const lectura = await eco.leerCatalogoPublico(db);
  assert.equal(lectura.disponible, true);
  assert.equal(lectura.casas.length, 1);
  assert.equal(lectura.experiencias.length, 1);
  assert.equal(lectura.experiencias[0].cupoRestante, 5);
  assert.equal(lectura.experiencias[0].casaNombre, "Casa Zen");
});

test("sin base, degradación honesta: disponible false, listas vacías y motivo", async () => {
  assert.deepEqual(await eco.leerCatalogoPublico(null), { disponible: false, casas: [], experiencias: [], motivo: "sin-base" });
  const rota = crearDb();
  rota.holisticHouse.findMany = async () => { throw new Error("P2021: tabla ausente"); };
  const lectura = await eco.leerCatalogoPublico(rota);
  assert.equal(lectura.disponible, false);
  assert.equal(lectura.motivo, "sin-tablas");
});

/* --------------------------- solicitudes reales --------------------------- */

test("registrarSolicitudCasa persiste en la aplicación real y deja compatibilidad en waitlist", async () => {
  const db = crearDb();
  const resultado = await eco.registrarSolicitudCasa(db, eco.solicitudCasaSchema.parse(SOLICITUD));
  assert.equal(resultado.ok, true);
  assert.equal(resultado.estado, "guardado");
  assert.equal(resultado.compatibleWaitlist, true);
  const fila = db.estado.solicitudes[0];
  assert.equal(fila.kind, "CASA");
  assert.equal(fila.contactEmail, "hola@casadelmar.mx");
  assert.equal(fila.status, "PENDING");
  assert.equal(fila.source, "red-holistica");
  assert.equal(db.estado.waitlist[0].source, "red-holistica-casa");
  assert.equal(db.estado.waitlist[0].ciudadNorm, "merida|mexico");
});

test("solicitud pendiente repetida: duplicado amable, sin segunda fila", async () => {
  const db = crearDb();
  const datos = eco.solicitudCasaSchema.parse(SOLICITUD);
  await eco.registrarSolicitudCasa(db, datos);
  const segunda = await eco.registrarSolicitudCasa(db, datos);
  assert.equal(segunda.estado, "duplicado");
  assert.equal(db.estado.solicitudes.length, 1);
  assert.equal(db.estado.waitlist.length, 1);
});

test("si la compatibilidad con waitlist falla, la solicitud real sigue guardada", async () => {
  const db = crearDb();
  db.communityWaitlist.upsert = async () => { throw new Error("sin columnas"); };
  const resultado = await eco.registrarSolicitudCasa(db, eco.solicitudCasaSchema.parse(SOLICITUD));
  assert.equal(resultado.ok, true);
  assert.equal(resultado.compatibleWaitlist, false);
  assert.equal(db.estado.solicitudes.length, 1);
});

test("error de base en solicitud devuelve ERROR_BD, nunca éxito falso", async () => {
  const db = crearDb();
  db.houseProfessionalApplication.create = async () => { throw new Error("down"); };
  const resultado = await eco.registrarSolicitudCasa(db, eco.solicitudCasaSchema.parse(SOLICITUD));
  assert.equal(resultado.ok, false);
  assert.equal(resultado.code, "ERROR_BD");
});

/* -------------------------- ciudades dinámicas ---------------------------- */

test("combinarCiudades activa nodos con casa/evento y publica solo cifras reales", () => {
  const nodos = eco.combinarCiudades({
    nodos: [
      { city: "Rosarito", stateRegion: "Baja California", country: "México", timezone: "America/Tijuana", region: "mexico", wave: 1, status: "FORMING" },
      { city: "Mérida", country: "México", region: "mexico", wave: 1, status: "FORMING" },
    ],
    casas: [{ city: "Rosarito", country: "México", isDemo: true }],
    experiencias: [{ city: "Rosarito", country: "México", status: "PUBLISHED", isDemo: true }, { city: "Mérida", status: "DRAFT" }],
    conteos: { "rosarito|mexico": 4, "punta arenas|chile": 2 },
  });
  const rosarito = nodos.find((n) => n.clave === "rosarito|mexico");
  assert.equal(rosarito.status, "ACTIVE");
  assert.equal(rosarito.interesadas, 4);
  assert.equal(rosarito.casas, 1);
  assert.equal(rosarito.experiencias, 1);
  assert.equal(rosarito.esDemo, true);
  const merida = nodos.find((n) => n.clave === "merida|mexico");
  assert.equal(merida.status, "FORMING");
  assert.equal(merida.interesadas, undefined);
  const punta = nodos.find((n) => n.clave === "punta arenas|chile");
  assert.equal(punta.status, "FORMING");
  assert.equal(punta.fuente, "waitlist");
  assert.equal(punta.interesadas, 2);
  assert.equal(eco.estadoCiudad(punta), "En formación · 2 interesadas");
  assert.equal(eco.estadoCiudad(merida), "En formación");
});

test("ciudad escrita a mano entra FORMING sin inventar interesadas ni eventos", () => {
  const nodos = eco.combinarCiudades({ ciudadEscrita: "Punta Arenas" });
  assert.equal(nodos.length, 1);
  assert.equal(nodos[0].fuente, "escrita");
  assert.equal(nodos[0].status, "FORMING");
  assert.equal(nodos[0].interesadas, undefined);
  assert.equal(nodos[0].casas, 0);
  assert.equal(nodos[0].experiencias, 0);
  assert.equal(eco.estadoCiudad(nodos[0]), "En formación");
});

test("ciudadesParaMapa añade nodos nuevos y solo pone espera con dato real", () => {
  const nodos = eco.combinarCiudades({
    nodos: [{ city: "Punta Arenas", country: "Chile", region: "latam", wave: 2, timezone: "America/Santiago" }],
    conteos: { "rosarito|mexico": 3, "punta arenas|chile": 2 },
  });
  const ciudades = servidor.ciudadesParaMapa(nodos);
  const rosarito = ciudades.find((c) => c.nombre === "Rosarito");
  assert.equal(rosarito.espera, 3);
  const punta = ciudades.find((c) => c.nombre === "Punta Arenas");
  assert.equal(punta.espera, 2);
  assert.equal(punta.region, "latam");
  assert.equal(punta.zona, "America/Santiago");
  const sinDato = ciudades.find((c) => c.nombre === "Tijuana");
  assert.equal(sinDato.espera, undefined);
});

test("aPanelVista serializa filas crudas sin exponer campos de más", () => {
  const panel = {
    disponible: true,
    nodos: [{ id: "n1", slug: "rosarito-mexico", city: "Rosarito", country: "México", status: "ACTIVE", wave: 1 }],
    casas: [eco.aCasaPublica(CASA_BASE)],
    experiencias: [eco.aExperienciaPublica(EXP_BASE, 1)],
    reservas: [{ id: "r1", folio: "DK-RH-1", experienceId: "exp-zen", guestName: "Ana", guestEmail: "ana@example.com", partySize: 2, wantsCopa: true, status: "PENDING", createdAt: new Date("2027-03-01T00:00:00Z") }],
    solicitudes: [{ id: "s1", kind: "CASA", name: "Casa Sur", city: "Mérida", contactEmail: "sur@example.com", description: "Casa", status: "PENDING", createdAt: new Date("2027-03-01T00:00:00Z") }],
    cupos: [{ id: "exp-zen", titulo: "Cena", capacidad: 8, tomados: 1, cupoRestante: 7 }],
  };
  const v = vista.aPanelVista(panel, { "rosarito|mexico": 3 });
  assert.equal(v.nodos[0].interesadas, 3);
  assert.equal(v.reservas[0].creadoEn, "2027-03-01T00:00:00.000Z");
  assert.equal(v.reservas[0].lugares, 2);
  assert.equal(v.solicitudes[0].status, "PENDING");
  assert.equal(v.conteos["rosarito|mexico"], 3);
});

/* ------------------------------ panel ADMIN ------------------------------- */

test("leerPanel degrada por bloque y recalcula cupos reales", async () => {
  const db = crearDb({ reservas: [{ id: "r1", experienceId: "exp-zen", status: "CONFIRMED", partySize: 2 }] });
  db.cityHub.findMany = async () => { throw new Error("sin tabla"); };
  const panel = await eco.leerPanel(db);
  assert.equal(panel.nodos.length, 0);
  assert.equal(panel.casas.length, 1);
  assert.equal(panel.experiencias[0].cupoRestante, 6);
  assert.deepEqual(panel.cupos[0], { id: "exp-zen", titulo: "Cena de conexión · 2 tiempos", capacidad: 8, tomados: 2, cupoRestante: 6 });
  assert.deepEqual(await eco.leerPanel(null), eco.PANEL_VACIO);
});

test("ADMIN crea una Cena en Casa Zen a $750 MXN con copa $150 y cupo 12", async () => {
  const db = crearDb({ experiencias: [], casas: [] });
  const accion = eco.accionAdminSchema.parse({
    entidad: "experiencia", accion: "crear",
    datos: {
      titulo: "Cena de conexión · 2 tiempos", houseId: "casa-zen", ciudad: "Rosarito",
      estadoRegion: "Baja California", pais: "México", timezone: "America/Tijuana",
      capacidad: 12, precioMXN: 750, copaMXN: 150, estado: "PUBLISHED",
      inicio: "2027-05-01T02:30:00.000Z",
    },
  });
  const resultado = await eco.ejecutarAccionAdmin(db, accion, { id: "u1", email: "paola@dk.mx", role: "ADMIN" });
  assert.equal(resultado.ok, true);
  const fila = db.estado.experiencias[0];
  assert.equal(fila.priceMXN, 750);
  assert.equal(fila.extraCopaMXN, 150);
  assert.equal(fila.capacity, 12);
  assert.equal(fila.status, "PUBLISHED");
  assert.equal(fila.timezone, "America/Tijuana");
  assert.ok(fila.startsAt instanceof Date);
});

test("ADMIN aprueba/rechaza solicitudes con motivo y auditoría", async () => {
  const db = crearDb({ solicitudes: [{ id: "s1", kind: "CASA", status: "PENDING", reviewNote: "" }] });
  const principal = { id: "u1", email: "paola@dk.mx", role: "ADMIN" };
  const ahora = new Date("2027-03-01T00:00:00Z");
  const aprobar = await eco.ejecutarAccionAdmin(db,
    eco.accionAdminSchema.parse({ entidad: "solicitud", accion: "aprobar", id: "s1", motivo: "Casa verificada en Rosarito" }),
    principal, { ahora });
  assert.equal(aprobar.ok, true);
  assert.equal(db.estado.solicitudes[0].status, "APPROVED");
  assert.equal(db.estado.solicitudes[0].reviewedBy, "u1");
  assert.deepEqual(db.estado.solicitudes[0].reviewedAt, ahora);
  const rechazar = await eco.ejecutarAccionAdmin(db,
    eco.accionAdminSchema.parse({ entidad: "solicitud", accion: "rechazar", id: "s1", motivo: "Fuera de la red por ahora" }), principal);
  assert.equal(rechazar.ok, true);
  assert.equal(db.estado.solicitudes[0].status, "REJECTED");
  const inexistente = await eco.ejecutarAccionAdmin(crearDb(),
    eco.accionAdminSchema.parse({ entidad: "solicitud", accion: "aprobar", id: "nope", motivo: "Revisado" }), principal);
  assert.equal(inexistente.code, "NO_ENCONTRADO");
});

test("ADMIN confirma/cancela reservas y recalcula cupos; P2025 y P2002 se traducen", async () => {
  const db = crearDb({ reservas: [{ id: "r1", experienceId: "exp-zen", status: "PENDING", partySize: 2, notes: "" }] });
  const principal = { id: "u1", email: "paola@dk.mx", role: "ADMIN" };
  const confirmar = await eco.ejecutarAccionAdmin(db, eco.accionAdminSchema.parse({ entidad: "reserva", accion: "confirmar", id: "r1" }), principal);
  assert.equal(confirmar.ok, true);
  assert.equal(db.estado.reservas[0].status, "CONFIRMED");
  const cancelar = await eco.ejecutarAccionAdmin(db, eco.accionAdminSchema.parse({ entidad: "reserva", accion: "cancelar", id: "r1", motivo: "No podrá asistir" }), principal);
  assert.equal(cancelar.ok, true);
  assert.equal(db.estado.reservas[0].status, "CANCELLED");
  assert.match(db.estado.reservas[0].notes, /No podrá asistir/);
  const recalcular = await eco.ejecutarAccionAdmin(db, eco.accionAdminSchema.parse({ entidad: "cupos", accion: "recalcular" }), principal);
  assert.equal(recalcular.ok, true);
  assert.equal(recalcular.dato[0].cupoRestante, 8);

  const roto = crearDb();
  roto.holisticHouse.create = async () => { const e = new Error("unique"); e.code = "P2002"; throw e; };
  const duplicado = await eco.ejecutarAccionAdmin(roto,
    eco.accionAdminSchema.parse({ entidad: "casa", accion: "crear", datos: { nombre: "Casa Zen", ciudad: "Rosarito" } }), principal);
  assert.equal(duplicado.code, "NO_VALIDO");
});

test("RBAC: solo ADMIN/ENGINEER operan el panel; colaboradoras y clientas no", () => {
  for (const metodo of ["GET", "POST", "PATCH"]) {
    assert.equal(canPerform("ADMIN", "holisticaAdmin", metodo), true);
    assert.equal(canPerform("ENGINEER", "holisticaAdmin", metodo), true);
    assert.equal(canPerform("COLLABORATOR", "holisticaAdmin", metodo), false);
    assert.equal(canPerform("MARKETING", "holisticaAdmin", metodo), false);
    assert.equal(canPerform("CLIENT", "holisticaAdmin", metodo), false);
  }
  assert.equal(canPerform("ADMIN", "holisticaAdmin", "DELETE"), false);
  assert.equal(isRouteAllowedForRole("ADMIN", "/dashboard/red-holistica"), true);
  assert.equal(isRouteAllowedForRole("ENGINEER", "/dashboard/red-holistica"), true);
  assert.equal(isRouteAllowedForRole("COLLABORATOR", "/dashboard/red-holistica"), false);
  assert.equal(isRouteAllowedForRole("CLIENT", "/dashboard/red-holistica"), false);
});

/* --------------------------- contrato HTTP -------------------------------- */

const post = (path, body) => new Request(`http://localhost${path}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const json = async (respuesta) => ({ status: respuesta.status, body: await respuesta.json() });

test("GET /api/holistica/casas y /experiencias: flag, degradación y catálogo real", async () => {
  globalThis.__holFlag = false;
  globalThis.__holDb = crearDb();
  assert.equal((await json(await casasHandler.GET())).status, 404);
  globalThis.__holFlag = true;
  globalThis.__holDb = null;
  const sinBase = await json(await experienciasHandler.GET());
  assert.equal(sinBase.status, 200);
  assert.equal(sinBase.body.disponible, false);
  assert.deepEqual(sinBase.body.experiencias, []);
  globalThis.__holDb = crearDb();
  const conBase = await json(await casasHandler.GET());
  assert.equal(conBase.body.disponible, true);
  assert.equal(conBase.body.casas[0].nombre, "Casa Zen");
  const exp = await json(await experienciasHandler.GET());
  assert.equal(exp.body.experiencias[0].cupoRestante, 8);
});

test("POST /api/holistica/reservas: 201 con folio, 409 lleno, 400 validación y honeypot", async () => {
  globalThis.__holFlag = true;
  globalThis.__holCustomer = { kind: "customer", id: "c1" };
  globalThis.__holDb = crearDb({ experiencias: [{ ...EXP_BASE, capacity: 1 }] });
  const ok = await json(await reservasHandler.POST(post("/api/holistica/reservas", RESERVA)));
  assert.equal(ok.status, 201);
  assert.match(ok.body.folio, /^DK-RH-/);
  assert.equal(ok.body.cupoRestante, 0);
  assert.equal(ok.body.estado, "PENDING");
  const lleno = await json(await reservasHandler.POST(post("/api/holistica/reservas", RESERVA)));
  assert.equal(lleno.status, 409);
  assert.equal(lleno.body.code, "CUPO_AGOTADO");
  const malo = await json(await reservasHandler.POST(post("/api/holistica/reservas", { ...RESERVA, consentimiento: false })));
  assert.equal(malo.status, 400);
  const bot = await json(await reservasHandler.POST(post("/api/holistica/reservas", { ...RESERVA, web: "spam" })));
  assert.equal(bot.status, 202);
  assert.equal(bot.body.almacenamiento, "descartado");
  globalThis.__holDb = null;
  const sinBase = await json(await reservasHandler.POST(post("/api/holistica/reservas", RESERVA)));
  assert.equal(sinBase.status, 503);
  assert.equal(sinBase.body.code, "SIN_BASE");
});

test("POST /api/holistica/solicitudes-casa: aplicación real y temporal honesto sin base", async () => {
  globalThis.__holFlag = true;
  globalThis.__holDb = crearDb();
  const ok = await json(await solicitudesCasaHandler.POST(post("/api/holistica/solicitudes-casa", SOLICITUD)));
  assert.equal(ok.status, 201);
  assert.equal(ok.body.almacenamiento, "base-de-datos");
  assert.equal(ok.body.compatibleWaitlist, true);
  const duplicado = await json(await solicitudesCasaHandler.POST(post("/api/holistica/solicitudes-casa", SOLICITUD)));
  assert.equal(duplicado.status, 200);
  assert.equal(duplicado.body.duplicado, true);
  globalThis.__holDb = null;
  const temporal = await json(await solicitudesCasaHandler.POST(post("/api/holistica/solicitudes-casa", SOLICITUD)));
  assert.equal(temporal.status, 202);
  assert.equal(temporal.body.almacenamiento, "temporal");
});

test("GET/POST /api/holistica/admin: guardia de rol, panel y acción validada", async () => {
  globalThis.__holFlag = true;
  globalThis.__holDb = crearDb();
  globalThis.__holPanel = { disponible: true, nodos: [], casas: [], experiencias: [], reservas: [], solicitudes: [], cupos: [] };
  globalThis.__holAuth = { ok: false, status: 401, response: new Response(JSON.stringify({ error: "Inicia sesión" }), { status: 401 }) };
  assert.equal((await adminHandler.GET()).status, 401);
  globalThis.__holAuth = { ok: true, principal: { id: "u1", email: "paola@dk.mx", role: "ADMIN" } };
  const panel = await json(await adminHandler.GET());
  assert.equal(panel.status, 200);
  assert.equal(panel.body.ok, true);
  assert.equal(panel.body.panel.disponible, true);
  const invalido = await json(await adminHandler.POST(post("/api/holistica/admin", { entidad: "nope", accion: "crear" })));
  assert.equal(invalido.status, 400);
  const creado = await json(await adminHandler.POST(post("/api/holistica/admin", {
    entidad: "casa", accion: "crear", datos: { nombre: "Casa Horizonte", ciudad: "Mérida", capacidad: 9 },
  })));
  assert.equal(creado.status, 201);
  assert.equal(creado.body.entidad, "casa");
  globalThis.__holDb = null;
  const sinBase = await json(await adminHandler.PATCH(post("/api/holistica/admin", { entidad: "cupos", accion: "recalcular" })));
  assert.equal(sinBase.status, 503);
  assert.equal(sinBase.body.code, "SIN_BASE");
});

/* ----------------------- archivos, schema y seed -------------------------- */

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("el bloque de schema es aditivo: 5 modelos, 8 enums y relación inversa en Customer", () => {
  const schema = leer("prisma/schema.prisma");
  for (const modelo of ["CityHub", "HolisticHouse", "HolisticExperience", "ExperienceReservation", "HouseProfessionalApplication"]) {
    assert.ok(schema.includes(`model ${modelo} {`), `falta model ${modelo}`);
  }
  for (const enumNombre of ["CityHubStatus", "HolisticHouseKind", "HolisticHouseStatus", "HolisticExperienceKind", "HolisticExperienceStatus", "ExperienceReservationStatus", "HouseApplicationKind", "HouseApplicationStatus"]) {
    assert.ok(schema.includes(`enum ${enumNombre} {`), `falta enum ${enumNombre}`);
  }
  assert.ok(schema.includes("holisticReservations      ExperienceReservation[]"));
  assert.ok(schema.includes("extraCopaMXN  Int?"));
  assert.ok(schema.includes("folio        String                      @unique"));
  assert.ok(schema.includes("status      CityHubStatus @default(FORMING)"));
  assert.ok(schema.includes("BLOQUE 100% ADITIVO"));
});

test("seed idempotente: upsert por slug, isDemo, 0 reservas y --report", () => {
  const seed = leer("scripts/seed-holistica.mjs");
  assert.ok(seed.includes('process.argv.includes("--report")'));
  assert.ok(seed.includes("prisma.cityHub.upsert"));
  assert.ok(seed.includes("prisma.holisticHouse.upsert"));
  assert.ok(seed.includes("prisma.holisticExperience.upsert"));
  assert.ok(seed.includes("update: {}"));
  assert.ok(seed.includes("isDemo: true"));
  assert.ok(seed.includes('status: "PUBLISHED"'));
  assert.ok(!seed.includes("experienceReservation.create"));
  assert.ok(seed.includes("0 reservas inventadas"));
  assert.ok(seed.includes("casa-zen-rosarito"));
  assert.ok(seed.includes("priceMXN: 750"));
  assert.ok(seed.includes("extraCopaMXN: 150"));
  assert.ok(leer("package.json").includes('"seed:holistica": "node scripts/seed-holistica.mjs"'));
});

test("rutas, dispatcher, navegación y panel registrados", () => {
  const dispatcher = leer("app/api/[...path]/route.ts");
  for (const clave of ["holistica/casas", "holistica/experiencias", "holistica/reservas", "holistica/solicitudes-casa", "holistica/admin"]) {
    assert.ok(dispatcher.includes(`"${clave}"`), `falta ${clave}`);
  }
  const nav = leer("lib/navigation.ts");
  assert.ok(nav.includes('href: "/dashboard/red-holistica"'));
  assert.ok(nav.includes('roles: ["ADMIN", "ENGINEER"]'));
  const router = leer("app/dashboard/[[...slug]]/page.tsx");
  assert.ok(router.includes('case "red-holistica"'));
  const panel = leer("components/dashboard/red-holistica-panel.tsx");
  for (const pestana of ["Nodos / Ciudades", "Casas Holísticas", "Experiencias / Eventos", "Solicitudes", "Reservas / Intenciones"]) {
    assert.ok(panel.includes(pestana));
  }
  assert.ok(panel.includes("/api/holistica/admin"));
  const vistaServer = leer("app/dashboard/red-holistica/view.tsx");
  assert.ok(vistaServer.includes("getStaffPrincipal"));
  assert.ok(vistaServer.includes("npx prisma db push"));
});

test("la UI pública consume la BD real y mantiene semillas honestas", () => {
  const pagina = leer("app/red-holistica/page.tsx");
  assert.ok(pagina.includes("leerDatosHub"));
  assert.ok(pagina.includes("datosReales={datos.disponible}"));
  const root = leer("components/red-holistica/red-holistica.tsx");
  /* PR 4: el hub pasa también casas ACTIVE y profesionales APPROVED reales. */
  assert.ok(root.includes("<CasasYExperiencias experiencias={experiencias} datosReales={datosReales} casas={casas} />"));
  assert.ok(root.includes("profesionales={profesionales}"));
  const casas = leer("components/red-holistica/casas-experiencias.tsx");
  assert.ok(casas.includes("/api/holistica/reservas"));
  assert.ok(casas.includes("wantsCopa"));
  assert.ok(casas.includes("partySize"));
  assert.ok(casas.includes("c.formulario.folio"));
  assert.ok(casas.includes("datosReales && experiencias.length > 0"));
  const constelacion = leer("components/red-holistica/constelacion.tsx");
  assert.ok(constelacion.includes("hayReales"));
  const unirse = leer("components/red-holistica/unirse-casa.tsx");
  assert.ok(unirse.includes("/api/holistica/solicitudes-casa"));
  assert.ok(unirse.includes("/api/holistica/solicitudes"));
  const css = leer("components/red-holistica/red-holistica.css");
  assert.ok(css.includes(".rh-reserva-folio"));
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"));
  assert.ok(!/[\u4e00-\u9fff]|面板|□|▯|\\ufffd/.test(casas + constelacion + unirse));
});
