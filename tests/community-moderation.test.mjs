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

const {
  appealContent,
  blockMember,
  decideContent,
  listBlockedMembers,
  listModerationQueue,
  reportContent,
  resolveAppeal,
  unblockMember,
} = await import("../lib/community/moderation.ts");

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

test("tres reportes de personas distintas ya NO ocultan el contenido: decide una persona", async () => {
  const db = world();

  for (const reporter of ["c1", "c3", "c4"]) {
    const result = await reportContent(
      { reporterId: reporter, targetType: "POST", targetId: "p1", reason: "HARASSMENT", details: "insulto" },
      db,
    );
    assert.equal(result.ok, true);
    assert.equal(result.data.hidden, false, "reportar nunca oculta por sí solo");
  }

  const post = db.__tables.posts.find((row) => row.id === "p1");
  assert.equal(post.status, "PUBLISHED", "el contador de reportes no cambia la visibilidad");
  assert.equal(db.__tables.reports.length, 3);
  assert.equal(db.__tables.notifications.length, 0, "sin decisión humana no hay aviso de moderación");
});

test("la decisión humana registra quién, cuándo, motivo y cierra los reportes", async () => {
  const db = world();
  await reportContent({ reporterId: "c1", targetType: "POST", targetId: "p1", reason: "SPAM" }, db);
  await reportContent({ reporterId: "c3", targetType: "POST", targetId: "p1", reason: "SPAM" }, db);

  const decided = await decideContent(
    {
      targetType: "POST",
      targetId: "p1",
      decision: "HIDDEN",
      reason: "Datos personales de un tercero",
      decidedBy: "mod-1",
    },
    db,
  );
  assert.equal(decided.ok, true);
  assert.equal(decided.data.status, "HIDDEN");

  const post = db.__tables.posts.find((row) => row.id === "p1");
  assert.equal(post.status, "HIDDEN");
  assert.equal(post.moderationReason, "Datos personales de un tercero");
  assert.equal(post.moderatedBy, "mod-1");
  assert.ok(post.moderatedAt instanceof Date);

  assert.equal(db.__tables.reports.every((report) => report.status === "RESOLVED"), true);
  assert.equal(db.__tables.reports[0].resolvedBy, "mod-1");
});

test("una decisión sin motivo se rechaza: moderar exige explicar por qué", async () => {
  const db = world();
  const result = await decideContent(
    { targetType: "POST", targetId: "p1", decision: "HIDDEN", reason: "   ", decidedBy: "mod-1" },
    db,
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, "REASON_REQUIRED");
  assert.equal(db.__tables.posts.find((row) => row.id === "p1").status, "PUBLISHED");
});

test("solo la autora apela, solo dentro del plazo y una sola vez", async () => {
  const db = world();
  await decideContent(
    { targetType: "POST", targetId: "p1", decision: "PENDING", reason: "Revisar enlaces", decidedBy: "mod-1" },
    db,
  );

  const stranger = await appealContent({ targetType: "POST", targetId: "p1", customerId: "c1" }, db);
  assert.equal(stranger.ok, false);
  assert.equal(stranger.code, "FORBIDDEN");

  const appeal = await appealContent(
    { targetType: "POST", targetId: "p1", customerId: "c2", message: "Era el enlace de mi clase" },
    db,
  );
  assert.equal(appeal.ok, true);
  assert.equal(appeal.data.appealStatus, "REQUESTED");
  assert.equal(db.__tables.posts.find((row) => row.id === "p1").appealStatus, "REQUESTED");

  const again = await appealContent({ targetType: "POST", targetId: "p1", customerId: "c2" }, db);
  assert.equal(again.ok, false);
  assert.equal(again.code, "APPEAL_PENDING");
});

test("una apelación vencida (más de 15 días) no se acepta", async () => {
  const db = world();
  db.__tables.posts.find((row) => row.id === "p1").moderatedAt = new Date(Date.now() - 40 * 86_400_000);
  db.__tables.posts.find((row) => row.id === "p1").status = "HIDDEN";

  const late = await appealContent({ targetType: "POST", targetId: "p1", customerId: "c2" }, db);
  assert.equal(late.ok, false);
  assert.equal(late.code, "APPEAL_WINDOW_CLOSED");
});

test("una apelación estimada devuelve el contenido a PUBLISHED", async () => {
  const db = world();
  await decideContent(
    { targetType: "POST", targetId: "p1", decision: "HIDDEN", reason: "Spam", decidedBy: "mod-1" },
    db,
  );
  await appealContent({ targetType: "POST", targetId: "p1", customerId: "c2" }, db);

  const resolved = await resolveAppeal(
    { targetType: "POST", targetId: "p1", outcome: "OVERTURNED", decidedBy: "mod-2", reason: "No era spam" },
    db,
  );
  assert.equal(resolved.ok, true);
  assert.equal(resolved.data.status, "PUBLISHED");
  const post = db.__tables.posts.find((row) => row.id === "p1");
  assert.equal(post.status, "PUBLISHED");
  assert.equal(post.appealStatus, "OVERTURNED");
});

test("la cola de moderación reúne pendientes, ocultos y apelaciones", async () => {
  const db = world();
  await decideContent(
    { targetType: "POST", targetId: "p1", decision: "PENDING", reason: "Enlaces repetidos", decidedBy: "auto" },
    db,
  );
  await decideContent(
    { targetType: "COMMENT", targetId: "cm1", decision: "HIDDEN", reason: "Insulto", decidedBy: "mod-1" },
    db,
  );

  const queue = await listModerationQueue({ limit: 10 }, db);
  assert.equal(queue.length, 2);
  const post = queue.find((item) => item.targetType === "POST");
  assert.equal(post.status, "PENDING");
  assert.equal(post.moderationReason, "Enlaces repetidos");
  assert.equal(queue.find((item) => item.targetType === "COMMENT").status, "HIDDEN");
});

test("los comentarios se reportan igual y reportar a una persona no la esconde", async () => {
  const db = world();

  for (const reporter of ["c1", "c3", "c4"]) {
    await reportContent({ reporterId: reporter, targetType: "COMMENT", targetId: "cm1", reason: "INAPPROPRIATE" }, db);
  }
  assert.equal(db.__tables.comments.find((row) => row.id === "cm1").status, "PUBLISHED");
  assert.equal(db.__tables.reports.length, 3);

  const memberReport = await reportContent(
    { reporterId: "c1", targetType: "MEMBER", targetId: "c2", reason: "HARASSMENT" },
    db,
  );
  assert.equal(memberReport.ok, true);
  assert.equal(memberReport.data.hidden, false);
  assert.equal(db.__tables.customers.find((row) => row.id === "c2").status, undefined);
});

/* ------------------------- PR E: cola completa ------------------------- */

test("PR E: la cola incluye contenido publicado pero reportado (REPORTED)", async () => {
  const db = world();
  const reported = await reportContent(
    { reporterId: "c1", targetType: "POST", targetId: "p1", reason: "SPAM", details: "Enlaces repetidos" },
    db,
  );
  assert.equal(reported.ok, true);

  const queue = await listModerationQueue({ limit: 10 }, db);
  const item = queue.find((entry) => entry.targetType === "POST" && entry.targetId === "p1");
  assert.ok(item, "el post publicado y reportado debe aparecer en la cola");
  assert.equal(item.status, "PUBLISHED");
  assert.equal(item.openReports, 1);
});

test("PR E: un retirado con apelación abierta se muestra REMOVED, no publicado", async () => {
  const db = world();
  await decideContent(
    { targetType: "POST", targetId: "p1", decision: "REMOVED", reason: "Datos personales expuestos", decidedBy: "ADMIN-1" },
    db,
  );
  const appealed = await appealContent({ targetType: "POST", targetId: "p1", customerId: "c2", message: "Ya lo quité" }, db);
  assert.equal(appealed.ok, true);

  const queue = await listModerationQueue({ limit: 10 }, db);
  const item = queue.find((entry) => entry.targetType === "POST");
  assert.ok(item);
  assert.equal(item.status, "REMOVED");
  assert.equal(item.appealStatus, "REQUESTED");
});
