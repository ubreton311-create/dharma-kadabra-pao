/**
 * Seed de entitlements · Fase 1 Comunidad 2027.
 *
 * Siembra el catálogo (`Entitlement`) y el mapeo plan → capacidades
 * (`PlanEntitlement`) que lee `lib/entitlements.ts`. Idempotente (upsert):
 * puede correrse las veces que haga falta.
 *
 * Uso (con DATABASE_URL configurada, tras aplicar el esquema):
 *   npm run db:push
 *   npm run seed:entitlements
 *
 * Los valores se mantienen en sincronía con `lib/entitlements.ts`
 * (`ENTITLEMENT_CATALOG` / `PLAN_ENTITLEMENT_SEED`). Se siembran los dos
 * nombres del plan anual: el guardado hoy en `Membership.plan`
 * ("camino-completo", `MEMBERSHIP.id`) y el del blueprint ("TITAN_ANUAL").
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const ENTITLEMENTS = [
  { key: "COMMUNITY_ACCESS", description: "Acceso a la comunidad privada de Dharma Kadabra" },
  { key: "ACADEMIA_ACCESS", description: "Acceso a la Academia: cursos y lecciones" },
  { key: "COZY_MEMORY", description: "Memoria extendida de Cozy entre conversaciones" },
  { key: "JOURNAL_PRIVATE", description: "Diario privado de la clienta" },
];

const PLAN_KEYS = ["camino-completo", "TITAN_ANUAL"];

const prisma = new PrismaClient();

try {
  for (const entitlement of ENTITLEMENTS) {
    await prisma.entitlement.upsert({
      where: { key: entitlement.key },
      create: entitlement,
      update: { description: entitlement.description },
    });
  }

  let mappings = 0;
  for (const planKey of PLAN_KEYS) {
    for (const entitlement of ENTITLEMENTS) {
      await prisma.planEntitlement.upsert({
        where: {
          planKey_entitlementKey: { planKey, entitlementKey: entitlement.key },
        },
        create: { planKey, entitlementKey: entitlement.key },
        update: {},
      });
      mappings += 1;
    }
  }

  console.log(
    `[seed:entitlements] ${ENTITLEMENTS.length} entitlements y ${mappings} mapeos ` +
      `(${PLAN_KEYS.join(", ")}) sembrados.`,
  );
} finally {
  await prisma.$disconnect();
}
