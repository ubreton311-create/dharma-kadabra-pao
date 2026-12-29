/**
 * Fase lógica PR A · grants manuales y auditoría.
 *
 * 1. `clavesVigentes` (pura) une plan vigente + grants manuales sin duplicar
 *    y en el orden del catálogo.
 * 2. Un grant revocado, vencido o futuro no abre nada.
 * 3. `registrarAuditoria` es best-effort: captura la fila cuando hay tabla y
 *    devuelve `false` sin lanzar cuando no la hay (despliegue pre-`db push`).
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// `lib/entitlements.ts` y `lib/audit.ts` abren Prisma: se sustituye la base
// por un doble global (mismo patrón que `tests/entitlements.test.mjs`), así
// no hace falta PostgreSQL ni el cliente generado para el módulo presente.
registerHooks({
  resolve(specifier, context, next) {
    const padre = context.parentURL ?? "";
    if (padre.includes("/lib/entitlements.ts") || padre.includes("/lib/audit.ts")) {
      if (specifier === "./prisma") {
        return { url: "data:text/javascript,export const prisma = globalThis.__grantsPrisma;", shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

// La beta abierta nace encendida por defecto; esta suite prueba el régimen
// de grants/membresía, así que la fija apagada para aislar la fuente.
process.env.FEATURE_DK_OPEN_BETA = "false";

const estadoDb = { memberships: [], planEntitlements: [], grants: [] };
globalThis.__grantsPrisma = {
  membership: {
    findMany: async ({ where }) =>
      estadoDb.memberships.filter((m) => m.customerId === where.customerId && m.status === "ACTIVE"),
  },
  planEntitlement: {
    findMany: async ({ where }) =>
      estadoDb.planEntitlements.filter((r) => where.planKey.in.includes(r.planKey)),
  },
  entitlementGrant: {
    findMany: async ({ where }) =>
      estadoDb.grants.filter((g) => g.customerId === where.customerId && g.revokedAt === null),
  },
};

const { clavesVigentes, grantVigente, listEntitlements, canAccess } = await import("../lib/entitlements.ts");
const { registrarAuditoria } = await import("../lib/audit.ts");

const AHORA = new Date("2026-12-29T12:00:00Z");
const grant = (extra = {}) => ({
  entitlementKey: "ACADEMIA_ACCESS",
  startsAt: new Date("2026-12-01T00:00:00Z"),
  endsAt: new Date("2027-12-01T00:00:00Z"),
  revokedAt: null,
  ...extra,
});

test("el plan vigente abre sus claves mapeadas, como antes de los grants", () => {
  const claves = clavesVigentes(
    {
      planesActivos: ["camino-completo"],
      clavesPorPlan: { "camino-completo": ["COMMUNITY_ACCESS", "ACADEMIA_ACCESS"] },
      grants: [],
    },
    AHORA,
  );
  assert.deepEqual(claves, ["COMMUNITY_ACCESS", "ACADEMIA_ACCESS"]);
});

test("una grant manual abre su clave aunque no haya membresía", () => {
  const claves = clavesVigentes(
    { planesActivos: [], clavesPorPlan: {}, grants: [grant()] },
    AHORA,
  );
  assert.deepEqual(claves, ["ACADEMIA_ACCESS"]);
});

test("plan y grant se unen sin duplicados y en orden del catálogo", () => {
  const claves = clavesVigentes(
    {
      planesActivos: ["camino-completo"],
      clavesPorPlan: { "camino-completo": ["JOURNAL_PRIVATE", "COMMUNITY_ACCESS"] },
      grants: [grant(), grant({ entitlementKey: "COZY_MEMORY" })],
    },
    AHORA,
  );
  assert.deepEqual(claves, ["COMMUNITY_ACCESS", "ACADEMIA_ACCESS", "COZY_MEMORY", "JOURNAL_PRIVATE"]);
});

test("grant revocado, vencido o futuro no abre nada; los límites son estrictos", () => {
  assert.equal(grantVigente(grant({ revokedAt: new Date("2026-12-10T00:00:00Z") }), AHORA), false);
  assert.equal(grantVigente(grant({ endsAt: new Date("2026-12-01T00:00:00Z") }), AHORA), false);
  assert.equal(grantVigente(grant({ endsAt: AHORA }), AHORA), false, "vence exactamente ahora: ya no cuenta");
  assert.equal(grantVigente(grant({ startsAt: new Date("2027-01-01T00:00:00Z") }), AHORA), false);
  assert.equal(grantVigente(grant({ endsAt: null }), AHORA), true, "sin vencimiento sí cuenta");
  assert.equal(grantVigente(grant({ entitlementKey: "CLAVE_INVENTADA" }), AHORA), false);

  const claves = clavesVigentes(
    {
      planesActivos: [],
      clavesPorPlan: {},
      grants: [grant({ revokedAt: new Date() }), grant({ entitlementKey: "COZY_MEMORY", endsAt: null })],
    },
    AHORA,
  );
  assert.deepEqual(claves, ["COZY_MEMORY"]);
});

test("registrarAuditoria guarda la fila con actor, motivo y metadata", async () => {
  const creadas = [];
  const db = {
    auditLog: {
      async create(args) {
        creadas.push(args);
        return { id: "a-1" };
      },
    },
  };
  const ok = await registrarAuditoria(
    {
      actorId: "staff-1",
      actorEmail: "paola@dharmakadabra.mx",
      action: "ENTITLEMENT_GRANT",
      targetType: "entitlement_grant",
      targetId: "g-1",
      customerId: "c-1",
      reason: "Pago por transferencia",
      metadata: { entitlementKey: "ACADEMIA_ACCESS", durationDays: 365 },
    },
    db,
  );
  assert.equal(ok, true);
  assert.equal(creadas.length, 1);
  assert.equal(creadas[0].data.action, "ENTITLEMENT_GRANT");
  assert.equal(creadas[0].data.actorEmail, "paola@dharmakadabra.mx");
  assert.equal(creadas[0].data.metadata.durationDays, 365);
});

test("registrarAuditoria nunca lanza: sin tabla devuelve false en silencio", async () => {
  assert.equal(await registrarAuditoria({ action: "X", targetType: "membership" }, {}), false);
  const dbRota = {
    auditLog: {
      async create() {
        const error = new Error("table missing");
        error.code = "P2021";
        throw error;
      },
    },
  };
  assert.equal(await registrarAuditoria({ action: "X", targetType: "membership" }, dbRota), false);
});

test("listEntitlements une grants manuales con el plan (sin membresía alcanza)", async () => {
  estadoDb.memberships = [];
  estadoDb.planEntitlements = [];
  estadoDb.grants = [
    {
      customerId: "c-1",
      entitlementKey: "JOURNAL_PRIVATE",
      startsAt: new Date("2026-12-01T00:00:00Z"),
      endsAt: new Date("2027-06-01T00:00:00Z"),
      revokedAt: null,
    },
  ];
  assert.deepEqual(await listEntitlements("c-1", AHORA), ["JOURNAL_PRIVATE"]);
  assert.equal(await canAccess("c-1", "JOURNAL_PRIVATE", AHORA), true);
  assert.equal(await canAccess("c-1", "COMMUNITY_ACCESS", AHORA), false);
  assert.deepEqual(await listEntitlements("otra-persona", AHORA), []);
});

test("un grant revocado deja de abrir la clave de inmediato", async () => {
  estadoDb.grants[0].revokedAt = new Date("2026-12-29T00:00:00Z");
  assert.deepEqual(await listEntitlements("c-1", AHORA), []);
});
