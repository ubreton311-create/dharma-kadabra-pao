import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createCommunityDb } from "./helpers/community-fake-db.mjs";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../prisma" || specifier === "./prisma") {
      return { url: "data:text/javascript,export const prisma = {};", shortCircuit: true };
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { createGroup, getGroup, getGroupByKey, isValidSlug, joinGroup, leaveGroup, listGroups, requireGroup, slugify } =
  await import("../lib/community/groups.ts");

const now = new Date("2027-03-01T12:00:00Z");

const world = () =>
  createCommunityDb({
    now,
    customers: [
      { id: "c1", name: "Ana", memberProfile: null },
      { id: "c2", name: "Elena", memberProfile: null },
      { id: "c3", name: "Marta", memberProfile: null },
    ],
    groups: [
      { id: "g1", slug: "lunas", name: "Lunas", visibility: "MEMBERS", createdById: "c2", memberCount: 1 },
      { id: "g2", slug: "abierto", name: "Abierto", visibility: "PUBLIC", createdById: "c2", memberCount: 0 },
      { id: "g3", slug: "secreto", name: "Secreto", visibility: "PRIVATE", createdById: "c2", memberCount: 1 },
    ],
    memberships: [
      { groupId: "g1", customerId: "c2", role: "MODERATOR" },
      { groupId: "g3", customerId: "c2", role: "MODERATOR" },
    ],
  });

/* --------------------------------- slug ---------------------------------- */

test("el slug quita acentos, espacios y símbolos", () => {
  assert.equal(slugify("Lunas Nuevas ✦"), "lunas-nuevas");
  assert.equal(slugify("Círculo de Ánimas"), "circulo-de-animas");
  assert.equal(slugify("  ---  "), "");
  assert.equal(slugify("a".repeat(80)).length, 48);
});

test("un slug válido tiene entre 3 y 48 caracteres alfanuméricos con guiones simples", () => {
  assert.equal(isValidSlug("lunas-nuevas"), true);
  assert.equal(isValidSlug("ab"), false);
  assert.equal(isValidSlug("con espacio"), false);
  assert.equal(isValidSlug("-guion"), false);
  assert.equal(isValidSlug("doble--guion"), false);
});

/* -------------------------------- crear ---------------------------------- */

test("crear un grupo valida nombre, descripción y dirección repetida", async () => {
  const db = world();

  assert.equal((await createGroup({ creatorId: "c1", name: "ab" }, db)).code, "INVALID_NAME");
  assert.equal((await createGroup({ creatorId: "c1", name: "Lunas" }, db)).code, "SLUG_TAKEN");
  assert.equal(
    (await createGroup({ creatorId: "c1", name: "Grupo", description: "x".repeat(401) }, db)).code,
    "INVALID_DESCRIPTION",
  );
});

test("quien crea el grupo queda dentro como moderadora", async () => {
  const db = world();
  const result = await createGroup({ creatorId: "c1", name: "Círculo de Ánimas", description: "Para recordar" }, db);

  assert.equal(result.ok, true);
  assert.equal(result.data.slug, "circulo-de-animas");
  assert.equal(result.data.memberCount, 1);
  assert.equal(result.data.isMember, true);
  assert.equal(result.data.isOwner, true);

  const membership = db.__tables.memberships.find((row) => row.groupId === result.data.id && row.customerId === "c1");
  assert.equal(membership.role, "MODERATOR");
});

/* --------------------------------- leer ---------------------------------- */

test("un grupo privado ajeno se comporta como inexistente", async () => {
  const db = world();
  assert.equal((await getGroup({ slug: "secreto" }, "c1", db)).status, 404);
  assert.equal((await getGroup({ id: "g3" }, "c1", db)).status, 404);
  assert.equal((await getGroup({ slug: "secreto" }, "c2", db)).ok, true);
});

test("el listado esconde los privados ajenos y muestra los propios", async () => {
  const db = world();
  const forOther = await listGroups("c1", db);
  assert.deepEqual(forOther.map((group) => group.slug), ["abierto", "lunas"]);

  db.__tables.memberships.push({ id: "m-x", groupId: "g3", customerId: "c1", role: "MEMBER", joinedAt: now });
  const forMember = await listGroups("c1", db);
  assert.deepEqual(forMember.map((group) => group.slug), ["abierto", "lunas", "secreto"]);
});

test("el grupo se puede pedir por slug o por id", async () => {
  const db = world();
  assert.equal((await getGroupByKey("lunas", "c1", db)).data.id, "g1");
  assert.equal((await getGroupByKey("g1", "c1", db)).data.id, "g1");
  assert.equal((await getGroupByKey("no-existe", "c1", db)).status, 404);
});

test("leer el feed de un grupo `MEMBERS` exige unirse antes", async () => {
  const db = world();
  const denied = await requireGroup("g1", "c1", db);
  assert.equal(denied.ok, false);
  assert.equal(denied.status, 403);
  assert.equal(denied.code, "JOIN_REQUIRED");

  const allowed = await requireGroup("g1", "c2", db);
  assert.equal(allowed.ok, true);
});

/* --------------------------------- unirse -------------------------------- */

test("un grupo privado no se puede unir sin invitación", async () => {
  const db = world();
  const result = await joinGroup({ groupId: "g3", customerId: "c1" }, db);
  assert.equal(result.status, 403);
  assert.equal(result.code, "GROUP_PRIVATE");
});

test("unirse suma una sola vez y avisa a quien creó el grupo", async () => {
  const db = world();

  const first = await joinGroup({ groupId: "g1", customerId: "c1" }, db);
  assert.deepEqual(first.data, { joined: true, alreadyMember: false, memberCount: 2 });

  const again = await joinGroup({ groupId: "g1", customerId: "c1" }, db);
  assert.deepEqual(again.data, { joined: true, alreadyMember: true, memberCount: 2 });
  assert.equal(db.__tables.memberships.filter((row) => row.groupId === "g1").length, 2);

  const notices = db.__tables.notifications;
  assert.equal(notices.length, 1, "el segundo intento no vuelve a avisar");
  assert.equal(notices[0].customerId, "c2");
  assert.equal(notices[0].type, "GROUP_JOIN");
});

test("unirse al propio grupo no genera aviso de sí misma", async () => {
  const db = world();
  await joinGroup({ groupId: "g1", customerId: "c2" }, db);
  assert.equal(db.__tables.notifications.length, 0);
});

test("quien creó el grupo no puede salir; las demás sí", async () => {
  const db = world();

  const owner = await leaveGroup({ groupId: "g1", customerId: "c2" }, db);
  assert.equal(owner.status, 409);
  assert.equal(owner.code, "OWNER_CANNOT_LEAVE");

  await joinGroup({ groupId: "g1", customerId: "c1" }, db);
  const left = await leaveGroup({ groupId: "g1", customerId: "c1" }, db);
  assert.deepEqual(left.data, { joined: false, memberCount: 1 });

  // Salir dos veces no rompe el contador.
  const twice = await leaveGroup({ groupId: "g1", customerId: "c1" }, db);
  assert.deepEqual(twice.data, { joined: false, memberCount: 1 });
});
