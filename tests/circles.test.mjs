/**
 * Fase lógica PR B · círculos reales.
 *
 * Lo que se protege aquí:
 * 1. El estado efectivo y el cupo: «Completo» sale del conteo real; unirse
 *    a un círculo lleno responde 409 sin sobrecupo; duplicado 409.
 * 2. Privacidad por construcción: privado ajeno = 404 (también al unirse y
 *    al responder), `meetingUrl` y respuestas de consigna solo hacia
 *    adentro; el catálogo público no los ve.
 * 3. Zona horaria del círculo: la consigna del día y la etiqueta de sesión
 *    se calculan en la zona guardada, con caída segura si la zona no existe.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// `lib/circles/service.ts` abre Prisma: se sustituye por un doble global
// (mismo patrón que `tests/entitlements.test.mjs`), sin PostgreSQL.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/lib/circles/service.ts")) {
      if (specifier === "../prisma") {
        return { url: "data:text/javascript,export const prisma = globalThis.__circlesPrisma;", shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const AHORA = new Date("2026-12-29T12:00:00Z"); // 04:00 en Tijuana (UTC-8)
let seq = 0;
const id = () => `id-${++seq}`;

/** Base falsa mínima con la forma que usa el servicio. */
function crearDb() {
  const db = {
    clientes: new Map(),
    circulos: [],
    participantes: [],
    sesiones: [],
    prompts: [],
    respuestas: [],
    $transaction: async (fn) => fn(db),
    circle: {
      findMany: async ({ where = {} } = {}) =>
        db.circulos.filter((c) => {
          if (where.isPublic !== undefined && c.isPublic !== where.isPublic) return false;
          if (where.id?.in && !where.id.in.includes(c.id)) return false;
          return true;
        }),
      findUnique: async ({ where }) =>
        db.circulos.find((c) => c.slug === where.slug || c.id === where.id) ?? null,
      create: async ({ data }) => {
        if (db.circulos.some((c) => c.slug === data.slug)) {
          const e = new Error("unique"); e.code = "P2002"; throw e;
        }
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...data };
        db.circulos.push(fila);
        return fila;
      },
      update: async ({ where, data }) => {
        const fila = db.circulos.find((c) => c.id === where.id);
        Object.assign(fila, data);
        return fila;
      },
    },
    circleParticipant: {
      findMany: async ({ where = {} } = {}) =>
        db.participantes.filter((p) => {
          if (where.customerId && p.customerId !== where.customerId) return false;
          if (where.circleId?.in && !where.circleId.in.includes(p.circleId)) return false;
          if (typeof where.circleId === "string" && p.circleId !== where.circleId) return false;
          return true;
        }).map((p) => ({ ...p, customer: db.clientes.get(p.customerId) ?? null })),
      findFirst: async ({ where }) =>
        db.participantes.find((p) => p.circleId === where.circleId && p.customerId === where.customerId) ?? null,
      findUnique: async ({ where }) =>
        db.participantes.find((p) => p.id === where.id) ?? null,
      groupBy: async ({ where }) => {
        const conteo = new Map();
        for (const p of db.participantes) {
          if (where.circleId?.in && !where.circleId.in.includes(p.circleId)) continue;
          conteo.set(p.circleId, (conteo.get(p.circleId) ?? 0) + 1);
        }
        return [...conteo.entries()].map(([circleId, n]) => ({ circleId, _count: { _all: n } }));
      },
      create: async ({ data }) => {
        if (db.participantes.some((p) => p.circleId === data.circleId && p.customerId === data.customerId)) {
          const e = new Error("unique"); e.code = "P2002"; throw e;
        }
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...data };
        db.participantes.push(fila);
        return fila;
      },
      delete: async ({ where }) => {
        const i = db.participantes.findIndex((p) => p.id === where.id);
        const [fila] = db.participantes.splice(i, 1);
        return fila;
      },
    },
    circleSession: {
      findMany: async ({ where = {}, orderBy, take } = {}) => {
        let filas = db.sesiones.filter((s) => {
          if (where.circleId?.in && !where.circleId.in.includes(s.circleId)) return false;
          if (typeof where.circleId === "string" && s.circleId !== where.circleId) return false;
          if (where.startsAt?.gte && s.startsAt < where.startsAt.gte) return false;
          return true;
        });
        if (orderBy?.startsAt === "asc") filas = [...filas].sort((a, b) => a.startsAt - b.startsAt);
        return take ? filas.slice(0, take) : filas;
      },
      findFirst: async ({ where }) =>
        db.sesiones.find((s) => s.id === where.id && s.circleId === where.circleId) ?? null,
      create: async ({ data }) => {
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...data };
        db.sesiones.push(fila);
        return fila;
      },
      update: async ({ where, data }) => {
        const fila = db.sesiones.find((s) => s.id === where.id);
        Object.assign(fila, data);
        return fila;
      },
      delete: async ({ where }) => {
        const i = db.sesiones.findIndex((s) => s.id === where.id);
        const [fila] = db.sesiones.splice(i, 1);
        return fila;
      },
    },
    circlePrompt: {
      findMany: async ({ where = {}, orderBy } = {}) => {
        let filas = db.prompts.filter((p) => !where.circleId || p.circleId === where.circleId);
        if (orderBy?.createdAt === "asc") filas = [...filas].sort((a, b) => a.createdAt - b.createdAt);
        return filas;
      },
      findFirst: async ({ where }) =>
        db.prompts.find((p) => p.id === where.id && p.circleId === where.circleId) ?? null,
      create: async ({ data }) => {
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...data };
        db.prompts.push(fila);
        return fila;
      },
      update: async ({ where, data }) => {
        const fila = db.prompts.find((p) => p.id === where.id);
        Object.assign(fila, data);
        return fila;
      },
    },
    circlePromptResponse: {
      findMany: async ({ where = {}, orderBy } = {}) => {
        let filas = db.respuestas.filter((r) => !where.promptId || r.promptId === where.promptId);
        if (orderBy?.createdAt === "asc") filas = [...filas].sort((a, b) => a.createdAt - b.createdAt);
        return filas.map((r) => ({ ...r, customer: db.clientes.get(r.customerId) ?? null }));
      },
      upsert: async ({ where, create, update }) => {
        const clave = where.promptId_customerId;
        const existente = db.respuestas.find(
          (r) => r.promptId === clave.promptId && r.customerId === clave.customerId,
        );
        if (existente) {
          Object.assign(existente, update);
          return existente;
        }
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...create };
        db.respuestas.push(fila);
        return fila;
      },
    },
  };
  return db;
}

globalThis.__circlesPrisma = crearDb();

const { estadoEfectivo } = await import("../lib/circles/service.ts");
const { listarCirculos, obtenerCirculo, unirse, salir, responderPrompt } =
  await import("../lib/circles/service.ts");
const { dateKeyEnZona, etiquetaSesion, zonaUsable } = await import("../lib/circles/time.ts");

const circuloBase = (extra = {}) => ({
  id: id(),
  slug: "luna-nueva",
  name: "Círculo de Luna Nueva",
  theme: "Intención y siembra",
  description: "Abrimos el ciclo.",
  city: "Tijuana",
  timezone: "America/Tijuana",
  capacity: 2,
  facilitatorName: "Paola",
  mode: "En línea",
  durationMinutes: 75,
  isPublic: true,
  status: "FORMING",
  createdAt: AHORA,
  updatedAt: AHORA,
  ...extra,
});

async function escenario() {
  const db = crearDb();
  db.clientes.set("c-ana", { name: "Ana" });
  db.clientes.set("c-beto", { name: "Beto" });
  db.clientes.set("c-cora", { name: "Cora" });
  const circulo = circuloBase();
  db.circulos.push(circulo);
  db.sesiones.push({
    id: id(), circleId: circulo.id, title: "Sesión de enero", notes: "",
    startsAt: new Date("2027-01-04T03:00:00Z"), endsAt: null,
    modality: "En línea", meetingUrl: "https://meet.example.com/secreto",
    createdById: null, createdAt: AHORA, updatedAt: AHORA,
  });
  db.prompts.push({
    id: "prompt-hoy", circleId: circulo.id, text: "¿Qué quieres cuidar este mes?",
    dateKey: "2026-12-29", createdById: null, createdAt: AHORA, updatedAt: AHORA,
  });
  return { db, circulo };
}

/* ------------------------------- zona horaria ------------------------------- */

test("dateKeyEnZona: el mismo instante cae en distinto día según la zona del círculo", () => {
  const instante = new Date("2026-12-29T06:30:00Z"); // 22:30 del 28 en Tijuana
  assert.equal(dateKeyEnZona(instante, "America/Tijuana"), "2026-12-28");
  assert.equal(dateKeyEnZona(instante, "America/New_York"), "2026-12-29");
  assert.equal(dateKeyEnZona(instante, "UTC"), "2026-12-29");
});

test("zona inválida cae a la de la casa sin romper", () => {
  assert.equal(zonaUsable("Zona/QueNoExiste"), "America/Tijuana");
  assert.equal(zonaUsable("Europe/Madrid"), "Europe/Madrid");
  assert.equal(dateKeyEnZona(new Date("2026-12-29T06:30:00Z"), "Zona/QueNoExiste"), "2026-12-28");
});

test("etiquetaSesion dice Hoy/Mañana en la zona del círculo", () => {
  const sesion = new Date("2026-12-30T03:00:00Z"); // 19:00 del 29 en Tijuana
  assert.match(etiquetaSesion(sesion, "America/Tijuana", AHORA), /^Hoy · 19:00$/);
  const manana = new Date("2026-12-31T03:00:00Z");
  assert.match(etiquetaSesion(manana, "America/Tijuana", AHORA), /^Mañana · 19:00$/);
});

/* -------------------------------- estado/cupos ------------------------------ */

test("estadoEfectivo: cerrado manda, luego completo por cupo, luego lo guardado", () => {
  assert.equal(estadoEfectivo({ status: "FORMING", capacity: 8 }, 0), "FORMANDO");
  assert.equal(estadoEfectivo({ status: "ACTIVE", capacity: 8 }, 3), "ACTIVO");
  assert.equal(estadoEfectivo({ status: "ACTIVE", capacity: 2 }, 2), "COMPLETO");
  assert.equal(estadoEfectivo({ status: "FORMING", capacity: 2 }, 5), "COMPLETO");
  assert.equal(estadoEfectivo({ status: "CLOSED", capacity: 2 }, 0), "CERRADO");
  assert.equal(estadoEfectivo({ status: "CLOSED", capacity: 2 }, 2), "CERRADO");
});

test("unirse suma al cupo real; el tercero en un círculo de 2 recibe 409", async () => {
  const { db } = await escenario();
  const r1 = await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  assert.equal(r1.ok, true);
  assert.equal(r1.data.ocupantes, 1);
  assert.equal(r1.data.esMiembro, true);

  const r2 = await unirse({ slug: "luna-nueva", customerId: "c-beto" }, AHORA, db);
  assert.equal(r2.ok, true);
  assert.equal(r2.data.estado, "COMPLETO");

  const r3 = await unirse({ slug: "luna-nueva", customerId: "c-cora" }, AHORA, db);
  assert.equal(r3.ok, false);
  assert.equal(r3.status, 409);
  assert.equal(r3.code, "CIRCLE_FULL");
  assert.equal(db.participantes.length, 2, "sin sobrecupo");
});

test("unirse dos veces es 409 ALREADY_MEMBER y no duplica la fila", async () => {
  const { db } = await escenario();
  await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  const repetido = await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  assert.equal(repetido.ok, false);
  assert.equal(repetido.code, "ALREADY_MEMBER");
  assert.equal(db.participantes.length, 1);
});

test("salir libera el lugar; salir sin participar es el mismo 404 que no existir", async () => {
  const { db } = await escenario();
  await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  const fuera = await salir({ slug: "luna-nueva", customerId: "c-ana" }, db);
  assert.equal(fuera.ok, true);
  assert.equal(fuera.data.ocupantes, 0);

  const ajeno = await salir({ slug: "luna-nueva", customerId: "c-beto" }, db);
  assert.equal(ajeno.ok, false);
  assert.equal(ajeno.status, 404);
  const inexistente = await salir({ slug: "no-existe", customerId: "c-ana" }, db);
  assert.equal(inexistente.status, 404);
  assert.equal(inexistente.error, ajeno.error, "misma respuesta: no se filtra qué existe");
});

test("unirse a un círculo cerrado responde 409 CIRCLE_CLOSED", async () => {
  const { db, circulo } = await escenario();
  circulo.status = "CLOSED";
  const r = await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  assert.equal(r.ok, false);
  assert.equal(r.code, "CIRCLE_CLOSED");
});

/* --------------------------------- privacidad -------------------------------- */

test("el catálogo oculta los privados a terceros y muestra los propios", async () => {
  const { db, circulo } = await escenario();
  const privado = circuloBase({ slug: "privado", name: "Privado", isPublic: false });
  db.circulos.push(privado);
  db.participantes.push({
    id: id(), circleId: privado.id, customerId: "c-ana", role: "MEMBER",
    createdAt: AHORA, updatedAt: AHORA,
  });

  const anon = await listarCirculos(null, AHORA, db);
  assert.deepEqual(anon.map((c) => c.slug), ["luna-nueva"]);

  const deAna = await listarCirculos("c-ana", AHORA, db);
  assert.deepEqual(deAna.map((c) => c.slug).sort(), ["luna-nueva", "privado"]);

  const deBeto = await listarCirculos("c-beto", AHORA, db);
  assert.deepEqual(deBeto.map((c) => c.slug), ["luna-nueva"]);
});

test("unirse a un círculo privado ajeno es 404, igual que a uno inexistente", async () => {
  const { db } = await escenario();
  const privado = circuloBase({ slug: "privado", name: "Privado", isPublic: false });
  db.circulos.push(privado);
  const r = await unirse({ slug: "privado", customerId: "c-ana" }, AHORA, db);
  assert.equal(r.ok, false);
  assert.equal(r.status, 404);
  const inexistente = await unirse({ slug: "fantasma", customerId: "c-ana" }, AHORA, db);
  assert.equal(inexistente.error, r.error);
});

test("el detalle público no filtra enlace, respuestas ni participantes", async () => {
  const { db } = await escenario();
  await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  await responderPrompt(
    { slug: "luna-nueva", promptId: "prompt-hoy", customerId: "c-ana", text: "Mi intención secreta." },
    db,
  );

  const publico = await obtenerCirculo({ slug: "luna-nueva", viewerId: "c-beto" }, AHORA, db);
  assert.equal(publico.ok, true);
  assert.equal(publico.data.participantes, null);
  assert.equal(publico.data.sesiones[0].meetingUrl, null);
  assert.equal(publico.data.promptDelDia.text, "¿Qué quieres cuidar este mes?");
  assert.equal(publico.data.promptDelDia.totalRespuestas, 1);
  assert.equal(publico.data.promptDelDia.respuestas, null, "sin texto de respuestas hacia fuera");
  assert.equal(publico.data.promptDelDia.miRespuesta, null);
});

test("el detalle de participante sí muestra enlace, respuestas del círculo y su respuesta", async () => {
  const { db } = await escenario();
  await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  await unirse({ slug: "luna-nueva", customerId: "c-beto" }, AHORA, db);
  await responderPrompt(
    { slug: "luna-nueva", promptId: "prompt-hoy", customerId: "c-beto", text: "Cuidar mi descanso." },
    db,
  );

  const detalle = await obtenerCirculo({ slug: "luna-nueva", viewerId: "c-ana" }, AHORA, db);
  assert.equal(detalle.ok, true);
  assert.equal(detalle.data.sesiones[0].meetingUrl, "https://meet.example.com/secreto");
  assert.equal(detalle.data.participantes.length, 2);
  assert.equal(detalle.data.promptDelDia.respuestas.length, 1);
  assert.equal(detalle.data.promptDelDia.respuestas[0].nombre, "Beto");
  assert.equal(detalle.data.promptDelDia.miRespuesta, null);

  const deBeto = await obtenerCirculo({ slug: "luna-nueva", viewerId: "c-beto" }, AHORA, db);
  assert.equal(deBeto.data.promptDelDia.miRespuesta, "Cuidar mi descanso.");
  assert.equal(deBeto.data.promptDelDia.respuestas[0].esMia, true);
});

test("detalle de privado ajeno: 404; con staff sí entra", async () => {
  const { db } = await escenario();
  const privado = circuloBase({ slug: "privado", name: "Privado", isPublic: false });
  db.circulos.push(privado);

  const ajeno = await obtenerCirculo({ slug: "privado", viewerId: "c-ana" }, AHORA, db);
  assert.equal(ajeno.ok, false);
  assert.equal(ajeno.status, 404);

  const staff = await obtenerCirculo({ slug: "privado", viewerId: null, esStaff: true }, AHORA, db);
  assert.equal(staff.ok, true);
});

test("la consigna del día es la de hoy en la zona del círculo", async () => {
  const { db, circulo } = await escenario();
  db.prompts.push({
    id: "prompt-ayer", circleId: circulo.id, text: "Consigna de ayer.",
    dateKey: "2026-12-28", createdById: null, createdAt: AHORA, updatedAt: AHORA,
  });
  const detalle = await obtenerCirculo({ slug: "luna-nueva", viewerId: null }, AHORA, db);
  assert.equal(detalle.data.promptDelDia.id, "prompt-hoy");
});

/* ------------------------------ responder consigna --------------------------- */

test("responder sin participar es 404; participando guarda y actualiza la propia", async () => {
  const { db } = await escenario();
  const ajeno = await responderPrompt(
    { slug: "luna-nueva", promptId: "prompt-hoy", customerId: "c-ana", text: "Hola." },
    db,
  );
  assert.equal(ajeno.ok, false);
  assert.equal(ajeno.status, 404);

  await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  const primera = await responderPrompt(
    { slug: "luna-nueva", promptId: "prompt-hoy", customerId: "c-ana", text: "Primera versión." },
    db,
  );
  assert.equal(primera.ok, true);

  const segunda = await responderPrompt(
    { slug: "luna-nueva", promptId: "prompt-hoy", customerId: "c-ana", text: "Versión editada." },
    db,
  );
  assert.equal(segunda.ok, true);
  assert.equal(segunda.data.text, "Versión editada.");
  assert.equal(db.respuestas.length, 1, "una sola respuesta por persona y consigna");
});

test("responder a una consigna de otro círculo con este slug es 404", async () => {
  const { db } = await escenario();
  await unirse({ slug: "luna-nueva", customerId: "c-ana" }, AHORA, db);
  const otro = circuloBase({ slug: "otro", name: "Otro" });
  db.circulos.push(otro);
  db.prompts.push({
    id: "prompt-ajeno", circleId: otro.id, text: "Ajena.",
    dateKey: "2026-12-29", createdById: null, createdAt: AHORA, updatedAt: AHORA,
  });
  const r = await responderPrompt(
    { slug: "luna-nueva", promptId: "prompt-ajeno", customerId: "c-ana", text: "Hola." },
    db,
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 404);
});
