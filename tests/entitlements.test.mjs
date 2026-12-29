import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// `lib/entitlements.ts` abre Prisma: aquí se sustituye la base (mismo patrón
// que `tests/planes.test.mjs`), sin PostgreSQL.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/lib/entitlements.ts")) {
      if (specifier === "./prisma") {
        return { url: "data:text/javascript,export const prisma = globalThis.__entPrisma;", shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const DAY = 24 * 60 * 60 * 1000;
const future = () => new Date(Date.now() + 30 * DAY);
const past = () => new Date(Date.now() - DAY);

/** Estado mutable de la base falsa: cada prueba lo rearma desde cero. */
let state;
function freshState() {
  state = { memberships: [], planEntitlements: [], entitlements: [], grants: [] };
  globalThis.__entPrisma = globalThis.__entPrisma ?? {
    membership: {
      findMany: async ({ where }) =>
        state.memberships.filter(
          (row) => row.customerId === where.customerId && row.status === where.status,
        ),
    },
    planEntitlement: {
      findMany: async ({ where }) =>
        state.planEntitlements.filter((row) => where.planKey.in.includes(row.planKey)),
      upsert: async ({ create }) => {
        if (!state.planEntitlements.some((r) => r.planKey === create.planKey && r.entitlementKey === create.entitlementKey)) {
          state.planEntitlements.push({ ...create });
        }
        return create;
      },
    },
    entitlementGrant: {
      findMany: async ({ where }) =>
        (state.grants ?? []).filter((g) => g.customerId === where.customerId),
    },
    entitlement: {
      upsert: async ({ create }) => {
        if (!state.entitlements.some((r) => r.key === create.key)) state.entitlements.push({ ...create });
        return create;
      },
    },
  };
  return state;
}

// La beta abierta nace encendida por defecto (postura de producto); esta
// suite la fija apagada y solo la enciende en sus propias pruebas.
process.env.FEATURE_DK_OPEN_BETA = "false";

freshState(); // la base falsa debe existir antes de importar el servicio
const { ENTITLEMENT_KEYS, canAccess, listEntitlements, openBetaEnabled, seedEntitlementCatalog } = await import("../lib/entitlements.ts");

const mapaTitan = (state) =>
  state.planEntitlements.push(
    { planKey: "TITAN_ANUAL", entitlementKey: "COMMUNITY_ACCESS" },
    { planKey: "TITAN_ANUAL", entitlementKey: "ACADEMIA_ACCESS" },
  );

test("sin Membership no hay capacidades", async () => {
  freshState();
  assert.deepEqual(await listEntitlements("nadie"), []);
  assert.equal(await canAccess("nadie", "COMMUNITY_ACCESS"), false);
});

test("Membership ACTIVE con TITAN_ANUAL abre las claves mapeadas en PlanEntitlement", async () => {
  const state = freshState();
  mapaTitan(state);
  state.memberships.push({ customerId: "u1", plan: "TITAN_ANUAL", status: "ACTIVE", endsAt: future() });

  assert.equal(await canAccess("u1", "COMMUNITY_ACCESS"), true);
  assert.equal(await canAccess("u1", "ACADEMIA_ACCESS"), true);
  assert.equal(await canAccess("u1", "JOURNAL_PRIVATE"), false);
  assert.deepEqual(await listEntitlements("u1"), ["COMMUNITY_ACCESS", "ACADEMIA_ACCESS"]);
});

test("una membresía ACTIVE vencida (EXPIRED) no abre nada", async () => {
  const state = freshState();
  mapaTitan(state);
  state.memberships.push({ customerId: "u1", plan: "TITAN_ANUAL", status: "ACTIVE", endsAt: past() });

  assert.equal(await canAccess("u1", "COMMUNITY_ACCESS"), false);
  assert.deepEqual(await listEntitlements("u1"), []);
});

test("PENDING y CANCELED tampoco abren nada", async () => {
  const state = freshState();
  mapaTitan(state);
  state.memberships.push(
    { customerId: "u-pendiente", plan: "TITAN_ANUAL", status: "PENDING", endsAt: null },
    { customerId: "u-cancelada", plan: "TITAN_ANUAL", status: "CANCELED", endsAt: future() },
  );

  assert.equal(await canAccess("u-pendiente", "COMMUNITY_ACCESS"), false);
  assert.equal(await canAccess("u-cancelada", "COMMUNITY_ACCESS"), false);
});

test("manda PlanEntitlement: sin fila de mapeo el plan no concede, con fila sí", async () => {
  const state = freshState();
  state.memberships.push({ customerId: "u1", plan: "PLAN_NUEVO", status: "ACTIVE", endsAt: future() });

  assert.equal(await canAccess("u1", "COMMUNITY_ACCESS"), false);

  state.planEntitlements.push({ planKey: "PLAN_NUEVO", entitlementKey: "COMMUNITY_ACCESS" });
  assert.equal(await canAccess("u1", "COMMUNITY_ACCESS"), true);
});

test("el plan real guardado en Membership (camino-completo) también abre con su mapeo", async () => {
  const state = freshState();
  state.planEntitlements.push({ planKey: "camino-completo", entitlementKey: "COMMUNITY_ACCESS" });
  state.memberships.push({ customerId: "u1", plan: "camino-completo", status: "ACTIVE", endsAt: future() });

  assert.equal(await canAccess("u1", "COMMUNITY_ACCESS"), true);
});

test("una clave fuera del catálogo nunca se concede", async () => {
  const state = freshState();
  mapaTitan(state);
  state.memberships.push({ customerId: "u1", plan: "TITAN_ANUAL", status: "ACTIVE", endsAt: future() });

  assert.equal(await canAccess("u1", "CLAVE_INVENTADA"), false);
  assert.equal(await canAccess("", "COMMUNITY_ACCESS"), false);
});

test("seedEntitlementCatalog siembra el catálogo y ambos planes anuales, idempotente", async () => {
  const state = freshState();

  await seedEntitlementCatalog(globalThis.__entPrisma);
  await seedEntitlementCatalog(globalThis.__entPrisma);

  assert.deepEqual(
    state.entitlements.map((row) => row.key),
    ["COMMUNITY_ACCESS", "ACADEMIA_ACCESS", "COZY_MEMORY", "JOURNAL_PRIVATE"],
  );
  // TITAN_ANUAL y camino-completo × 4 claves, sin duplicados al resembrar.
  assert.equal(state.planEntitlements.length, 8);
  assert.ok(state.planEntitlements.every((row) => row.planKey === "TITAN_ANUAL" || row.planKey === "camino-completo"));
});

/* ------------------------- modo beta abierta ------------------------- */

async function conOpenBeta(valor, fn) {
  const previo = process.env.FEATURE_DK_OPEN_BETA;
  if (valor === undefined) delete process.env.FEATURE_DK_OPEN_BETA;
  else process.env.FEATURE_DK_OPEN_BETA = valor;
  try {
    return await fn();
  } finally {
    if (previo === undefined) delete process.env.FEATURE_DK_OPEN_BETA;
    else process.env.FEATURE_DK_OPEN_BETA = previo;
  }
}

test("beta abierta: con el flag, cualquier Customer con sesión tiene el catálogo completo sin membresía ni grants", async () => {
  freshState(); // ni membresías ni grants
  await conOpenBeta("true", async () => {
    assert.equal(openBetaEnabled(), true);
    assert.deepEqual(await listEntitlements("cualquiera"), [...ENTITLEMENT_KEYS]);
    for (const key of ENTITLEMENT_KEYS) {
      assert.equal(await canAccess("cualquiera", key), true, key);
    }
    // Sin identidad no hay acceso, ni con el flag encendido.
    assert.equal(await canAccess("", "COMMUNITY_ACCESS"), false);
    assert.deepEqual(await listEntitlements(""), []);
  });
});

test("beta abierta: solo un false explícito la apaga; sin variable o con valor inválido manda el default (encendida)", async () => {
  freshState();
  await conOpenBeta("false", async () => {
    assert.equal(openBetaEnabled(), false);
    assert.equal(await canAccess("cualquiera", "COMMUNITY_ACCESS"), false);
    assert.equal(await canAccess("cualquiera", "JOURNAL_PRIVATE"), false);
  });
  // Default de producto: sin variable, la beta está activa.
  await conOpenBeta(undefined, async () => {
    assert.equal(openBetaEnabled(), true);
    assert.equal(await canAccess("cualquiera", "COMMUNITY_ACCESS"), true);
  });
  await conOpenBeta("1", async () => {
    assert.equal(openBetaEnabled(), true);
  });
});

test("beta abierta: nunca concede claves fuera del catálogo (ADMIN_MODERATE sigue siendo de staff)", async () => {
  freshState();
  await conOpenBeta("true", async () => {
    assert.equal(await canAccess("cualquiera", "ADMIN_MODERATE"), false);
    assert.ok(!ENTITLEMENT_KEYS.includes("ADMIN_MODERATE"));
  });
});
