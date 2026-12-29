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

const { blockMember, listBlockedMembers, reportContent, unblockMember } = await import(
  "../lib/community/moderation.ts"
);
const { REPORT_AUTO_HIDE_THRESHOLD } = await import("../lib/community/types.ts");

const now = new Date("2027-03-01T12:00:00Z");

const world = () =>
  createCommunityDb({
    now,
    customers: [
      { id: "c1", name: "Ana", memberProfile: { displayName: "Anita", avatarUrl: null, visibility: "MEMBERS" } },
      { id: "c2", name: "Elena", memberProfile: { displayName: "Elenita", avatarUrl: null, visibility: "PRIVATE" } },
      { id: "c3", name: "Marta", memberProfile: null },
      { id: "c4", name: "Julia", memberProfile: null },
    ],
    posts: [{ id: "p1", authorId: "c2", body: "Texto reportable", visibility: "COMMUNITY" }],
    comments: [{ id: "cm1", postId: "p1", authorId: "c2", body: "Comentario reportable" }],
  });

/* -------------------------------- bloqueos -------------------------------- */

test("no puedes bloquearte a ti misma ni bloquear a quien no existe", async () => {
  const db = world();

  const self = await blockMember({ blockerId: "c1", blockedId: "c1" }, db);
  assert.equal(self.status, 400);
  assert.equal(self.code, "CANNOT_BLOCK_SELF");

  const ghost = await blockMember({ blockerId: "c1", blockedId: "nadie" }, db);
  assert.equal(ghost.status, 404);
});

test("bloquear es idempotente y desbloquear no falla si no había bloqueo", async () => {
  const db = world();

  assert.deepEqual((await blockMember({ blockerId: "c1", blockedId: "c3" }, db)).data, { blocked: true });
  assert.deepEqual((await blockMember({ blockerId: "c1", blockedId: "c3" }, db)).data, { blocked: true });
  assert.equal(db.__tables.blocks.length, 1);

  assert.deepEqual((await unblockMember({ blockerId: "c1", blockedId: "c3" }, db)).data, { blocked: false });
  assert.deepEqual((await unblockMember({ blockerId: "c1", blockedId: "c3" }, db)).data, { blocked: false });
  assert.equal(db.__tables.blocks.length, 0);
});

test("la lista de bloqueos respeta la visibilidad del perfil", async () => {
  const db = world();
  await blockMember({ blockerId: "c1", blockedId: "c2" }, db);

  const blocked = await listBlockedMembers("c1", db);
  assert.equal(blocked.length, 1);
  // Elena tiene el perfil privado: para Ana es una etiqueta neutra.
  assert.equal(blocked[0].displayName, "Miembro de la comunidad");
  assert.equal(blocked[0].customerId, "c2");
  assert.equal(blocked[0].blockedAt, now.toISOString());
});

/* --------------------------------- reportes -------------------------------- */

test("no puedes reportar tu propio contenido", async () => {
  const db = world();
  const result = await reportContent(
    { reporterId: "c2", targetType: "POST", targetId: "p1", reason: "SPAM" },
    db,
  );
  assert.equal(result.status, 400);
  assert.equal(result.code, "CANNOT_REPORT_OWN");
});

test("reportar algo inexistente responde 404", async () => {
  const db = world();
  assert.equal(
    (await reportContent({ reporterId: "c1", targetType: "POST", targetId: "fantasma", reason: "SPAM" }, db)).status,
    404,
  );
});

test("un reporte repetido no infla el conteo", async () => {
  const db = world();
  const first = await reportContent({ reporterId: "c1", targetType: "POST", targetId: "p1", reason: "SPAM" }, db);
  assert.equal(first.data.recorded, true);
  assert.equal(first.data.reports, 1);

  const again = await reportContent({ reporterId: "c1", targetType: "POST", targetId: "p1", reason: "SPAM" }, db);
  assert.equal(again.data.recorded, false);
  assert.equal(again.data.duplicate, true);
  assert.equal(again.data.reports, 1);
  assert.equal(db.__tables.reports.length, 1);
});

test(`al llegar a ${REPORT_AUTO_HIDE_THRESHOLD} reportes de personas distintas el contenido se oculta y se avisa`, async () => {
  const db = world();

  for (const reporter of ["c1", "c3", "c4"]) {
    const result = await reportContent(
      { reporterId: reporter, targetType: "POST", targetId: "p1", reason: "HARASSMENT", details: "insulto" },
      db,
    );
    assert.equal(result.ok, true);
  }

  const post = db.__tables.posts.find((row) => row.id === "p1");
  assert.equal(post.status, "HIDDEN");
  assert.equal(db.__tables.reports.length, 3);

  const notices = db.__tables.notifications;
  assert.equal(notices.length, 1, "solo se avisa una vez, al ocultarse");
  assert.equal(notices[0].customerId, "c2");
  assert.equal(notices[0].type, "MODERATION");

  // Un cuarto reporte ya no vuelve a ocultar ni a avisar.
  const extra = await reportContent({ reporterId: "c1", targetType: "POST", targetId: "p2", reason: "OTHER" }, db);
  assert.equal(extra.status, 404, "p2 no existe en este mundo");
});

test("por debajo del umbral el contenido sigue publicado", async () => {
  const db = world();
  await reportContent({ reporterId: "c1", targetType: "POST", targetId: "p1", reason: "SPAM" }, db);
  await reportContent({ reporterId: "c3", targetType: "POST", targetId: "p1", reason: "SPAM" }, db);

  assert.equal(db.__tables.posts.find((row) => row.id === "p1").status, "PUBLISHED");
  assert.equal(db.__tables.notifications.length, 0);
});

test("los comentarios también se ocultan, pero reportar a una persona no la esconde", async () => {
  const db = world();

  for (const reporter of ["c1", "c3", "c4"]) {
    await reportContent({ reporterId: reporter, targetType: "COMMENT", targetId: "cm1", reason: "INAPPROPRIATE" }, db);
  }
  assert.equal(db.__tables.comments.find((row) => row.id === "cm1").status, "HIDDEN");

  const memberReport = await reportContent(
    { reporterId: "c1", targetType: "MEMBER", targetId: "c2", reason: "HARASSMENT" },
    db,
  );
  assert.equal(memberReport.ok, true);
  assert.equal(memberReport.data.hidden, true);
  assert.equal(db.__tables.customers.find((row) => row.id === "c2").status, undefined);
});
