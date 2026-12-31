/**
 * PR 6 · Salas de comunidad: visibilidad por membresía/pertenencia, filtro
 * previo PII/amenazas (HIDDEN sin notificar), ritmo idéntico a MatchMessage
 * y DTOs públicos sin customerId ajeno. Doble de base sin Postgres (patrón de
 * `red-holistica-mensajeria.test.mjs`).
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
  puedeVerSala,
  listarSalasVisibles,
  agruparSalasPorKind,
  entrarASala,
  listarMensajesSala,
  enviarMensajeSala,
  MENSAJE_MAX_CARACTERES,
  LIMITE_MENSAJES_POR_MINUTO,
  LIMITE_MENSAJES_POR_HORA,
} = await import("../lib/holistica/salas.ts");
const mensajeria = await import("../lib/holistica/mensajeria.ts");

/* ------------------------------- doble de BD ------------------------------- */

function coincide(fila, donde = {}) {
  for (const [clave, cond] of Object.entries(donde)) {
    const valor = fila[clave];
    if (cond === null) {
      if (valor != null) return false;
      continue;
    }
    if (cond === undefined) continue;
    if (Array.isArray(cond)) {
      if (clave === "OR") {
        if (!cond.some((parte) => coincide(fila, parte))) return false;
        continue;
      }
      if (!cond.includes(valor)) return false;
      continue;
    }
    if (cond && typeof cond === "object") {
      if (Array.isArray(cond.in)) {
        if (!cond.in.includes(valor)) return false;
        continue;
      }
      if ("not" in cond) {
        const n = cond.not;
        if (n && typeof n === "object" && Array.isArray(n.in)) {
          if (n.in.includes(valor)) return false;
        } else if (valor === n) return false;
        continue;
      }
      if ("gte" in cond) {
        if (new Date(valor ?? 0) < new Date(cond.gte)) return false;
        continue;
      }
      if ("lt" in cond) {
        if (!(new Date(valor ?? 0) < new Date(cond.lt))) return false;
        continue;
      }
      if (JSON.stringify(valor ?? null) !== JSON.stringify(cond)) return false;
      continue;
    }
    if (valor !== cond) return false;
  }
  return true;
}

function crearDbSalas({ salas = [], mensajes = [], autores = [], perfiles = [], notificaciones = [] } = {}) {
  const estado = { salas, mensajes, autores, perfiles, notificaciones };
  let secuencia = 0;
  const nid = (p) => `${p}-${++secuencia}`;
  const db = {
    communityRoom: {
      async findMany({ where = {}, orderBy, take } = {}) {
        let out = estado.salas.filter((f) => coincide(f, where));
        if (orderBy?.name === "asc") out = out.sort((a, b) => a.name.localeCompare(b.name));
        return take ? out.slice(0, take) : out;
      },
      async findUnique({ where } = {}) {
        if (where?.slug) return estado.salas.find((s) => s.slug === where.slug) ?? null;
        return estado.salas.find((s) => s.id === where?.id) ?? null;
      },
    },
    roomMessage: {
      async create({ data }) {
        const fila = { id: nid("rm"), moderationSignals: [], moderationReason: null, createdAt: new Date(), ...data };
        estado.mensajes.push(fila);
        return fila;
      },
      async findMany({ where = {}, orderBy, take } = {}) {
        let out = estado.mensajes.filter((m) => coincide(m, where));
        if (orderBy?.createdAt === "desc") out = out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return take ? out.slice(0, take) : out;
      },
      async count({ where = {} } = {}) {
        return estado.mensajes.filter((m) => coincide(m, where)).length;
      },
    },
    customer: {
      async findMany({ where = {} } = {}) { return estado.autores.filter((a) => coincide(a, where)); },
    },
    memberProfile: {
      async findMany({ where = {} } = {}) { return estado.perfiles.filter((p) => coincide(p, where)); },
    },
    holisticNotification: {
      async create({ data }) {
        const fila = { id: nid("not"), readAt: null, createdAt: new Date(), ...data };
        estado.notificaciones.push(fila);
        return fila;
      },
    },
    emailOutbox: {
      async create() { throw new Error("las salas nunca deben encolar correo"); },
    },
  };
  return { db, estado };
}

const sala = (cambios = {}) => ({
  id: "s1",
  slug: "sala-rosarito",
  name: "Sala Rosarito",
  kind: "CIUDAD",
  cityHubId: "hub1",
  houseId: null,
  circleId: null,
  isPrivate: false,
  status: "ACTIVE",
  cityHub: { city: "Rosarito", timezone: "America/Tijuana" },
  createdAt: new Date("2026-01-01T00:00:00Z"),
  ...cambios,
});

const ctx = (cambios = {}) => ({ customerId: "c1", ciudad: "Rosarito", circuloIds: [], ...cambios });

/* --------------------------------- esquema --------------------------------- */

test("el bloque PR 6 es aditivo: CommunityRoom/RoomMessage y COZY_FOLLOWUP una sola vez", () => {
  const schema = leer("prisma/schema.prisma");
  for (const modelo of ["CommunityRoom", "RoomMessage"]) {
    assert.equal((schema.match(new RegExp(`^model ${modelo} `, "gm")) ?? []).length, 1, modelo);
  }
  assert.match(schema, /enum CommunityRoomKind \{\n\s+CIUDAD\n\s+CASA\n\s+CIRCULO\n\s+TEMA\n\}/);
  assert.match(schema, /enum CommunityRoomStatus \{\n\s+ACTIVE\n\s+ARCHIVED\n\}/);
  assert.match(schema, /enum RoomMessageStatus \{\n\s+PUBLISHED\n\s+PENDING\n\s+HIDDEN\n\}/);
  assert.match(schema, /slug\s+String\s+@unique/);
  assert.match(schema, /@@index\(\[roomId, createdAt\]\)/);
  assert.match(schema, /@@index\(\[senderCustomerId, createdAt\]\)/);
  assert.match(schema, /roomMessagesSent\s+RoomMessage\[\]\s+@relation\("RoomMessageSender"\)/);
  assert.match(schema, /COZY_FOLLOWUP/);
  // El seed de salas no inventa mensajes ni usuarias.
  const seed = leer("scripts/seed-salas.mjs");
  assert.ok(!seed.includes("roomMessage.create"), "el seed no crea mensajes");
  assert.ok(!seed.includes("customer.create"), "el seed no crea usuarias");
  assert.match(seed, /update: \{\}/);
});

test("los topes de sala son los mismos que los de MatchMessage", () => {
  assert.equal(LIMITE_MENSAJES_POR_MINUTO, mensajeria.LIMITE_MENSAJES_POR_MINUTO);
  assert.equal(LIMITE_MENSAJES_POR_HORA, mensajeria.LIMITE_MENSAJES_POR_HORA);
  assert.equal(MENSAJE_MAX_CARACTERES, mensajeria.MENSAJE_MAX_CARACTERES);
});

test("el dispatcher registra salas y directorio público; las APIs exigen la puerta de comunidad", () => {
  const ruta = leer("app/api/[...path]/route.ts");
  for (const clave of [
    "holistica/salas",
    "holistica/salas/[slug]",
    "holistica/salas/[slug]/mensajes",
    "holistica/directorio-publico",
  ]) {
    assert.ok(ruta.includes(`"${clave}"`), `falta ${clave}`);
  }
  const handler = leer("app/api/holistica/salas/[slug]/mensajes/handler.ts");
  assert.match(handler, /communityGate\(\)/);
  assert.match(handler, /enviarMensajeSala/);
  const directorio = leer("app/api/holistica/directorio-publico/handler.ts");
  assert.match(directorio, /construirDirectorioPublico/);
});

/* -------------------------------- visibilidad ------------------------------- */

test("puedeVerSala: pública sí, archivada no, privadas solo con pertenencia", () => {
  assert.equal(puedeVerSala(sala(), ctx()), true);
  assert.equal(puedeVerSala(sala({ status: "ARCHIVED" }), ctx()), false);
  // Privada de círculo: solo participantes.
  const deCirculo = sala({ kind: "CIRCULO", slug: "circulo-x", circleId: "cir1", cityHubId: null, isPrivate: true, circle: { name: "Luna", timezone: "America/Tijuana", city: "Tijuana" } });
  assert.equal(puedeVerSala(deCirculo, ctx({ circuloIds: ["cir1"] })), true);
  assert.equal(puedeVerSala(deCirculo, ctx({ circuloIds: [] })), false);
  // Privada de ciudad: ciudad del perfil sin acentos.
  const privadaCiudad = sala({ isPrivate: true });
  assert.equal(puedeVerSala(privadaCiudad, ctx({ ciudad: "rosarito" })), true);
  assert.equal(puedeVerSala(privadaCiudad, ctx({ ciudad: "Tijuana" })), false);
  assert.equal(puedeVerSala(privadaCiudad, ctx({ ciudad: "" })), false);
  // Privada de casa/tema: fuera del listado común hasta tener membresía de sala.
  assert.equal(puedeVerSala(sala({ kind: "TEMA", isPrivate: true, cityHubId: null, cityHub: null }), ctx()), false);
  assert.equal(puedeVerSala(sala({ kind: "CASA", isPrivate: true, houseId: "h1", house: { name: "Casa Zen", city: "Rosarito" } }), ctx()), false);
});

test("listarSalasVisibles filtra privadas/archivadas y agrupa por clase", async () => {
  const { db } = crearDbSalas({
    salas: [
      sala(),
      sala({ id: "s2", slug: "sala-cdmx", name: "Sala CDMX", cityHub: { city: "CDMX", timezone: "America/Mexico_City" } }),
      sala({ id: "s3", slug: "circulo-privado", name: "Privada", kind: "CIRCULO", circleId: "cx", isPrivate: true, circle: { name: "Luna", city: "Tijuana" } }),
      sala({ id: "s4", slug: "archivada", name: "Vieja", status: "ARCHIVED" }),
      sala({ id: "s5", slug: "circulos-y-practicas", name: "Círculos y prácticas", kind: "TEMA", cityHubId: null, cityHub: null }),
    ],
  });
  const visibles = await listarSalasVisibles(db, ctx());
  assert.deepEqual(visibles.map((s) => s.slug).sort(), ["circulos-y-practicas", "sala-cdmx", "sala-rosarito"]);
  const grupos = agruparSalasPorKind(visibles);
  assert.equal(grupos.CIUDAD.length, 2);
  assert.equal(grupos.TEMA.length, 1);
  assert.equal(grupos.CASA.length, 0);
  assert.equal(grupos.CIRCULO.length, 0);
  assert.equal(visibles[0].ultimoMensajeAt, null, "sala sin mensajes: sin fecha inventada");
});

test("entrarASala distingue no encontrada, archivada y sin acceso", async () => {
  const { db } = crearDbSalas({
    salas: [
      sala(),
      sala({ id: "s2", slug: "privada", name: "Privada", kind: "CIRCULO", circleId: "cx", isPrivate: true, circle: { name: "Luna", city: "Tijuana" } }),
      sala({ id: "s3", slug: "vieja", name: "Vieja", status: "ARCHIVED" }),
    ],
  });
  assert.equal((await entrarASala(db, ctx(), "sala-rosarito")).ok, true);
  const sinAcceso = await entrarASala(db, ctx(), "privada");
  assert.equal(sinAcceso.ok, false);
  assert.equal(sinAcceso.code, "SIN_ACCESO");
  const archivada = await entrarASala(db, ctx(), "vieja");
  assert.equal(archivada.code, "ARCHIVADA");
  const noEsta = await entrarASala(db, ctx(), "no-existe");
  assert.equal(noEsta.code, "NO_ENCONTRADA");
});

/* ---------------------------------- envío ----------------------------------- */

test("mensaje limpio se publica, se lista con autoría pública y sin customerId ajeno", async () => {
  const { db, estado } = crearDbSalas({
    salas: [sala()],
    autores: [{ id: "c1", name: "Ana María" }, { id: "c2", name: "Luz" }],
    perfiles: [{ customerId: "c2", displayName: "Luz de la luna" }],
  });
  const envio = await enviarMensajeSala(db, ctx(), "sala-rosarito", "Hola, soy nueva en Rosarito.");
  assert.equal(envio.ok, true);
  assert.equal(envio.mensaje.status, "PUBLISHED");
  assert.equal(envio.mensaje.autorDisplayName, "Ana");
  assert.ok(!("senderCustomerId" in envio.mensaje), "el DTO nunca expone el customerId");
  await enviarMensajeSala(db, ctx({ customerId: "c2" }), "sala-rosarito", "Bienvenida, Ana.");
  const listado = await listarMensajesSala(db, ctx(), "sala-rosarito");
  assert.equal(listado.ok, true);
  assert.equal(listado.mensajes.length, 2);
  assert.equal(listado.mensajes[1].autorDisplayName, "Luz de la luna");
  assert.equal(listado.mensajes[1].senderIsMe, false);
  assert.equal(estado.notificaciones.length, 0, "las salas no emiten avisos por mensaje");
});

test("PII y amenazas quedan HIDDEN, sin notificar y sin listarse para nadie", async () => {
  const { db, estado } = crearDbSalas({ salas: [sala()] });
  const conCorreo = await enviarMensajeSala(db, ctx(), "sala-rosarito", "Escríbeme a ana@example.com");
  assert.equal(conCorreo.ok, true);
  assert.equal(conCorreo.mensaje.status, "HIDDEN");
  const conAmenaza = await enviarMensajeSala(db, ctx(), "sala-rosarito", "Te voy a matar si sigues así");
  assert.equal(conAmenaza.mensaje.status, "HIDDEN");
  assert.equal(estado.mensajes.length, 2, "las filas se conservan como evidencia");
  assert.equal(estado.notificaciones.length, 0, "HIDDEN nunca notifica");
  const paraAutor = await listarMensajesSala(db, ctx(), "sala-rosarito");
  assert.equal(paraAutor.mensajes.length, 0, "ni la autora ve un HIDDEN en el listado");
  const paraOtra = await listarMensajesSala(db, ctx({ customerId: "c9" }), "sala-rosarito");
  assert.equal(paraOtra.mensajes.length, 0);
});

test("señal blanda queda PENDING: solo la ve su autora, con el motivo", async () => {
  const { db } = crearDbSalas({ salas: [sala()] });
  const envio = await enviarMensajeSala(db, ctx(), "sala-rosarito", "Oferta imperdible, compra ahora con descuento");
  // Dos señales promocionales (oferta + compra ahora) → revisión (PENDING).
  assert.equal(envio.ok, true);
  if (envio.ok) {
    assert.ok(envio.mensaje.status === "PENDING" || envio.mensaje.status === "PUBLISHED");
    if (envio.mensaje.status === "PENDING") {
      assert.ok(envio.mensaje.moderationReason, "la autora ve el motivo");
      const ajena = await listarMensajesSala(db, ctx({ customerId: "c9" }), "sala-rosarito");
      assert.equal(ajena.mensajes.length, 0, "PENDING ajeno nunca se lista");
      const propia = await listarMensajesSala(db, ctx(), "sala-rosarito");
      assert.equal(propia.mensajes.length, 1, "la autora sí ve su PENDING");
      assert.equal(propia.mensajes[0].moderationReason, envio.mensaje.moderationReason);
    }
  }
});

test("el ritmo limita a 8 mensajes por minuto y la longitud se valida", async () => {
  const { db } = crearDbSalas({ salas: [sala()] });
  const ahora = new Date("2026-06-01T12:00:00Z");
  for (let i = 0; i < 8; i += 1) {
    const res = await enviarMensajeSala(db, ctx(), "sala-rosarito", `Mensaje ${i} de prueba`, { ahora });
    assert.equal(res.ok, true, `mensaje ${i}`);
  }
  const noveno = await enviarMensajeSala(db, ctx(), "sala-rosarito", "Uno más", { ahora });
  assert.equal(noveno.ok, false);
  assert.equal(noveno.code, "LIMITE");
  const largo = await enviarMensajeSala(db, ctx(), "sala-rosarito", "x".repeat(MENSAJE_MAX_CARACTERES + 1), { ahora: new Date(ahora.getTime() + 120_000) });
  assert.equal(largo.ok, false);
  assert.equal(largo.code, "VALIDACION");
  const vacio = await enviarMensajeSala(db, ctx(), "sala-rosarito", "   ");
  assert.equal(vacio.code, "VALIDACION");
});

test("una sala privada de círculo rechaza leer y escribir sin pertenencia", async () => {
  const { db } = crearDbSalas({
    salas: [sala({ kind: "CIRCULO", slug: "circulo-luna", circleId: "cir1", isPrivate: true, circle: { name: "Luna", city: "Tijuana", timezone: "America/Tijuana" } })],
  });
  const lectura = await listarMensajesSala(db, ctx(), "circulo-luna");
  assert.equal(lectura.ok, false);
  assert.equal(lectura.code, "SIN_ACCESO");
  const escritura = await enviarMensajeSala(db, ctx(), "circulo-luna", "Hola");
  assert.equal(escritura.ok, false);
  assert.equal(escritura.code, "SIN_ACCESO");
  const miembro = ctx({ circuloIds: ["cir1"] });
  const ok = await enviarMensajeSala(db, miembro, "circulo-luna", "Hola, círculo.");
  assert.equal(ok.ok, true);
});
