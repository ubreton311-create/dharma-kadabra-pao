/**
 * Fase lógica PR C · Academia real.
 *
 * Lo que se protege aquí:
 * 1. Solo `PUBLISHED` llega a la alumna; borrador/archivado responde 404.
 * 2. El contenido premium no sale sin inscripción + acceso; la muestra
 *    gratuita sí, incluso anónima.
 * 3. El avance se calcula en el servidor: completar una lección mueve el
 *    porcentaje del curso; sin acceso ni curso gratuito no hay avance (403).
 * 4. El CRUD del dashboard conserva slugs únicos y deriva el curso de la
 *    lección desde su módulo.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/lib/academia/service.ts")) {
      if (specifier === "../prisma") {
        return { url: "data:text/javascript,export const prisma = globalThis.__academiaPrisma;", shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const AHORA = new Date("2026-12-29T12:00:00Z");
let seq = 0;
const id = () => `id-${++seq}`;
const unico = (msg) => { const e = new Error(msg); e.code = "P2002"; return e; };

function coincide(fila, where = {}) {
  for (const [clave, valor] of Object.entries(where)) {
    if (valor && typeof valor === "object" && "in" in valor) {
      if (!valor.in.includes(fila[clave])) return false;
    } else if (fila[clave] !== valor) return false;
  }
  return true;
}

function crearDb() {
  const db = {
    cursos: [], modulos: [], lecciones: [], inscripciones: [], avances: [],
    course: {
      findMany: async ({ where = {} } = {}) => db.cursos.filter((c) => coincide(c, where)),
      findUnique: async ({ where }) => db.cursos.find((c) => c.slug === where.slug || c.id === where.id) ?? null,
      create: async ({ data }) => {
        if (db.cursos.some((c) => c.slug === data.slug)) throw unico("slug");
        const fila = { id: id(), accent: "", description: "", level: "Inicial", category: "", isFree: false, status: "DRAFT", createdAt: AHORA, updatedAt: AHORA, ...data };
        db.cursos.push(fila);
        return fila;
      },
      update: async ({ where, data }) => {
        if (data.slug && db.cursos.some((c) => c.slug === data.slug && c.id !== where.id)) throw unico("slug");
        const fila = db.cursos.find((c) => c.id === where.id);
        Object.assign(fila, data);
        return fila;
      },
    },
    courseModule: {
      findMany: async ({ where = {}, orderBy } = {}) => {
        let filas = db.modulos.filter((m) => coincide(m, where));
        if (orderBy?.position === "asc") filas = [...filas].sort((a, b) => a.position - b.position);
        return filas;
      },
      findUnique: async ({ where }) => db.modulos.find((m) => m.id === where.id) ?? null,
      create: async ({ data }) => {
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...data };
        db.modulos.push(fila);
        return fila;
      },
      update: async ({ where, data }) => {
        const fila = db.modulos.find((m) => m.id === where.id);
        Object.assign(fila, data);
        return fila;
      },
      delete: async ({ where }) => {
        const i = db.modulos.findIndex((m) => m.id === where.id);
        const [fila] = db.modulos.splice(i, 1);
        return fila;
      },
    },
    lesson: {
      findMany: async ({ where = {}, orderBy } = {}) => {
        let filas = db.lecciones.filter((l) => coincide(l, where));
        if (orderBy?.position === "asc") filas = [...filas].sort((a, b) => a.position - b.position);
        return filas;
      },
      findFirst: async ({ where }) => db.lecciones.find((l) => coincide(l, where)) ?? null,
      findUnique: async ({ where }) => db.lecciones.find((l) => l.id === where.id || l.slug === where.slug) ?? null,
      create: async ({ data }) => {
        if (db.lecciones.some((l) => l.slug === data.slug)) throw unico("slug");
        const fila = { id: id(), summary: "", content: "", kind: "lectura", minutes: 5, position: 0, isFreePreview: false, createdAt: AHORA, updatedAt: AHORA, ...data };
        db.lecciones.push(fila);
        return fila;
      },
      update: async ({ where, data }) => {
        if (data.slug && db.lecciones.some((l) => l.slug === data.slug && l.id !== where.id)) throw unico("slug");
        const fila = db.lecciones.find((l) => l.id === where.id);
        Object.assign(fila, data);
        return fila;
      },
      delete: async ({ where }) => {
        const i = db.lecciones.findIndex((l) => l.id === where.id);
        const [fila] = db.lecciones.splice(i, 1);
        return fila;
      },
    },
    enrollment: {
      findMany: async ({ where = {} } = {}) => db.inscripciones.filter((e) => coincide(e, where)),
      findFirst: async ({ where }) => db.inscripciones.find((e) => coincide(e, where)) ?? null,
      create: async ({ data }) => {
        if (db.inscripciones.some((e) => e.courseId === data.courseId && e.customerId === data.customerId)) throw unico("inscripcion");
        const fila = { id: id(), enrolledAt: AHORA, createdAt: AHORA, updatedAt: AHORA, ...data };
        db.inscripciones.push(fila);
        return fila;
      },
    },
    lessonProgress: {
      findMany: async ({ where = {} } = {}) => db.avances.filter((p) => coincide(p, where)),
      findFirst: async ({ where }) => db.avances.find((p) => coincide(p, where)) ?? null,
      upsert: async ({ where, create, update }) => {
        const clave = where.enrollmentId_lessonId;
        const existente = db.avances.find((p) => p.enrollmentId === clave.enrollmentId && p.lessonId === clave.lessonId);
        if (existente) {
          Object.assign(existente, update);
          return existente;
        }
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...create };
        db.avances.push(fila);
        return fila;
      },
    },
  };
  return db;
}

globalThis.__academiaPrisma = crearDb();

const {
  calcularProgreso, listarCursos, obtenerCurso, inscribirse, registrarProgreso,
  crearCurso, crearLeccion, editarLeccion, crearModulo,
} = await import("../lib/academia/service.ts");

async function escenario() {
  const db = crearDb();
  const gratis = await db.course.create({
    data: { slug: "fundamentos", title: "Fundamentos del", accent: "símbolo", isFree: true, status: "PUBLISHED" },
  });
  const premium = await db.course.create({
    data: { slug: "runas", title: "Runas, letra a", accent: "letra", isFree: false, status: "PUBLISHED" },
  });
  const borrador = await db.course.create({
    data: { slug: "secreto", title: "Borrador", isFree: true, status: "DRAFT" },
  });

  const moduloG = await crearModulo(gratis.id, { title: "El recorrido", position: 0 }, db);
  await crearLeccion({ moduleId: moduloG.data.id, slug: "fundamentos-1", title: "Qué es una lectura simbólica", minutes: 9, kind: "lectura", summary: "La diferencia.", content: "Texto de la lección uno.", position: 1 }, db);
  await crearLeccion({ moduleId: moduloG.data.id, slug: "fundamentos-2", title: "La pregunta antes de la tirada", minutes: 12, kind: "practica", summary: "Abrir.", content: "Texto dos.", position: 2 }, db);

  const moduloP = await crearModulo(premium.id, { title: "El recorrido", position: 0 }, db);
  await crearLeccion({ moduleId: moduloP.data.id, slug: "runas-1", title: "De dónde vienen", minutes: 14, kind: "lectura", summary: "Contexto.", content: "Muestra gratuita.", isFreePreview: true, position: 1 }, db);
  await crearLeccion({ moduleId: moduloP.data.id, slug: "runas-2", title: "El primer aett", minutes: 16, kind: "audio", summary: "Ocho runas.", content: "Contenido premium.", position: 2 }, db);

  return { db, gratis, premium, borrador };
}

test("calcularProgreso acota y redondea como el catálogo editorial", () => {
  assert.deepEqual(calcularProgreso(0, 4), { done: 0, total: 4, percent: 0 });
  assert.deepEqual(calcularProgreso(1, 4), { done: 1, total: 4, percent: 25 });
  assert.deepEqual(calcularProgreso(9, 4), { done: 4, total: 4, percent: 100 });
  assert.deepEqual(calcularProgreso(0, 0), { done: 0, total: 0, percent: 0 });
});

test("el catálogo solo muestra publicados y cuenta minutos reales", async () => {
  const { db } = await escenario();
  const cursos = await listarCursos({ viewerId: null }, db);
  assert.deepEqual(cursos.map((c) => c.slug), ["fundamentos", "runas"]);
  assert.equal(cursos[0].totalLessons, 2);
  assert.equal(cursos[0].totalMinutes, 21);
  assert.equal(cursos[0].inscrito, false);
  assert.equal(cursos[0].miProgreso, null);
});

test("borrador y archivado responden el mismo 404 que inexistente", async () => {
  const { db } = await escenario();
  const borrador = await obtenerCurso({ slug: "secreto", viewerId: null, tieneAcceso: true }, db);
  assert.equal(borrador.ok, false);
  assert.equal(borrador.status, 404);
  const fantasma = await obtenerCurso({ slug: "fantasma", viewerId: null, tieneAcceso: true }, db);
  assert.equal(fantasma.error, borrador.error);
});

test("la muestra gratuita se lee anónima; el premium llega como null sin acceso", async () => {
  const { db } = await escenario();
  const anon = await obtenerCurso({ slug: "runas", viewerId: null, tieneAcceso: false }, db);
  assert.equal(anon.ok, true);
  const [muestra, premium] = anon.data.modules[0].lessons;
  assert.equal(muestra.content, "Muestra gratuita.");
  assert.equal(premium.content, null);

  const conAccesoSinInscribir = await obtenerCurso({ slug: "runas", viewerId: "c-ana", tieneAcceso: true }, db);
  assert.equal(conAccesoSinInscribir.data.modules[0].lessons[1].content, null, "sin inscripción tampoco");

  await inscribirse({ slug: "runas", customerId: "c-ana" }, db);
  const alumna = await obtenerCurso({ slug: "runas", viewerId: "c-ana", tieneAcceso: true }, db);
  assert.equal(alumna.data.modules[0].lessons[1].content, "Contenido premium.");
  assert.equal(alumna.data.inscrito, true);
});

test("curso gratuito: inscrita lee todo sin capacidad", async () => {
  const { db } = await escenario();
  await inscribirse({ slug: "fundamentos", customerId: "c-ana" }, db);
  const detalle = await obtenerCurso({ slug: "fundamentos", viewerId: "c-ana", tieneAcceso: false }, db);
  assert.equal(detalle.data.modules[0].lessons[1].content, "Texto dos.");
});

test("inscribirse es idempotente y no duplica la fila", async () => {
  const { db } = await escenario();
  const primera = await inscribirse({ slug: "fundamentos", customerId: "c-ana" }, db);
  assert.equal(primera.data.yaEstaba, false);
  const segunda = await inscribirse({ slug: "fundamentos", customerId: "c-ana" }, db);
  assert.equal(segunda.data.yaEstaba, true);
  assert.equal(db.inscripciones.length, 1);
});

test("el avance se calcula en el servidor y acepta slug o id de lección", async () => {
  const { db } = await escenario();
  await inscribirse({ slug: "fundamentos", customerId: "c-ana" }, db);

  const parcial = await registrarProgreso(
    { slug: "fundamentos", customerId: "c-ana", lessonRef: "fundamentos-1", tieneAcceso: false, percent: 40 },
    AHORA, db,
  );
  assert.equal(parcial.ok, true);
  assert.equal(parcial.data.completada, false);
  assert.equal(parcial.data.curso.percent, 0, "40% de una lección no completa el curso");

  const completa = await registrarProgreso(
    { slug: "fundamentos", customerId: "c-ana", lessonRef: "fundamentos-1", tieneAcceso: false, completed: true },
    AHORA, db,
  );
  assert.equal(completa.data.completada, true);
  assert.equal(completa.data.curso.percent, 50);
  assert.equal(completa.data.siguienteLeccionSlug, "fundamentos-2");

  const desmarca = await registrarProgreso(
    { slug: "fundamentos", customerId: "c-ana", lessonRef: "fundamentos-1", tieneAcceso: false, completed: false },
    AHORA, db,
  );
  assert.equal(desmarca.data.curso.percent, 0);
});

test("avance en premium sin acceso ni inscripción: 403 MEMBERSHIP_REQUIRED", async () => {
  const { db } = await escenario();
  const r = await registrarProgreso(
    { slug: "runas", customerId: "c-ana", lessonRef: "runas-2", tieneAcceso: false, completed: true },
    AHORA, db,
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
  assert.equal(r.code, "MEMBERSHIP_REQUIRED");
  assert.equal(db.avances.length, 0);
});

test("avance en curso gratuito inscribe automáticamente; lección ajena es 404", async () => {
  const { db } = await escenario();
  const r = await registrarProgreso(
    { slug: "fundamentos", customerId: "c-nueva", lessonRef: "fundamentos-2", tieneAcceso: false, completed: true },
    AHORA, db,
  );
  assert.equal(r.ok, true);
  assert.equal(db.inscripciones.length, 1, "auto-inscripción al avanzar");

  const ajena = await registrarProgreso(
    { slug: "fundamentos", customerId: "c-nueva", lessonRef: "runas-1", tieneAcceso: false, completed: true },
    AHORA, db,
  );
  assert.equal(ajena.ok, false);
  assert.equal(ajena.status, 404);
});

test("percent parcial se acota a 0–100 en el servidor", async () => {
  const { db } = await escenario();
  await inscribirse({ slug: "fundamentos", customerId: "c-ana" }, db);
  const r = await registrarProgreso(
    { slug: "fundamentos", customerId: "c-ana", lessonRef: "fundamentos-1", tieneAcceso: false, percent: 150 },
    AHORA, db,
  );
  assert.equal(r.data.percentLeccion, 100);
  assert.equal(r.data.completada, true);
});

test("CRUD admin: slug duplicado 409 y la lección hereda el curso del módulo", async () => {
  const { db, premium } = await escenario();
  const dup = await crearCurso({ slug: "runas", title: "Otro" }, db);
  assert.equal(dup.ok, false);
  assert.equal(dup.status, 409);

  const mod = await crearModulo(premium.id, { title: "Segundo", position: 1 }, db);
  const lec = await crearLeccion({ moduleId: mod.data.id, slug: "runas-extra", title: "Extra" }, db);
  assert.equal(lec.ok, true);
  const fila = db.lecciones.find((l) => l.id === lec.data.id);
  assert.equal(fila.courseId, premium.id);

  const movida = await editarLeccion(lec.data.id, { moduleId: undefined, title: "Extra editada" }, db);
  assert.equal(movida.ok, true);
  assert.equal(db.lecciones.find((l) => l.id === lec.data.id).title, "Extra editada");
});
