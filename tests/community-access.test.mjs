import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// `access.ts` arrastra entitlements → prisma. Aquí no hace falta base: la
// guardia recibe sus dependencias inyectadas y probamos la decisión, no SQL.
const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

registerHooks({
  resolve(specifier, context, next) {
    // `lib/rbac.ts` arrastra NextAuth y cookies; aquí la sesión siempre se
    // inyecta, así que se sustituye el módulo completo.
    if (specifier === "../rbac" || specifier.endsWith("/lib/rbac")) {
      return asModule("export const getCustomerPrincipal = async () => null;");
    }
    // `access.ts` consulta el estado de la cookie para distinguir SESSION_EXPIRED.
    // En los tests la sesión siempre se inyecta por `getSessionState`.
    if (specifier === "next/headers") {
      return asModule("export const cookies = async () => ({ get: () => undefined });");
    }
    if (specifier === "../prisma" || specifier === "./prisma") {
      return { url: "data:text/javascript,export const prisma = {};", shortCircuit: true };
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { COMMUNITY_DENIALS, communityFeatureEnabled, communityGate, communityPageAccess } = await import(
  "../lib/community/access.ts"
);

/* ------------------------------ flag ------------------------------------- */

test("el flag nace apagado: sin variables no hay comunidad", () => {
  assert.equal(communityFeatureEnabled({}), false);
  assert.equal(communityFeatureEnabled({ FEATURE_DK_COMMUNITY: "" }), false);
  assert.equal(communityFeatureEnabled({ FEATURE_DK_COMMUNITY: "   " }), false);
});

test("el parser es estricto: solo `true` enciende el flag", () => {
  assert.equal(communityFeatureEnabled({ FEATURE_DK_COMMUNITY: "true" }), true);
  assert.equal(communityFeatureEnabled({ FEATURE_DK_COMMUNITY: " TRUE " }), true);
  assert.equal(communityFeatureEnabled({ FEATURE_DK_COMMUNITY: "false" }), false);
  // Lo que antes encendía (`1`) ya no vale: un typo no abre la comunidad.
  assert.equal(communityFeatureEnabled({ FEATURE_DK_COMMUNITY: "1" }), false);
  assert.equal(communityFeatureEnabled({ FEATURE_DK_COMMUNITY: "sí" }), false);
});

test("los alias heredados siguen leyéndose para no apagar la Fase 1 en el cambio", () => {
  assert.equal(communityFeatureEnabled({ NEXT_PUBLIC_FEATURE_DK_COMMUNITY: "1" }), true);
  assert.equal(communityFeatureEnabled({ NEXT_PUBLIC_FEATURE_DK_COMMUNITY: "0" }), false);
  // La variable nueva manda sobre el alias.
  assert.equal(
    communityFeatureEnabled({ FEATURE_DK_COMMUNITY: "false", NEXT_PUBLIC_FEATURE_DK_COMMUNITY: "1" }),
    false,
  );
});

/* --------------------------- guardia de API ------------------------------ */

test("con el flag apagado la API responde 403 y ni siquiera mira la sesión", async () => {
  let askedSession = false;
  const gate = await communityGate({
    featureEnabled: () => false,
    getPrincipal: async () => {
      askedSession = true;
      return { id: "c1" };
    },
  });

  assert.equal(askedSession, false);
  assert.deepEqual(gate, { ok: false, ...COMMUNITY_DENIALS.FEATURE_DISABLED, code: "FEATURE_DISABLED" });
  assert.equal(gate.status, 403);
});

test("sin sesión de clienta la API responde 401 SESSION_REQUIRED", async () => {
  const gate = await communityGate({
    featureEnabled: () => true,
    getPrincipal: async () => null,
    getSessionState: async () => ({ status: "none" }),
  });
  assert.equal(gate.ok, false);
  assert.equal(gate.status, 401);
  assert.equal(gate.code, "SESSION_REQUIRED");
});

test("con la cookie vencida la API distingue SESSION_EXPIRED", async () => {
  const gate = await communityGate({
    featureEnabled: () => true,
    getPrincipal: async () => null,
    getSessionState: async () => ({ status: "expired" }),
  });
  assert.equal(gate.ok, false);
  assert.equal(gate.status, 401);
  assert.equal(gate.code, "SESSION_EXPIRED");
  assert.match(COMMUNITY_DENIALS.SESSION_EXPIRED.error, /sesión venció/i);
});

test("con sesión pero sin COMMUNITY_ACCESS responde 403 MEMBERSHIP_REQUIRED", async () => {
  const gate = await communityGate({
    featureEnabled: () => true,
    getPrincipal: async () => ({ id: "c1" }),
    hasEntitlement: async () => false,
  });
  assert.equal(gate.ok, false);
  assert.equal(gate.status, 403);
  assert.equal(gate.code, "MEMBERSHIP_REQUIRED");
});

test("con flag, sesión y membresía la guardia abre paso con el id de la clienta", async () => {
  const seen = [];
  const gate = await communityGate({
    featureEnabled: () => true,
    getPrincipal: async () => ({ id: "c1" }),
    hasEntitlement: async (customerId, key) => {
      seen.push([customerId, key]);
      return true;
    },
  });

  assert.deepEqual(gate, { ok: true, customerId: "c1" });
  // La capacidad es exactamente la de Fase 1, no una inventada.
  assert.deepEqual(seen, [["c1", "COMMUNITY_ACCESS"]]);
});

test("un fallo de base al leer la membresía cierra en falso, no en verdadero", async () => {
  const gate = await communityGate({
    featureEnabled: () => true,
    getPrincipal: async () => ({ id: "c1" }),
    hasEntitlement: async () => {
      throw new Error("db caída");
    },
  });
  assert.equal(gate.ok, false);
  assert.equal(gate.code, "MEMBERSHIP_REQUIRED");
});

/* -------------------------- guardia de páginas ---------------------------- */

test("la página distingue flag apagado de falta de membresía", async () => {
  assert.deepEqual(await communityPageAccess({ featureEnabled: () => false }), { kind: "feature-off" });

  assert.deepEqual(
    await communityPageAccess({ featureEnabled: () => true, getSession: async () => null }),
    { kind: "anonymous" },
  );

  assert.deepEqual(
    await communityPageAccess({
      featureEnabled: () => true,
      getSession: async () => ({ id: "c1", name: "Ana" }),
      hasEntitlement: async () => false,
    }),
    { kind: "no-membership" },
  );
});

test("la página con acceso devuelve id y nombre para saludar", async () => {
  const access = await communityPageAccess({
    featureEnabled: () => true,
    getSession: async () => ({ id: "c1", name: "Ana Sofía" }),
    hasEntitlement: async () => true,
  });
  assert.deepEqual(access, { kind: "ok", customerId: "c1", displayName: "Ana Sofía" });
});

test("la página no pregunta por la membresía si no hay sesión", async () => {
  let askedEntitlement = false;
  const access = await communityPageAccess({
    featureEnabled: () => true,
    getSession: async () => null,
    hasEntitlement: async () => {
      askedEntitlement = true;
      return true;
    },
  });
  assert.equal(access.kind, "anonymous");
  assert.equal(askedEntitlement, false);
});
