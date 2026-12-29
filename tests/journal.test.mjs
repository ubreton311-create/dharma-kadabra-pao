/**
 * Fase lógica PR C · bitácora privada.
 *
 * Lo que se protege aquí:
 * 1. Aislamiento estricto por dueña: leer, editar o borrar lo ajeno es el
 *    mismo 404/«no existe» que un id inventado — la existencia no se filtra.
 * 2. CRUD completo y exportación solo de las entradas propias.
 * 3. Las etiquetas se normalizan en un solo lugar (servicio).
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/lib/journal/service.ts")) {
      if (specifier === "../prisma") {
        return { url: "data:text/javascript,export const prisma = globalThis.__journalPrisma;", shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const AHORA = new Date("2026-12-29T12:00:00Z");
let seq = 0;
const id = () => `e-${++seq}`;

function crearDb() {
  const db = {
    entradas: [],
    journalEntry: {
      findMany: async ({ where = {}, orderBy } = {}) => {
        let filas = db.entradas.filter((e) => !where.customerId || e.customerId === where.customerId);
        if (orderBy?.updatedAt === "desc") filas = [...filas].sort((a, b) => b.updatedAt - a.updatedAt);
        return filas;
      },
      findFirst: async ({ where }) =>
        db.entradas.find((e) => e.id === where.id && e.customerId === where.customerId) ?? null,
      create: async ({ data }) => {
        const fila = { id: id(), createdAt: AHORA, updatedAt: AHORA, ...data };
        db.entradas.push(fila);
        return fila;
      },
      update: async ({ where, data }) => {
        const fila = db.entradas.find((e) => e.id === where.id);
        Object.assign(fila, data, { updatedAt: new Date(AHORA.getTime() + 1000) });
        return fila;
      },
      delete: async ({ where }) => {
        const i = db.entradas.findIndex((e) => e.id === where.id);
        const [fila] = db.entradas.splice(i, 1);
        return fila;
      },
      deleteMany: async ({ where }) => {
        const antes = db.entradas.length;
        db.entradas = db.entradas.filter((e) => e.customerId !== where.customerId);
        return { count: antes - db.entradas.length };
      },
    },
  };
  return db;
}

globalThis.__journalPrisma = crearDb();

const {
  normalizarEtiquetas, contarPalabras, listarEntradas, obtenerEntrada,
  crearEntrada, actualizarEntrada, borrarEntrada, borrarTodas, exportarEntradas,
} = await import("../lib/journal/service.ts");

test("normalizarEtiquetas: texto y lista, sin duplicados ni exceso", () => {
  assert.deepEqual(normalizarEtiquetas("  Luna ,  calma, LUNA, , sol "), ["Luna", "calma", "sol"]);
  assert.deepEqual(normalizarEtiquetas(["  a  b ", "a b", "", 42, "c"]), ["a b", "c"]);
  assert.deepEqual(normalizarEtiquetas(undefined), []);
  assert.deepEqual(normalizarEtiquetas(null), []);
  const muchas = normalizarEtiquetas(Array.from({ length: 20 }, (_, i) => `t${i}`));
  assert.equal(muchas.length, 10);
});

test("contarPalabras cuenta palabras reales", () => {
  assert.equal(contarPalabras(""), 0);
  assert.equal(contarPalabras("  tres líneas bastan "), 3);
});

test("crear y listar solo devuelve las entradas de la dueña", async () => {
  const db = crearDb();
  await crearEntrada("c-ana", { title: "Hoy", content: "Escribí sobre la luna.", mood: "calma", tags: "luna, calma" }, db);
  await crearEntrada("c-beto", { content: "Esto es de Beto." }, db);

  const deAna = await listarEntradas("c-ana", db);
  assert.equal(deAna.length, 1);
  assert.equal(deAna[0].title, "Hoy");
  assert.deepEqual(deAna[0].tags, ["luna", "calma"]);
  assert.equal(deAna[0].mood, "calma");
});

test("leer lo ajeno o inexistente da el mismo «no existe» (sin filtrar)", async () => {
  const db = crearDb();
  const creada = await crearEntrada("c-ana", { content: "Privado de Ana." }, db);

  assert.equal(await obtenerEntrada("c-beto", creada.id, db), null);
  assert.equal(await obtenerEntrada("c-ana", "id-inventado", db), null);
  assert.ok(await obtenerEntrada("c-ana", creada.id, db));
});

test("editar lo ajeno es 404; lo propio guarda título, ánimo y etiquetas", async () => {
  const db = crearDb();
  const creada = await crearEntrada("c-ana", { content: "Texto inicial." }, db);

  const ajena = await actualizarEntrada("c-beto", creada.id, { content: "Manipulado." }, db);
  assert.equal(ajena.ok, false);
  assert.equal(ajena.status, 404);
  assert.equal((await obtenerEntrada("c-ana", creada.id, db)).content, "Texto inicial.");

  const editada = await actualizarEntrada("c-ana", creada.id, {
    title: "Cierre del año",
    content: "Texto editado con calma.",
    mood: "gratitud",
    tags: ["cierre", "Cierre", "2026"],
  }, db);
  assert.equal(editada.ok, true);
  assert.equal(editada.data.title, "Cierre del año");
  assert.deepEqual(editada.data.tags, ["cierre", "2026"]);
  assert.equal(editada.data.words, 4);
});

test("borrar lo ajeno es 404; borrarTodas solo toca las propias", async () => {
  const db = crearDb();
  const deAna = await crearEntrada("c-ana", { content: "De Ana." }, db);
  await crearEntrada("c-ana", { content: "Otra de Ana." }, db);
  await crearEntrada("c-beto", { content: "De Beto." }, db);

  const intentoAjeno = await borrarEntrada("c-beto", deAna.id, db);
  assert.equal(intentoAjeno.ok, false);
  assert.equal(intentoAjeno.status, 404);

  const vaciado = await borrarTodas("c-ana", db);
  assert.equal(vaciado.count, 2);
  assert.equal((await listarEntradas("c-ana", db)).length, 0);
  assert.equal((await listarEntradas("c-beto", db)).length, 1, "las de Beto intactas");
});

test("la exportación contiene solo las entradas propias, con fecha", async () => {
  const db = crearDb();
  await crearEntrada("c-ana", { title: "Una", content: "Primera." }, db);
  await crearEntrada("c-beto", { content: "Ajena." }, db);

  const datos = await exportarEntradas("c-ana", AHORA, db);
  assert.equal(datos.exportedAt.getTime(), AHORA.getTime());
  assert.equal(datos.entries.length, 1);
  assert.equal(datos.entries[0].title, "Una");
});
