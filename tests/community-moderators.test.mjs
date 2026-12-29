import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createCommunityDb } from "./helpers/community-fake-db.mjs";

/**
 * Permisos de moderación acotados (Apéndice §3 y §8).
 *
 * Moderar no es administrar: se concede por persona, se revoca sin tocar su
 * cuenta y los límites están declarados en el propio módulo.
 */
const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../prisma" || specifier === "./prisma") {
      return asModule("export const prisma = {};");
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const {
  MODERATOR_FORBIDDEN,
  MODERATOR_PERMISSIONS,
  grantModerator,
  isCommunityModerator,
  listModerators,
  revokeModerator,
} = await import("../lib/community/moderators.ts");

const now = new Date("2027-03-01T12:00:00Z");
const db = () =>
  createCommunityDb({
    now,
    customers: [
      { id: "c1", name: "Ana" },
      { id: "c2", name: "Elena" },
    ],
  });

test("el permiso se concede a una clienta existente y se puede comprobar", async () => {
  const client = db();
  const granted = await grantModerator({ customerId: "c1", grantedBy: "admin-1", reason: "Coordina el grupo" }, client);

  assert.equal(granted.ok, true);
  assert.equal(granted.data.reactivated, false);
  assert.equal(granted.data.moderator.customerId, "c1");
  assert.equal(granted.data.moderator.grantedBy, "admin-1");
  assert.equal(await isCommunityModerator("c1", client), true);
  assert.equal(await isCommunityModerator("c2", client), false);
});

test("conceder dos veces no duplica el permiso", async () => {
  const client = db();
  await grantModerator({ customerId: "c1", grantedBy: "admin-1" }, client);
  const again = await grantModerator({ customerId: "c1", grantedBy: "admin-2" }, client);

  assert.equal(again.ok, true);
  assert.equal(again.data.reactivated, false);
  assert.equal(client.__tables.moderators.length, 1);
  assert.equal(client.__tables.moderators[0].grantedBy, "admin-1", "no se reescribe la concesión original");
});

test("una clienta inexistente no recibe el permiso", async () => {
  const client = db();
  const granted = await grantModerator({ customerId: "c9", grantedBy: "admin-1" }, client);
  assert.equal(granted.ok, false);
  assert.equal(granted.code, "NOT_FOUND");
  assert.equal(client.__tables.moderators.length, 0);
});

test("revocar deja de dar acceso y se puede reactivar sin crear otra fila", async () => {
  const client = db();
  await grantModerator({ customerId: "c1", grantedBy: "admin-1" }, client);

  const revoked = await revokeModerator({ customerId: "c1" }, client);
  assert.equal(revoked.ok, true);
  assert.equal(await isCommunityModerator("c1", client), false);

  const reactivated = await grantModerator({ customerId: "c1", grantedBy: "admin-2" }, client);
  assert.equal(reactivated.ok, true);
  assert.equal(reactivated.data.reactivated, true);
  assert.equal(await isCommunityModerator("c1", client), true);
  assert.equal(client.__tables.moderators.length, 1);
});

test("revocar a quien no era moderadora responde NOT_FOUND", async () => {
  const client = db();
  const result = await revokeModerator({ customerId: "c2" }, client);
  assert.equal(result.ok, false);
  assert.equal(result.code, "NOT_FOUND");
});

test("el listado incluye nombre visible y separa vigentes de revocadas", async () => {
  const client = db();
  await grantModerator({ customerId: "c1", grantedBy: "admin-1" }, client);
  await grantModerator({ customerId: "c2", grantedBy: "admin-1" }, client);
  await revokeModerator({ customerId: "c2" }, client);

  const active = await listModerators({}, client);
  assert.deepEqual(
    active.map((row) => row.displayName),
    ["Ana"],
  );

  const all = await listModerators({ includeRevoked: true }, client);
  assert.equal(all.length, 2);
  assert.ok(all.find((row) => row.customerId === "c2").revokedAt);
});

test("los límites están declarados: lo que puede y lo que no puede hacer una moderadora", () => {
  assert.deepEqual([...MODERATOR_PERMISSIONS], [
    "ver_cola_moderacion",
    "ocultar_contenido",
    "restaurar_contenido",
    "resolver_apelaciones",
  ]);
  assert.ok(MODERATOR_FORBIDDEN.includes("cambiar_planes_o_membresias"));
  assert.ok(MODERATOR_FORBIDDEN.includes("ver_identidad_de_quien_reporta"));
  assert.ok(MODERATOR_FORBIDDEN.includes("conceder_permisos_de_moderacion"));
});
