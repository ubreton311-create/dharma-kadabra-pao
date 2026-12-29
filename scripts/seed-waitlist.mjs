/**
 * Backfill + reporte de la lista de espera holística · Fase lógica PR A.
 *
 * Las filas anteriores al PR A solo guardan la nota
 * `[red-holistica] nombre · ciudad[, estado] [· país] [· zona] · intención`.
 * Este script rellena las columnas nuevas (`ciudadNorm`, estado, país, zona,
 * intención, `source`) parseando esa nota, para que los conteos por ciudad
 * (`contarInteresadasPorCiudad`) incluyan también el historial.
 *
 * Reglas:
 * - Idempotente: solo toca filas con `ciudadNorm` nula; correrlo dos veces
 *   no cambia nada («0 filas» la segunda vez).
 * - Requiere el esquema aplicado antes (`npx prisma db push`).
 * - `--report` solo lee: imprime el inventario y qué se rellenaría.
 *
 * Uso:
 *   npm run seed:waitlist              # rellena lo que falte e imprime conteos
 *   npm run seed:waitlist -- --report  # solo lee
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();
const reportOnly = process.argv.includes("--report");

const INTENCIONES = new Set(["amor", "tribu", "proposito", "sanacion"]);

function normalizar(texto) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function claveCiudad(ciudad, pais) {
  return `${normalizar(ciudad)}|${normalizar(pais ?? "")}`;
}

function parsearNota(nota) {
  const prefijo = "[red-holistica] ";
  if (!nota.startsWith(prefijo)) return null;
  const partes = nota.slice(prefijo.length).split(" · ").map((p) => p.trim()).filter(Boolean);
  if (partes.length < 3) return null;
  const nombre = partes[0];
  const ultima = partes[partes.length - 1];
  const intencion = INTENCIONES.has(ultima) ? ultima : "";
  const medio = intencion ? partes.slice(1, -1) : partes.slice(1);
  if (medio.length === 0) return null;
  let zonaHoraria = "";
  const posibleZona = medio[medio.length - 1];
  if (medio.length > 1 && /^[A-Za-z_]+\/[A-Za-z0-9_+\-/]+$/.test(posibleZona)) {
    zonaHoraria = medio.pop();
  }
  let pais = "";
  if (medio.length > 1) pais = medio.pop();
  const [ciudad, ...resto] = (medio[0] ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!ciudad) return null;
  return { nombre, ciudad, estadoRegion: resto.join(", "), pais, zonaHoraria, intencion };
}

const filas = await prisma.communityWaitlist.findMany({
  where: { ciudadNorm: null },
  select: { id: true, email: true, note: true, ciudad: true },
});

let candidatas = 0;
let actualizadas = 0;
let sinParsear = 0;
for (const fila of filas) {
  const real = parsearNota(fila.note ?? "");
  if (!real) {
    if (fila.note?.startsWith("[red-holistica]")) sinParsear++;
    continue;
  }
  candidatas++;
  if (reportOnly) continue;
  await prisma.communityWaitlist.update({
    where: { id: fila.id },
    data: {
      nombre: real.nombre,
      ciudad: real.ciudad,
      ciudadNorm: claveCiudad(real.ciudad, real.pais),
      estadoRegion: real.estadoRegion,
      pais: real.pais,
      zonaHoraria: real.zonaHoraria,
      intencion: real.intencion || null,
      source: "red-holistica",
    },
  });
  actualizadas++;
}

const conteos = await prisma.communityWaitlist.groupBy({
  by: ["ciudadNorm", "ciudad", "pais"],
  where: { source: "red-holistica" },
  _count: { _all: true },
});

console.log(
  reportOnly
    ? `[seed:waitlist] --report: ${candidatas} filas se rellenarían, ${sinParsear} notas sin parseo, ${filas.length} filas sin ciudadNorm.`
    : `[seed:waitlist] ${actualizadas} filas rellenadas (${candidatas} candidatas, ${sinParsear} sin parseo).`,
);
for (const c of conteos.sort((a, b) => b._count._all - a._count._all)) {
  console.log(`  ${c.ciudad ?? c.ciudadNorm} · ${c.pais || "—"}: ${c._count._all} interesadas`);
}

await prisma.$disconnect();
