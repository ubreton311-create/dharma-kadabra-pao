import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// `page-guard-plan.ts` es puro: solo importa el tipo de `access.ts`, que el
// intérprete de tipos de Node borra al cargar. No hace falta base ni sesión.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { planCommunityGuard } = await import("../lib/community/page-guard-plan.ts");

const CALLBACK = "/mi-cuenta/comunidad/grupos";

/* ------------------------- flag apagado ---------------------------------- */

test("flag apagado · las rutas internas vuelven al hub", () => {
  assert.deepEqual(planCommunityGuard({ kind: "feature-off" }, { callbackUrl: CALLBACK }), {
    action: "redirect-hub",
  });
});

test("flag apagado · la puerta del menú pinta la tarjeta, no rebota", () => {
  assert.deepEqual(
    planCommunityGuard({ kind: "feature-off" }, { callbackUrl: CALLBACK, onFeatureOff: "closed-card" }),
    { action: "closed-card" },
  );
});

/* --------------------------- sin sesión ---------------------------------- */

test("sin sesión · manda a entrar conservando el destino", () => {
  assert.deepEqual(planCommunityGuard({ kind: "anonymous" }, { callbackUrl: CALLBACK }), {
    action: "sign-in",
    callbackUrl: CALLBACK,
  });
});

test("sin sesión · no importa el modo de flag: primero se entra", () => {
  assert.deepEqual(
    planCommunityGuard({ kind: "anonymous" }, { callbackUrl: CALLBACK, onFeatureOff: "closed-card" }),
    { action: "sign-in", callbackUrl: CALLBACK },
  );
});

/* ------------------------- sin membresía / ok ---------------------------- */

test("sin membresía vigente · la página invita, no redirige", () => {
  assert.deepEqual(planCommunityGuard({ kind: "no-membership" }, { callbackUrl: CALLBACK }), {
    action: "no-membership",
  });
});

test("con membresía · abre el feed con la identidad de la clienta", () => {
  assert.deepEqual(
    planCommunityGuard(
      { kind: "ok", customerId: "cust_1", displayName: "Ana" },
      { callbackUrl: CALLBACK, onFeatureOff: "closed-card" },
    ),
    { action: "open", customerId: "cust_1", displayName: "Ana" },
  );
});
