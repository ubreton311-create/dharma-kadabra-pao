/**
 * PR 4 · Mensajería consciente, seguridad y avisos holísticos.
 *
 * Núcleo puro con doble de base (sin Postgres): conversación solo con Match
 * MUTUAL vigente, filtro previo PII/amenazas, ritmo 8/min + 40/hr, bandeja sin
 * PII (nunca email/teléfono/customerId ajeno), bloqueo + reporte, avisos
 * HolisticNotification con correo outbox `category:"holistica"` y reportes del
 * panel de seguridad. El esquema se lee del archivo para exigir aditividad.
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
    /* PR 5: el puente de match recibe el doble de prueba como «prisma». */
    if (specifier === "../prisma" && context.parentURL?.includes("match-servidor.ts")) {
      return { url: "data:text/javascript,export const prisma = globalThis.__matchDb", shortCircuit: true };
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
  claveMatch,
  esMutuo,
  otraParte,
  abrirConversacion,
  enviarMensaje,
  listarConversaciones,
  listarMensajes,
  marcarLeidos,
  archivarConversacion,
  bloquearConversacion,
  reportarConversacion,
  listarReportesSeguridad,
  resolverReporteSeguridad,
  MOTIVOS_REPORTE,
  LIMITE_MENSAJES_POR_MINUTO,
  MENSAJE_MAX_CARACTERES,
} = await import("../lib/holistica/mensajeria.ts");
const {
  KINDS_HOLISTICAS,
  aVistaNotificacion,
  crearNotificacionHolistica,
  listarNotificacionesHolisticas,
  contarNoLeidasHolisticas,
  marcarNotificacionesHolisticas,
} = await import("../lib/holistica/notifications.ts");

/* ------------------------------- doble de BD ------------------------------- */

/** Where soporte: igualdad, null, {in}, {not}, {gte} y OR (objeto o arreglo). */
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
        if (n === null) {
          if (valor == null) return false;
        } else if (n && typeof n === "object" && Array.isArray(n.in)) {
          if (n.in.includes(valor)) return false;
        } else if (valor === n) {
          return false;
        }
        continue;
      }
      if ("gte" in cond) {
        if (new Date(valor ?? 0) < new Date(cond.gte)) return false;
        continue;
      }
      if (JSON.stringify(valor ?? null) !== JSON.stringify(cond)) return false;
      continue;
    }
    if (valor !== cond) return false;
  }
  return true;
}

function crearDbMensajeria({ intereses = [], conversaciones = [], mensajes = [], reportes = [], notificaciones = [], correos = [], perfiles = [], clientes = [] } = {}) {
  const estado = { intereses, conversaciones, mensajes, reportes, notificaciones, correos, perfiles, clientes };
  let secuencia = 0;
  const nid = (prefijo) => `${prefijo}-${++secuencia}`;

  const db = {
    matchInterest: {
      async findMany({ where = {} } = {}) { return estado.intereses.filter((f) => coincide(f, where)); },
      async updateMany({ where = {}, data }) {
        const filas = estado.intereses.filter((f) => coincide(f, where));
        filas.forEach((f) => Object.assign(f, data));
        return { count: filas.length };
      },
      async findFirst({ where = {} } = {}) { return estado.intereses.find((f) => coincide(f, where)) ?? null; },
      async create({ data }) {
        const fila = { id: `int-${estado.intereses.length + 1}`, status: "PENDING", note: "", ...data };
        estado.intereses.push(fila);
        return fila;
      },
      async update({ where, data }) {
        const fila = estado.intereses.find((f) => f.id === where.id);
        if (!fila) throw new Error("no existe");
        Object.assign(fila, data);
        return fila;
      },
    },
    holisticMatchProfile: {
      async findMany({ where = {} } = {}) { return estado.perfiles.filter((p) => coincide(p, where)); },
      async findUnique({ where }) {
        return estado.perfiles.find((p) => (where.id ? p.id === where.id : p.customerId === where.customerId)) ?? null;
      },
    },
    matchConversation: {
      async findUnique({ where }) {
        if (where.matchKey) return estado.conversaciones.find((c) => c.matchKey === where.matchKey) ?? null;
        return estado.conversaciones.find((c) => c.id === where.id) ?? null;
      },
      async findMany({ where = {} } = {}) { return estado.conversaciones.filter((c) => coincide(c, where)); },
      async create({ data }) {
        const fila = { id: nid("conv"), status: "ACTIVE", lastMessageAt: null, createdAt: new Date("2026-06-01T00:00:00Z"), ...data };
        estado.conversaciones.push(fila);
        return fila;
      },
      async update({ where, data }) {
        const fila = estado.conversaciones.find((c) => c.id === where.id);
        if (!fila) throw new Error("no existe");
        Object.assign(fila, data);
        return fila;
      },
    },
    matchMessage: {
      async create({ data }) {
        const fila = { id: nid("msg"), status: "PUBLISHED", moderationSignals: [], readAt: null, createdAt: new Date(), ...data };
        estado.mensajes.push(fila);
        return fila;
      },
      async findMany({ where = {}, orderBy, take } = {}) {
        let out = estado.mensajes.filter((m) => coincide(m, where));
        if (orderBy?.createdAt === "desc") out = out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return take ? out.slice(0, take) : out;
      },
      async findUnique({ where }) { return estado.mensajes.find((m) => m.id === where.id) ?? null; },
      async updateMany({ where = {}, data }) {
        const filas = estado.mensajes.filter((m) => coincide(m, where));
        filas.forEach((f) => Object.assign(f, data));
        return { count: filas.length };
      },
      async count({ where = {} } = {}) { return estado.mensajes.filter((m) => coincide(m, where)).length; },
    },
    matchReport: {
      async create({ data }) {
        const fila = { id: nid("rep"), createdAt: new Date(), ...data };
        estado.reportes.push(fila);
        return fila;
      },
      async findMany({ where = {} } = {}) { return estado.reportes.filter((r) => coincide(r, where)); },
      async update({ where, data }) {
        const fila = estado.reportes.find((r) => r.id === where.id);
        if (!fila) throw new Error("no existe");
        Object.assign(fila, data);
        return fila;
      },
      async count({ where = {} } = {}) { return estado.reportes.filter((r) => coincide(r, where)).length; },
    },
    holisticNotification: {
      async create({ data }) {
        const fila = { id: nid("not"), readAt: null, emailedAt: null, createdAt: new Date(), ...data };
        estado.notificaciones.push(fila);
        return fila;
      },
      async findMany({ where = {}, orderBy, take } = {}) {
        let out = estado.notificaciones.filter((n) => coincide(n, where));
        if (orderBy?.createdAt === "desc") out = out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return take ? out.slice(0, take) : out;
      },
      async updateMany({ where = {}, data }) {
        const filas = estado.notificaciones.filter((n) => coincide(n, where));
        filas.forEach((f) => Object.assign(f, data));
        return { count: filas.length };
      },
      async count({ where = {} } = {}) { return estado.notificaciones.filter((n) => coincide(n, where)).length; },
    },
    customer: {
      async findUnique({ where }) { return estado.clientes.find((c) => c.id === where.id) ?? null; },
    },
    /* PR 5: registrarInteres corre dentro de una transacción sobre el mismo doble. */
    async $transaction(operacion) {
      return operacion(db);
    },
    emailOutbox: {
      async create({ data }) {
        const fila = { id: nid("mail"), createdAt: new Date(), ...data };
        estado.correos.push(fila);
        return fila;
      },
    },
  };
  return { db, estado };
}

function interesMutuo(fromCustomerId, toCustomerId, intention = "amor") {
  return { fromCustomerId, toCustomerId, intention, status: "MUTUAL" };
}

function perfil(cambios = {}) {
  return { id: "pf1", customerId: "c1", displayName: "Luz", city: "Tijuana", showCity: true, ...cambios };
}

/* ------------------------- esquema aditivo PR 4 ---------------------------- */

test("el bloque PR 4 es aditivo y usa NEW_MESSAGE (nunca MATCH_MESSAGE)", () => {
  const schema = leer("prisma/schema.prisma");
  for (const modelo of ["MatchConversation", "MatchMessage", "MatchReport", "HolisticNotification"]) {
    assert.equal((schema.match(new RegExp(`^model ${modelo} `, "gm")) ?? []).length, 1, modelo);
  }
  assert.match(schema, /enum MatchConversationStatus/);
  assert.match(schema, /ACTIVE\n\s+ARCHIVED\n\s+BLOCKED/);
  assert.match(schema, /enum HolisticNotificationKind/);
  assert.match(schema, /MATCH_MUTUAL\n\s+NEW_MESSAGE\n/);
  assert.ok(!schema.includes("MATCH_MESSAGE"), "queda el kind renombrado a NEW_MESSAGE");
  assert.match(schema, /matchKey\s+String\s+@unique/);
  assert.match(schema, /@@unique\(\[participantAId, participantBId, intention\]\)/);
  assert.match(schema, /status\s+String\s+@default\("PENDING"\)/);
  /* Agenda aditiva de casas y solicitudes (PR 4). */
  assert.match(schema, /bookingUrl\s+String\?/);
  assert.match(schema, /schedule\s+Json\s+@default\("\[\]"\)/);
  /* Inversas en Customer sin duplicar. */
  assert.match(schema, /matchConversationsA\s+MatchConversation\[\]\s+@relation\("MatchConversationA"\)/);
  assert.match(schema, /holisticNotificationsReceived\s+HolisticNotification\[\]\s+@relation\("HolisticNotificationRecipient"\)/);
  /* Avisos aparte del digest de la comunidad: el bloque de CommunityNotification
     no mezcla claves de mensajería. */
  assert.equal((schema.match(/^model CommunityNotification /gm) ?? []).length, 1);
  const bloqueCommunity = schema.slice(schema.indexOf("model CommunityNotification")).split(/^model /m)[0];
  assert.ok(!bloqueCommunity.includes("matchKey"));
});

test("el dispatcher registra los cinco endpoints nuevos de PR 4", () => {
  const ruta = leer("app/api/[...path]/route.ts");
  for (const clave of [
    "holistica/match/conversaciones",
    "holistica/match/conversaciones/[id]/mensajes",
    "holistica/match/conversaciones/[id]/acciones",
    "holistica/notificaciones",
    "holistica/admin/seguridad",
  ]) {
    assert.ok(ruta.includes(`"${clave}"`), `falta ${clave}`);
  }
});

test("los avisos holísticos viven fuera del digest y el correo usa category holistica", () => {
  const notif = leer("lib/holistica/notifications.ts");
  assert.match(notif, /category:\s*"holistica"/);
  assert.match(notif, /template:\s*"HOLISTICA_NOTICE"/);
  assert.match(notif, /idempotencyKey/);
  const kinds = new Set(KINDS_HOLISTICAS);
  assert.deepEqual([...kinds], [
    "MATCH_MUTUAL", "NEW_MESSAGE", "RESERVATION_CONFIRMED",
    "RESERVATION_CANCELLED", "HOUSE_APPLICATION_APPROVED", "HOUSE_APPLICATION_REJECTED",
    // PR 6 · follow-up de Cozy (bloque aditivo).
    "COZY_FOLLOWUP",
  ]);
  const email = leer("lib/community/email.ts");
  assert.match(email, /HOLISTICA_NOTICE/);
});

/* ----------------------- conversación solo con MUTUAL ---------------------- */

test("sin MUTUAL en ambas direcciones no se abre conversación", async () => {
  const { db } = crearDbMensajeria({ intereses: [interesMutuo("c1", "c2")] });
  const res = await abrirConversacion(db, "c1", "c2", "amor");
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, "SIN_MUTUAL");
});

test("con MUTUAL recíproco la conversación se abre una sola vez (matchKey)", async () => {
  const { db, estado } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const primera = await abrirConversacion(db, "c1", "c2", "amor");
  assert.equal(primera.ok, true);
  const segunda = await abrirConversacion(db, "c2", "c1", "amor");
  assert.equal(segunda.ok, true);
  if (primera.ok && segunda.ok) {
    assert.equal(estado.conversaciones.length, 1);
    assert.equal(segunda.conversacion.id, primera.conversacion.id);
    assert.equal(segunda.creada, false);
    assert.equal(primera.conversacion.matchKey, claveMatch("c1", "c2", "amor"));
  }
  assert.ok(esMutuo([interesMutuo("c1", "c2"), interesMutuo("c2", "c1")], "c1", "c2", "amor"));
});

test("una tercera persona no participa ni puede escribir", async () => {
  const { db } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  assert.ok(abierta.ok);
  const conv = abierta.ok ? abierta.conversacion : null;
  const intrusa = await enviarMensaje(db, "c9", conv?.id ?? "", "Hola");
  assert.equal(intrusa.ok, false);
  if (!intrusa.ok) assert.equal(intrusa.code, "NO_PARTICIPANTE");
  const lectura = await listarMensajes(db, "c9", conv?.id ?? "");
  assert.equal(lectura.ok, false);
  if (!lectura.ok) assert.equal(lectura.code, "NO_PARTICIPANTE");
});

/* ------------------------------ enviar mensajes ---------------------------- */

test("el mensaje valida longitud, se publica y avisa a la otra persona", async () => {
  const { db, estado } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
    clientes: [{ id: "c2", email: "luz@ejemplo.com" }],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  const vacio = await enviarMensaje(db, "c1", conv?.id ?? "", "   ");
  assert.equal(vacio.ok, false);
  const largo = await enviarMensaje(db, "c1", conv?.id ?? "", "a".repeat(MENSAJE_MAX_CARACTERES + 1));
  assert.equal(largo.ok, false);
  const bien = await enviarMensaje(db, "c1", conv?.id ?? "", "Me alegra nuestro match.");
  assert.equal(bien.ok, true);
  if (bien.ok) {
    assert.equal(bien.mensaje.status, "PUBLISHED");
    assert.equal(bien.mensaje.senderIsMe, true);
  }
  assert.equal(estado.notificaciones.length, 1);
  assert.equal(estado.notificaciones[0].customerId, "c2");
  assert.equal(estado.notificaciones[0].kind, "NEW_MESSAGE");
  assert.equal(estado.correos.length, 1);
  assert.equal(estado.correos[0].to, "luz@ejemplo.com");
  assert.equal(estado.correos[0].category, "holistica");
  assert.equal(estado.correos[0].template, "HOLISTICA_NOTICE");
});

test("el filtro previo esconde PII y amenazas y nunca avisa a la otra persona", async () => {
  const { db, estado } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
    clientes: [{ id: "c2", email: "luz@ejemplo.com" }],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  const conPII = await enviarMensaje(db, "c1", conv?.id ?? "", "Mi correo es privada@ejemplo.com");
  assert.equal(conPII.ok, true);
  if (conPII.ok) {
    assert.equal(conPII.mensaje.status, "HIDDEN");
    assert.ok(conPII.mensaje.moderationSignals.includes("PII"));
  }
  const amenaza = await enviarMensaje(db, "c1", conv?.id ?? "", "te vas a arrepentir");
  if (amenaza.ok) assert.equal(amenaza.mensaje.status, "HIDDEN");
  /* Sin aviso NEW_MESSAGE por mensajes ocultos. */
  assert.equal(estado.notificaciones.length, 0);
  assert.equal(estado.correos.length, 0);
});

test("el ritmo limita a 8 mensajes por minuto", async () => {
  const { db } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  const ahora = new Date("2026-06-01T12:00:00Z");
  for (let i = 0; i < LIMITE_MENSAJES_POR_MINUTO; i += 1) {
    const res = await enviarMensaje(db, "c1", conv?.id ?? "", `mensaje ${i}`, { ahora });
    assert.equal(res.ok, true, `mensaje ${i} debió pasar`);
  }
  const bloqueado = await enviarMensaje(db, "c1", conv?.id ?? "", "uno más", { ahora });
  assert.equal(bloqueado.ok, false);
  if (!bloqueado.ok) assert.equal(bloqueado.code, "LIMITE");
});

/* --------------------------- bandeja y lectura ----------------------------- */

test("la bandeja muestra solo datos públicos: sin email, teléfono ni customerId ajeno", async () => {
  const { db } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
    perfiles: [perfil(), perfil({ id: "pf2", customerId: "c2", displayName: "Mar", city: "Ensenada" })],
    conversaciones: [],
    clientes: [{ id: "c2", email: "mar@ejemplo.com" }],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  await enviarMensaje(db, "c2", conv?.id ?? "", "¡Hola Luz!");
  const bandeja = await listarConversaciones(db, "c1");
  assert.equal(bandeja.length, 1);
  assert.equal(bandeja[0].otraPersona?.displayName, "Mar");
  assert.equal(bandeja[0].otraPersona?.city, "Ensenada");
  assert.equal(bandeja[0].noLeidos, 1);
  const serializado = JSON.stringify(bandeja);
  assert.ok(!serializado.includes("mar@ejemplo.com"));
  assert.ok(!serializado.includes("c2"), "no se filtra el id de la otra clienta");
  /* Sin teléfono: se retiran las fechas ISO legítimas y se aplica el patrón
     de 10 dígitos de la política de PII (lib/community/moderation-policy). */
  const sinFechas = serializado.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, "");
  assert.ok(!/(?:\+?52[\s.-]?)?(?:\d[\s.-]?){10}\b/.test(sinFechas), "sin teléfono");
});

test("marcar leídos solo toca los mensajes recibidos", async () => {
  const { db } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  await enviarMensaje(db, "c1", conv?.id ?? "", "yo escribo");
  await enviarMensaje(db, "c2", conv?.id ?? "", "yo respondo");
  await enviarMensaje(db, "c2", conv?.id ?? "", "y otro más");
  const leidos = await marcarLeidos(db, "c1", conv?.id ?? "");
  assert.equal(leidos.ok, true);
  if (leidos.ok) assert.equal(leidos.marcados, 2);
  const historial = await listarMensajes(db, "c1", conv?.id ?? "");
  if (historial.ok) {
    const mios = historial.mensajes.filter((m) => m.senderIsMe);
    assert.ok(mios.every((m) => m.readAt === null));
  }
});

/* ---------------------- archivar, bloquear y reportar ---------------------- */

test("archivar y restaurar cambia el estado sin borrar mensajes", async () => {
  const { db } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  const archivada = await archivarConversacion(db, "c1", conv?.id ?? "", true);
  assert.ok(archivada.ok);
  if (archivada.ok) assert.equal(archivada.status, "ARCHIVED");
  const bloqueadaAlEscribir = await enviarMensaje(db, "c1", conv?.id ?? "", "no se puede");
  if (!bloqueadaAlEscribir.ok) assert.equal(bloqueadaAlEscribir.code, "ARCHIVADA");
  const restaurada = await archivarConversacion(db, "c1", conv?.id ?? "", false);
  if (restaurada.ok) assert.equal(restaurada.status, "ACTIVE");
});

test("bloquear cierra la conversación y los intereses en ambas direcciones", async () => {
  const { db, estado } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  const res = await bloquearConversacion(db, "c2", conv?.id ?? "");
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.status, "BLOCKED");
  assert.equal(estado.intereses.every((i) => i.status === "BLOCKED"), true);
  const reabrir = await abrirConversacion(db, "c1", "c2", "amor");
  assert.equal(reabrir.ok, false);
  /* Con los intereses bloqueados ya no hay MUTUAL: no se puede reabrir. */
  if (!reabrir.ok) assert.equal(reabrir.code, "SIN_MUTUAL");
});

test("una conversación marcada BLOCKED rechaza aunque el MUTUAL siga vivo", async () => {
  const { db } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
    conversaciones: [{
      id: "conv-block", matchKey: claveMatch("c1", "c2", "amor"),
      participantAId: "c1", participantBId: "c2", intention: "amor",
      status: "BLOCKED", lastMessageAt: null, createdAt: new Date("2026-06-01"),
    }],
  });
  const res = await abrirConversacion(db, "c1", "c2", "amor");
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, "BLOQUEADA");
});

test("reportar acepta «auto», deriva a la contraparte y crea PENDING", async () => {
  const { db, estado } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  const conv = abierta.ok ? abierta.conversacion : null;
  assert.ok(conv);
  const invalido = await reportarConversacion(db, "c1", {
    reportedCustomerId: "auto", conversationId: conv?.id ?? "", reason: "INVENTADO",
  });
  assert.equal(invalido.ok, false);
  const res = await reportarConversacion(db, "c1", {
    reportedCustomerId: "auto", conversationId: conv?.id ?? "", reason: "ACOSO", details: "Presión constante",
  });
  assert.equal(res.ok, true);
  assert.equal(estado.reportes.length, 1);
  const reporte = estado.reportes[0];
  assert.equal(reporte.reporterId, "c1");
  assert.equal(reporte.reportedCustomerId, "c2");
  assert.equal(reporte.status, "PENDING");
  assert.ok(MOTIVOS_REPORTE.includes("DATOS_PERSONALES"));
});

test("la cola de seguridad lista reportes sin texto privado y se resuelven", async () => {
  const { db, estado } = crearDbMensajeria({
    intereses: [interesMutuo("c1", "c2"), interesMutuo("c2", "c1")],
  });
  const abierta = await abrirConversacion(db, "c1", "c2", "amor");
  await reportarConversacion(db, "c1", {
    reportedCustomerId: "auto", conversationId: abierta.ok ? abierta.conversacion.id : "", reason: "SPAM",
  });
  const cola = await listarReportesSeguridad(db);
  assert.equal(cola.length, 1);
  assert.equal(cola[0].reason, "SPAM");
  assert.equal(cola[0].status, "PENDING");
  const resuelto = await resolverReporteSeguridad(db, estado.reportes[0].id, "RESOLVED");
  assert.equal(resuelto, true);
  assert.equal(estado.reportes[0].status, "RESOLVED");
});

/* ------------------------------ notificaciones ------------------------------ */

test("crearNotificacionHolistica guarda el aviso y encola el correo sin enviarlo", async () => {
  const { db, estado } = crearDbMensajeria({ clientes: [{ id: "c1", email: "luz@ejemplo.com" }] });
  const ok = await crearNotificacionHolistica(db, {
    customerId: "c1",
    kind: "MATCH_MUTUAL",
    title: "Hay match consciente",
    body: "Ambas declararon amor.",
    targetUrl: "/red-holistica",
    idempotencyKey: "holistica:mutual:c1:c2",
  });
  assert.equal(ok, true);
  assert.equal(estado.notificaciones.length, 1);
  assert.equal(estado.notificaciones[0].kind, "MATCH_MUTUAL");
  assert.equal(estado.notificaciones[0].readAt, null);
  assert.equal(estado.correos.length, 1);
  assert.equal(estado.correos[0].category, "holistica");
  assert.equal(estado.correos[0].payload.title, "Hay match consciente");
  /* El correo queda en la cola: no hay markedAsSent ni deliveredAt. */
  assert.ok(!("deliveredAt" in estado.correos[0]));
});

test("sin RESEND ni outbox el aviso interno se crea igual y sin correo falso", async () => {
  const { db, estado } = crearDbMensajeria({});
  const dbSinCorreo = { ...db, emailOutbox: undefined, customer: undefined };
  const ok = await crearNotificacionHolistica(dbSinCorreo, {
    customerId: "c1", kind: "RESERVATION_CONFIRMED", title: "Reserva confirmada",
  });
  assert.equal(ok, true);
  assert.equal(estado.notificaciones.length, 1);
  assert.equal(estado.correos.length, 0);
});

test("listar y contar avisos: solo propios, con marca de lectura propia", async () => {
  const { db, estado } = crearDbMensajeria({});
  estado.notificaciones.push(
    { id: "n1", customerId: "c1", kind: "NEW_MESSAGE", title: "A", body: "", targetUrl: null, readAt: null, emailedAt: null, createdAt: new Date("2026-06-02T00:00:00Z") },
    { id: "n2", customerId: "c1", kind: "MATCH_MUTUAL", title: "B", body: "", targetUrl: null, readAt: new Date("2026-06-03T00:00:00Z"), emailedAt: null, createdAt: new Date("2026-06-01T00:00:00Z") },
    { id: "n3", customerId: "c9", kind: "MATCH_MUTUAL", title: "C", body: "", targetUrl: null, readAt: null, emailedAt: null, createdAt: new Date("2026-06-02T00:00:00Z") },
  );
  const lista = await listarNotificacionesHolisticas(db, "c1");
  assert.equal(lista.length, 2);
  assert.equal(lista[0].id, "n1");
  assert.equal(lista[0].label, "Nuevo mensaje");
  const vista = aVistaNotificacion(estado.notificaciones[1]);
  assert.equal(vista.label, "Match consciente");
  const noLeidas = await contarNoLeidasHolisticas(db, "c1");
  assert.equal(noLeidas, 1);
  const marcadas = await marcarNotificacionesHolisticas(db, "c1");
  assert.equal(marcadas, 1);
  assert.equal(await contarNoLeidasHolisticas(db, "c1"), 0);
  const ajenas = await marcarNotificacionesHolisticas(db, "c9", "n1");
  assert.equal(ajenas, 0, "no se marca un aviso propio de otra persona");
});

/* ------------------- PR 5 · flujo E2E y cableado de UI --------------------- */

const { registrarMiInteres } = await import("../lib/holistica/match-servidor.ts");

test("flujo completo: interés PENDING → MUTUAL → conversación → mensaje → avisos", async () => {
  const { db, estado } = crearDbMensajeria({
    perfiles: [
      /* El opt-in `isDiscoverable` es requisito del guard de interés (PR 3). */
      perfil({ id: "pf1", customerId: "c1", displayName: "Luz", city: "Tijuana", isDiscoverable: true }),
      perfil({ id: "pf2", customerId: "c2", displayName: "Mar", city: "Ensenada", isDiscoverable: true }),
    ],
    clientes: [
      { id: "c1", email: "luz@ejemplo.com" },
      { id: "c2", email: "mar@ejemplo.com" },
    ],
  });
  const previa = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgres://prueba-local";
  globalThis.__matchDb = db;
  try {
    /* 1. La primera declaración queda PENDING y no abre nada. */
    const primera = await registrarMiInteres("c1", { toProfileId: "pf2", intention: "amor", accion: "interes" });
    assert.equal(primera.ok, true);
    assert.equal(primera.estado, "PENDING");
    assert.equal(estado.notificaciones.length, 0);
    assert.equal(estado.conversaciones.length, 0);

    /* 2. La recíproca vuelve MUTUAL ambas filas y avisa a las dos personas. */
    const segunda = await registrarMiInteres("c2", { toProfileId: "pf1", intention: "amor", accion: "interes" });
    assert.equal(segunda.ok, true);
    assert.equal(segunda.estado, "MUTUAL");
    assert.ok(estado.intereses.every((i) => i.status === "MUTUAL"));
    assert.equal(estado.notificaciones.length, 2);
    assert.ok(estado.notificaciones.every((n) => n.kind === "MATCH_MUTUAL"));
    assert.deepEqual(
      estado.notificaciones.map((n) => n.customerId).sort(),
      ["c1", "c2"],
    );
    assert.ok(estado.notificaciones.every((n) => n.targetUrl === "/mi-cuenta/conversaciones"));
    assert.notEqual(estado.notificaciones[0].id, estado.notificaciones[1].id);

    /* 3. La conversación se abre solo ahora, y el mensaje avisa a la otra. */
    const abierta = await abrirConversacion(db, "c1", "c2", "amor");
    assert.equal(abierta.ok, true);
    const conv = abierta.ok ? abierta.conversacion : null;
    const mensaje = await enviarMensaje(db, "c1", conv?.id ?? "", "Nos encontró la intención.");
    assert.equal(mensaje.ok, true);
    if (mensaje.ok) assert.equal(mensaje.mensaje.status, "PUBLISHED");
    assert.equal(estado.notificaciones.length, 3);
    assert.equal(estado.notificaciones[2].kind, "NEW_MESSAGE");
    assert.equal(estado.notificaciones[2].customerId, "c2");

    /* 4. PII se retiene (HIDDEN) y no genera aviso ni correo extra. */
    const pii = await enviarMensaje(db, "c1", conv?.id ?? "", "mi correo es privada@ejemplo.com");
    if (pii.ok) assert.equal(pii.mensaje.status, "HIDDEN");
    assert.equal(estado.notificaciones.length, 3);

    /* 5. Reporte → cola de seguridad PENDING → resuelto; bloqueo cierra todo. */
    const reporte = await reportarConversacion(db, "c2", {
      reportedCustomerId: "auto", conversationId: conv?.id ?? "", reason: "ACOSO",
    });
    assert.equal(reporte.ok, true);
    const cola = await listarReportesSeguridad(db);
    assert.equal(cola[0].status, "PENDING");
    assert.equal(await resolverReporteSeguridad(db, cola[0].id, "RESOLVED"), true);

    const bloqueo = await bloquearConversacion(db, "c1", conv?.id ?? "");
    assert.ok(bloqueo.ok);
    assert.ok(estado.intereses.every((i) => i.status === "BLOCKED"));
    const reabrir = await abrirConversacion(db, "c1", "c2", "amor");
    if (!reabrir.ok) assert.equal(reabrir.code, "SIN_MUTUAL");

    /* 6. Sin fuga de PII en ningún DTO producido por el flujo. */
    const serializado = JSON.stringify({
      conversaciones: estado.conversaciones, mensajes: estado.mensajes,
      notificaciones: estado.notificaciones, reportes: estado.reportes,
    });
    assert.ok(!serializado.includes("mar@ejemplo.com"));
    assert.ok(!serializado.includes("luz@ejemplo.com"));
  } finally {
    if (previa === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previa;
    delete globalThis.__matchDb;
  }
});

test("el cableado de UI PR 5 existe: onboarding, estado vacío, campana y seguridad", () => {
  /* Hub: tarjeta de onboarding solo sin perfil, con CTA al formulario opt-in. */
  const hub = leer("app/mi-cuenta/page.tsx");
  assert.match(hub, /Completa tu perfil holístico/);
  assert.match(hub, /Completar perfil →/);
  assert.match(hub, /mazo\?\.perfilPropio \?/);
  assert.match(hub, /leerNoLeidasMiembro/);

  /* Bandeja: estado vacío honesto con destino #match. */
  const bandeja = leer("components/dk/member/conversaciones.tsx");
  assert.match(bandeja, /Cuando tengas un match recíproco podrán conversar aquí\./);
  assert.match(bandeja, /Ir al Match holístico/);
  assert.ok(bandeja.includes('"/red-holistica#match"'));

  /* El ancla #match existe en la sección de Match del hub público. */
  const demo = leer("components/red-holistica/match-demo.tsx");
  assert.ok(demo.includes('id="match"'));

  /* Conversaciones: la página pasa el contador combinado al MemberShell. */
  const pagina = leer("app/mi-cuenta/conversaciones/page.tsx");
  assert.match(pagina, /unread=\{unread\}/);
  assert.match(pagina, /leerNoLeidasMiembro\(session\.id\)/);

  /* Contador combinado: comunidad + red, sin cifras inventadas. */
  const unread = leer("lib/member/unread.ts");
  assert.match(unread, /listNotifications/);
  assert.match(unread, /contarNoLeidasHolisticas/);
  assert.match(unread, /FEATURE_DK_COMMUNITY/);

  /* Dashboard ?tab=seguridad: lista reportes PENDING y permite resolver. */
  const vista = leer("app/dashboard/red-holistica/view.tsx");
  assert.match(vista, /searchParams/);
  assert.match(vista, /tabInicial/);
  assert.match(vista, /"seguridad"/);
  const panel = leer("components/dashboard/red-holistica-panel.tsx");
  assert.match(panel, /Marcar resuelto/);
  assert.match(panel, /Descartar/);
  assert.match(panel, /\/api\/holistica\/admin\/seguridad/);
  assert.match(panel, /Avisos holísticos/);
  const handler = leer("app/api/holistica/admin/seguridad/handler.ts");
  assert.match(handler, /notificacionesSinLeer/);
  assert.match(handler, /notificacionesTotal/);
});
