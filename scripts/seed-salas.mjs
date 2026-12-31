/**
 * Seed idempotente de salas de comunidad · PR 6.
 *
 * Crea las salas iniciales vacías (sin mensajes ni usuarias inventadas):
 *  - «Sala Rosarito» (CIUDAD, pública, enlazada al CityHub de Rosarito si existe)
 *  - «Sala CDMX» (CIUDAD, pública, enlazada al CityHub de CDMX si existe)
 *  - «Círculos y prácticas» (TEMA, pública)
 *
 * `upsert` por slug con `update: {}`: correrlo dos veces no duplica ni
 * sobrescribe lo que una administradora haya editado. Si los CityHub aún no
 * existen (corre primero `npm run seed:holistica`), las salas de ciudad se
 * crean sin enlace y se pueden enlazar después desde el panel.
 *
 * Requiere el esquema aplicado: `npx prisma generate && npx prisma db push`.
 * Uso:
 *   npm run seed:salas
 *   npm run seed:salas -- --report      # solo lectura, no escribe
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();
const reportOnly = process.argv.includes("--report");

const SALAS = [
  { slug: "sala-rosarito", name: "Sala Rosarito", kind: "CIUDAD", hubSlug: "rosarito-mexico", isPrivate: false },
  { slug: "sala-cdmx", name: "Sala CDMX", kind: "CIUDAD", hubSlug: "cdmx-mexico", isPrivate: false },
  { slug: "circulos-y-practicas", name: "Círculos y prácticas", kind: "TEMA", hubSlug: null, isPrivate: false },
];

async function reporte() {
  const [salas, mensajes] = await Promise.all([
    prisma.communityRoom.count(),
    prisma.roomMessage.count(),
  ]);
  console.log(`[seed:salas] Inventario real → Salas ${salas} · Mensajes ${mensajes} (el seed no crea mensajes).`);
  return { salas, mensajes };
}

async function sembrar() {
  const hubs = new Map();
  for (const sala of SALAS) {
    if (!sala.hubSlug) continue;
    const hub = await prisma.cityHub.findUnique({ where: { slug: sala.hubSlug } }).catch(() => null);
    if (hub) hubs.set(sala.hubSlug, hub.id);
  }

  for (const sala of SALAS) {
    const { hubSlug, ...resto } = sala;
    await prisma.communityRoom.upsert({
      where: { slug: sala.slug },
      create: {
        ...resto,
        ...(hubSlug && hubs.get(hubSlug) ? { cityHubId: hubs.get(hubSlug) } : {}),
        status: "ACTIVE",
      },
      update: {},
    });
  }
  console.log(`[seed:salas] ${SALAS.length} salas iniciales (vacías, públicas, sin mensajes inventados).`);
}

try {
  if (!process.env.DATABASE_URL) {
    console.warn("[seed:salas] DATABASE_URL no configurada: no se siembra nada. Define la variable y ejecuta `npx prisma db push`.");
    process.exitCode = 1;
  } else if (reportOnly) {
    await reporte();
  } else {
    await sembrar();
    await reporte();
  }
} catch (error) {
  console.error("[seed:salas] No se pudo completar. ¿Aplicaste `npx prisma db push`?", error?.message ?? error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
