/**
 * Seed idempotente del ecosistema holístico · PR 2.
 *
 * Siembra los CityHub base y las 5 casas/experiencias semilla del hub
 * (`components/red-holistica/ecosistema-data.ts` es la fuente editorial; aquí
 * va el espejo en JS porque este script corre con Node directo).
 *
 * Reglas de honestidad:
 *  - Todo lo sembrado lleva `isDemo: true`. Casas ACTIVE y experiencias
 *    PUBLISHED para que el hub pueda leerlas, pero la tarjeta se etiqueta
 *    «Ejemplo / Semilla» y la fecha queda `null` («Fecha por confirmar»).
 *  - **0 reservas inventadas** y 0 solicitudes inventadas.
 *  - `upsert` por slug con `update: {}`: correrlo dos veces no duplica ni
 *    sobrescribe lo que una administradora haya editado en el panel.
 *
 * Requiere el esquema aplicado: `npx prisma generate && npx prisma db push`.
 * Uso:
 *   npm run seed:holistica
 *   npm run seed:holistica -- --report      # solo lectura, no escribe
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();
const reportOnly = process.argv.includes("--report");

const HUBS = [
  { slug: "tijuana-mexico", city: "Tijuana", stateRegion: "Baja California", country: "México", timezone: "America/Tijuana", region: "mexico", wave: 1, status: "FORMING" },
  { slug: "rosarito-mexico", city: "Rosarito", stateRegion: "Baja California", country: "México", timezone: "America/Tijuana", region: "mexico", wave: 1, status: "ACTIVE" },
  { slug: "merida-mexico", city: "Mérida", stateRegion: "Yucatán", country: "México", timezone: "America/Merida", region: "mexico", wave: 1, status: "ACTIVE" },
  { slug: "cdmx-mexico", city: "CDMX", stateRegion: "Ciudad de México", country: "México", timezone: "America/Mexico_City", region: "mexico", wave: 1, status: "ACTIVE" },
  { slug: "santiago-chile", city: "Santiago", stateRegion: "Región Metropolitana", country: "Chile", timezone: "America/Santiago", region: "latam", wave: 2, status: "ACTIVE" },
  { slug: "lisboa-portugal", city: "Lisboa", stateRegion: "Lisboa", country: "Portugal", timezone: "Europe/Lisbon", region: "europa", wave: 4, status: "ACTIVE" },
];

const CASAS = [
  {
    slug: "casa-zen-rosarito", name: "Casa Zen", kind: "CASA", hub: "rosarito-mexico",
    city: "Rosarito", stateRegion: "Baja California", country: "México", timezone: "America/Tijuana",
    hostName: "Elena", capacity: 8, status: "ACTIVE",
    description: "Mesa pequeña para conversar sin prisa, con intención declarada y guía amable de la anfitriona. Formato semilla de Casa Zen.",
    practices: ["Meditación", "Respiración", "Escritura"], needs: ["Soledad", "Cambios de vida", "Sueño"],
  },
  {
    slug: "casa-agua-merida", name: "Casa del Agua", kind: "CASA", hub: "merida-mexico",
    city: "Mérida", stateRegion: "Yucatán", country: "México", timezone: "America/Merida",
    hostName: "Mariana", capacity: 8, status: "ACTIVE",
    description: "Respiración guiada y sobremesa breve en un patio tranquilo. Cupo reducido para poder escucharnos.",
    practices: ["Respiración", "Meditación", "Runas"], needs: ["Ansiedad", "Burnout", "Sueño"],
  },
  {
    slug: "casa-cordillera-santiago", name: "Casa Cordillera", kind: "ESTUDIO", hub: "santiago-chile",
    city: "Santiago", stateRegion: "Región Metropolitana", country: "Chile", timezone: "America/Santiago",
    hostName: "Clara", capacity: 10, status: "ACTIVE",
    description: "Un espacio contenido para nombrar lo que se fue, acompañadas por una facilitadora y en grupo pequeño.",
    practices: ["Escritura", "Reiki", "Terapia corporal"], needs: ["Duelo", "Soledad", "Cambios de vida"],
  },
  {
    slug: "casa-luz-cdmx", name: "Casa Luz", kind: "CAFE", hub: "cdmx-mexico",
    city: "CDMX", stateRegion: "Ciudad de México", country: "México", timezone: "America/Mexico_City",
    hostName: "Inés", capacity: 6, status: "ACTIVE",
    description: "Conversación por intención para personas que quieren crear algo con sentido en comunidad.",
    practices: ["Coaching", "Journaling", "Meditación"], needs: ["Burnout", "Cambios de vida"],
  },
  {
    slug: "casa-mar-lisboa", name: "Casa Mar", kind: "CENTRO", hub: "lisboa-portugal",
    city: "Lisboa", stateRegion: "Lisboa", country: "Portugal", timezone: "Europe/Lisbon",
    hostName: "Sofía", capacity: 10, status: "ACTIVE",
    description: "Un fin de semana cuidado para bajar el ritmo: movimiento suave, silencio y mesa compartida.",
    practices: ["Terapia corporal", "Respiración", "Meditación"], needs: ["Burnout", "Sueño", "Ansiedad"],
  },
];

const EXPERIENCIAS = [
  {
    slug: "cena-conexion-casa-zen-rosarito", title: "Cena de conexión · 2 tiempos", kind: "CENA",
    casa: "casa-zen-rosarito", city: "Rosarito", stateRegion: "Baja California", country: "México", timezone: "America/Tijuana",
    capacity: 8, priceMXN: 750, extraCopaMXN: 150, includes: "2 tiempos, guía de la anfitriona; copa de vino opcional",
    description: "Mesa pequeña para conversar sin prisa, con intención declarada y guía amable de la anfitriona. Ejemplo semilla de Casa Zen.",
    practices: ["Meditación", "Respiración", "Escritura"], needs: ["Soledad", "Cambios de vida"],
  },
  {
    slug: "circulo-respiracion-casa-agua-merida", title: "Círculo de respiración al atardecer", kind: "CIRCULO",
    casa: "casa-agua-merida", city: "Mérida", stateRegion: "Yucatán", country: "México", timezone: "America/Merida",
    capacity: 8, priceMXN: null, extraCopaMXN: null, includes: "Respiración guiada y sobremesa breve",
    description: "Respiración guiada y sobremesa breve en un patio tranquilo. Cupo reducido para poder escucharnos.",
    practices: ["Respiración", "Meditación", "Runas"], needs: ["Ansiedad", "Burnout", "Sueño"],
  },
  {
    slug: "taller-duelo-casa-cordillera-santiago", title: "Taller de duelo y escritura", kind: "TALLER",
    casa: "casa-cordillera-santiago", city: "Santiago", stateRegion: "Región Metropolitana", country: "Chile", timezone: "America/Santiago",
    capacity: 10, priceMXN: null, extraCopaMXN: null, includes: "Escritura guiada y círculo de palabra",
    description: "Un espacio contenido para nombrar lo que se fue, acompañadas por una facilitadora y en grupo pequeño.",
    practices: ["Escritura", "Reiki", "Terapia corporal"], needs: ["Duelo", "Soledad"],
  },
  {
    slug: "cafe-proposito-casa-luz-cdmx", title: "Café de propósito y colaboración", kind: "CAFE",
    casa: "casa-luz-cdmx", city: "CDMX", stateRegion: "Ciudad de México", country: "México", timezone: "America/Mexico_City",
    capacity: 6, priceMXN: null, extraCopaMXN: null, includes: "Conversación por intención",
    description: "Conversación por intención para personas que quieren crear algo con sentido en comunidad.",
    practices: ["Coaching", "Journaling", "Meditación"], needs: ["Burnout", "Cambios de vida"],
  },
  {
    slug: "retiro-pausa-casa-mar-lisboa", title: "Retiro breve de pausa y cuerpo", kind: "RETIRO",
    casa: "casa-mar-lisboa", city: "Lisboa", stateRegion: "Lisboa", country: "Portugal", timezone: "Europe/Lisbon",
    capacity: 10, priceMXN: null, extraCopaMXN: null, includes: "Movimiento suave, silencio y mesa compartida",
    description: "Un fin de semana cuidado para bajar el ritmo: movimiento suave, silencio y mesa compartida.",
    practices: ["Terapia corporal", "Respiración", "Meditación"], needs: ["Burnout", "Sueño", "Ansiedad"],
  },
];

async function reporte() {
  const [hubs, casas, experiencias, reservas, solicitudes] = await Promise.all([
    prisma.cityHub.count(), prisma.holisticHouse.count(), prisma.holisticExperience.count(),
    prisma.experienceReservation.count(), prisma.houseProfessionalApplication.count(),
  ]);
  console.log(`[seed:holistica] Inventario real → CityHub ${hubs} · Casas ${casas} · Experiencias ${experiencias} · Reservas ${reservas} · Solicitudes ${solicitudes}`);
  /* PR 3: conteos de match en un bloque aparte; si el bloque de schema aún no
     se aplicó, este seed PR 2 sigue siendo útil y no falla. */
  try {
    const perfiles = await prisma.holisticMatchProfile.count({ where: { isDiscoverable: true } });
    const mutuales = await prisma.matchInterest.count({ where: { status: "MUTUAL" } });
    console.log(`[seed:holistica] Match (PR 3) → Perfiles visibles ${perfiles} · Matches mutuos ${mutuales}. Los 4 ejemplos semilla viven en código, sin clientas inventadas.`);
  } catch {
    console.warn("[seed:holistica] Tablas del match PR 3 aún sin aplicar; corre `npx prisma db push` cuando fusiones el bloque.");
  }
  return { hubs, casas, experiencias, reservas, solicitudes };
}

async function sembrar() {
  const hubs = new Map();
  for (const hub of HUBS) {
    const fila = await prisma.cityHub.upsert({
      where: { slug: hub.slug },
      create: { ...hub, source: "seed" },
      update: {},
    });
    hubs.set(hub.slug, fila.id);
  }

  const casaIds = new Map();
  for (const casa of CASAS) {
    const { hub, slug, ...resto } = casa;
    const fila = await prisma.holisticHouse.upsert({
      where: { slug },
      create: { slug, ...resto, cityHubId: hubs.get(hub), isDemo: true, isVerified: false, contactEmail: "", contactPhone: null },
      update: {},
    });
    casaIds.set(slug, fila.id);
  }

  for (const exp of EXPERIENCIAS) {
    const { casa, slug, ...resto } = exp;
    await prisma.holisticExperience.upsert({
      where: { slug },
      create: {
        slug, ...resto, houseId: casaIds.get(casa), cityHubId: null,
        startsAt: null, endsAt: null, status: "PUBLISHED", isDemo: true,
      },
      update: {},
    });
  }
  console.log(`[seed:holistica] ${HUBS.length} nodos · ${CASAS.length} casas · ${EXPERIENCIAS.length} experiencias (isDemo=true, sin fechas ni reservas inventadas).`);
}

try {
  if (!process.env.DATABASE_URL) {
    console.warn("[seed:holistica] DATABASE_URL no configurada: no se siembra nada. Define la variable y ejecuta `npx prisma db push`.");
    process.exitCode = 1;
  } else if (reportOnly) {
    await reporte();
  } else {
    await sembrar();
    await reporte();
  }
} catch (error) {
  console.error("[seed:holistica] No se pudo completar. ¿Aplicaste `npx prisma db push`?", error?.message ?? error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
