/**
 * Seed idempotente del Match Holístico · PR 3 (SOLO LECTURA).
 *
 * Regla explícita del usuario: **sin inventar usuarios/clientas**. Los cuatro
 * perfiles semilla `isDemo: true` viven en CÓDIGO (`PERFILES_SEMILLA` en
 * `lib/holistica/match-servidor.ts`), se etiquetan «Ejemplo / Semilla» y no
 * representan a ninguna persona: por eso no se pueden insertar como filas de
 * `HolisticMatchProfile` (esa tabla exige un `customerId` real, único y con
 * consentimiento). Este script verifica que el bloque PR 3 esté aplicado,
 * reporta el inventario real y no escribe ni una fila. Correrlo N veces da el
 * mismo resultado; repetirlo no duplica nada.
 *
 * Requiere el esquema aplicado: `npx prisma generate && npx prisma db push`.
 * Uso: `npm run seed:matches` (acepta `--report` por consistencia).
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();

const SEMILLAS_CODIGO = ["Valeria", "Andrés", "Camila", "Joaquín"];

async function reporte() {
  const [perfiles, visibles, demo, mutuales, intereses, circulos, nodos] = await Promise.all([
    prisma.holisticMatchProfile.count(),
    prisma.holisticMatchProfile.count({ where: { isDiscoverable: true } }),
    prisma.holisticMatchProfile.count({ where: { isDemo: true } }),
    prisma.matchInterest.count({ where: { status: "MUTUAL" } }),
    prisma.matchInterest.count(),
    prisma.circle.count(),
    prisma.cityHub.count(),
  ]);
  console.log(
    `[seed:matches] Inventario real → Perfiles ${perfiles} (visibles ${visibles}, ejemplo ${demo}) · Intereses ${intereses} (MUTUAL ${mutuales}) · Círculos ${circulos} · CityHub ${nodos}`,
  );
  console.log(
    `[seed:matches] Semillas en código (Ejemplo / Semilla, sin clienta): ${SEMILLAS_CODIGO.join(", ")}. No se insertan filas.`,
  );
  console.log(
    "[seed:matches] Los perfiles reales los crean las clientas desde /red-holistica o /mi-cuenta (visibilidad opt-in).",
  );
  return { perfiles, visibles, demo, mutuales, intereses, circulos, nodos };
}

try {
  if (!process.env.DATABASE_URL) {
    console.warn("[seed:matches] DATABASE_URL no configurada: no se reporta nada. Define la variable y ejecuta `npx prisma db push`.");
    process.exitCode = 1;
  } else {
    await reporte();
  }
} catch (error) {
  console.error("[seed:matches] No se pudo leer. ¿Aplicaste el bloque PR 3 con `npx prisma generate && npx prisma db push`?", error?.message ?? error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
