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
  addComment,
  clearReaction,
  createPost,
  getPost,
  listComments,
  removePost,
  savePost,
  toggleReaction,
  unsavePost,
  updatePost,
} = await import("../lib/community/posts.ts");
const { loadBlockedIds } = await import("../lib/community/feed.ts");

const now = new Date("2027-03-01T12:00:00Z");

const world = () =>
  createCommunityDb({
    now,
    customers: [
      { id: "c1", name: "Ana", memberProfile: { displayName: "Anita", avatarUrl: null, visibility: "MEMBERS" } },
      { id: "c2", name: "Elena", memberProfile: null },
      { id: "c9", name: "Troll", memberProfile: null },
    ],
    groups: [{ id: "g1", slug: "lunas", name: "Lunas", visibility: "MEMBERS", createdById: "c2", memberCount: 2 }],
    memberships: [{ groupId: "g1", customerId: "c1" }],
    posts: [
      { id: "p1", authorId: "c2", body: "Hola comunidad", visibility: "COMMUNITY" },
      { id: "p2", authorId: "c2", body: "Oculto por moderación", visibility: "COMMUNITY", status: "HIDDEN" },
      { id: "p3", authorId: "c1", body: "Retirado", visibility: "COMMUNITY", status: "REMOVED" },
      { id: "p4", authorId: "c9", body: "De bloqueada", visibility: "COMMUNITY" },
    ],
    blocks: [{ blockerId: "c1", blockedId: "c9" }],
  });

/* ------------------------------ publicar --------------------------------- */

test("no se publica vacío ni con más de 2000 caracteres", async () => {
  const db = world();
  assert.equal((await createPost({ authorId: "c1", body: "   " }, db)).status, 400);
  assert.equal((await createPost({ authorId: "c1", body: "x".repeat(2001) }, db)).status, 400);
});

test("publicar en un grupo sin decirlo es inválido y sin pertenecer responde 403", async () => {
  const db = world();
  assert.equal((await createPost({ authorId: "c1", body: "Hola", visibility: "GROUP" }, db)).status, 400);

  const outsider = await createPost(
    { authorId: "c2", body: "Hola", visibility: "GROUP", groupId: "g1" },
    db,
  );
  assert.equal(outsider.ok, false);
  assert.equal(outsider.status, 403);
  assert.equal(outsider.code, "NOT_GROUP_MEMBER");
});

test("una miembro del grupo publica dentro y el post nace con contadores en cero", async () => {
  const db = world();
  const result = await createPost(
    {
      authorId: "c1",
      body: "  Luna nueva esta noche  ",
      visibility: "GROUP",
      groupId: "g1",
      media: [{ url: "https://blob.test/luna.jpg", alt: "luna" }],
    },
    db,
  );

  assert.equal(result.ok, true);
  assert.equal(result.data.body, "Luna nueva esta noche");
  assert.equal(result.data.visibility, "GROUP");
  assert.equal(result.data.group.id, "g1");
  assert.equal(result.data.commentCount, 0);
  assert.equal(result.data.reactionCount, 0);
  assert.equal(result.data.media[0].alt, "luna");
});

test("publicar en la comunidad ignora un groupId suelto", async () => {
  const db = world();
  const result = await createPost({ authorId: "c1", body: "Suelto", groupId: "g1" }, db);
  assert.equal(result.ok, true);
  assert.equal(result.data.visibility, "COMMUNITY");
  assert.equal(result.data.group, null);
});

/* ------------------------------- detalle --------------------------------- */

test("lo oculto solo lo ve su autora; lo retirado no lo ve nadie", async () => {
  const db = world();

  assert.equal((await getPost("p2", "c1", db)).status, 404);

  const own = await getPost("p2", "c2", db);
  assert.equal(own.ok, true);
  assert.equal(own.data.hidden, true);

  assert.equal((await getPost("p3", "c1", db)).status, 404);
});

test("el detalle respeta bloqueos", async () => {
  const db = world();
  assert.equal((await getPost("p4", "c1", db)).status, 404);
});

/* ------------------------------- editar ---------------------------------- */

test("solo la autora edita, y no puede dejar el texto vacío", async () => {
  const db = world();
  assert.equal((await updatePost({ postId: "p1", viewerId: "c1", body: "otro" }, db)).status, 403);
  assert.equal((await updatePost({ postId: "p1", viewerId: "c2", body: "  " }, db)).status, 400);

  const own = await updatePost({ postId: "p1", viewerId: "c2", body: "Hola, editado" }, db);
  assert.equal(own.ok, true);
  assert.equal(own.data.body, "Hola, editado");
});

test("cambiar una publicación a grupo exige pertenencia", async () => {
  const db = world();
  const result = await updatePost({ postId: "p1", viewerId: "c2", visibility: "GROUP", groupId: "g1" }, db);
  assert.equal(result.ok, false);
  assert.equal(result.code, "NOT_GROUP_MEMBER");
});

/* ------------------------------- retirar --------------------------------- */

test("retirar es baja lógica: la fila queda y deja de verse", async () => {
  const db = world();
  assert.equal((await removePost("p1", "c1", db)).status, 403);

  const removed = await removePost("p1", "c2", db);
  assert.equal(removed.ok, true);

  const row = db.__tables.posts.find((post) => post.id === "p1");
  assert.equal(row.status, "REMOVED");
  assert.equal((await getPost("p1", "c2", db)).status, 404);
  assert.equal((await removePost("p1", "c2", db)).status, 404);
});

/* ------------------------------ comentarios ------------------------------ */

test("comentar sube el contador y avisa a la autora del post", async () => {
  const db = world();
  const result = await addComment({ postId: "p1", authorId: "c1", body: "Gracias por compartir" }, db);

  assert.equal(result.ok, true);
  assert.equal(result.data.author.displayName, "Anita");
  assert.equal(db.__tables.posts.find((post) => post.id === "p1").commentCount, 1);

  const notices = db.__tables.notifications;
  assert.equal(notices.length, 1);
  assert.equal(notices[0].customerId, "c2");
  assert.equal(notices[0].actorId, "c1");
  assert.equal(notices[0].type, "COMMENT");
});

test("comentarse a sí misma no genera aviso", async () => {
  const db = world();
  await addComment({ postId: "p1", authorId: "c2", body: "Añado algo" }, db);
  assert.equal(db.__tables.notifications.length, 0);
});

test("no se comenta vacío ni respondiendo a un comentario de otro post", async () => {
  const db = world();
  assert.equal((await addComment({ postId: "p1", authorId: "c1", body: " " }, db)).status, 400);

  const bad = await addComment({ postId: "p1", authorId: "c1", body: "Hola", parentId: "no-existe" }, db);
  assert.equal(bad.status, 400);
  assert.equal(bad.code, "PARENT_NOT_FOUND");
});

test("no se puede comentar lo que no se ve", async () => {
  const db = world();
  assert.equal((await addComment({ postId: "p2", authorId: "c1", body: "Hola" }, db)).status, 404);
});

test("el listado de comentarios oculta a quien bloqueaste", async () => {
  const db = world();
  await addComment({ postId: "p1", authorId: "c1", body: "Visible" }, db);
  await addComment({ postId: "p1", authorId: "c9", body: "De bloqueada" }, db);

  const comments = await listComments("p1", "c1", db);
  assert.equal(comments.ok, true);
  assert.deepEqual(comments.data.map((comment) => comment.body), ["Visible"]);
});

test("los bloqueos se leen en ambas direcciones", async () => {
  const db = world();
  db.__tables.blocks.push({ id: "b2", blockerId: "c2", blockedId: "c1", createdAt: now });
  const ids = await loadBlockedIds(db, "c1");
  assert.deepEqual([...ids].sort(), ["c2", "c9"]);
});

/* ------------------------------- reacciones ------------------------------ */

test("reaccionar suma, repetir la misma retira y cambiar de tipo no mueve el contador", async () => {
  const db = world();

  const first = await toggleReaction({ postId: "p1", customerId: "c1", type: "LOVE" }, db);
  assert.deepEqual(first.data, { active: true, type: "LOVE", count: 1 });
  assert.equal(db.__tables.notifications.length, 1, "avisa a la autora");

  const same = await toggleReaction({ postId: "p1", customerId: "c1", type: "LOVE" }, db);
  assert.deepEqual(same.data, { active: false, type: null, count: 0 });

  const changed = await toggleReaction({ postId: "p1", customerId: "c1", type: "INSIGHT" }, db);
  assert.deepEqual(changed.data, { active: true, type: "INSIGHT", count: 1 });

  // Quitar sin haber puesto nada no rompe nada.
  assert.deepEqual((await clearReaction({ postId: "p1", customerId: "c2" }, db)).data, {
    active: false,
    type: null,
    count: 1,
  });
});

test("no se reacciona a lo oculto ni a lo retirado", async () => {
  const db = world();
  assert.equal((await toggleReaction({ postId: "p2", customerId: "c1", type: "LIKE" }, db)).status, 404);
  assert.equal((await toggleReaction({ postId: "p3", customerId: "c1", type: "LIKE" }, db)).status, 404);
});

/* -------------------------------- guardar -------------------------------- */

test("guardar es idempotente y aparece en lo guardado", async () => {
  const db = world();
  assert.deepEqual((await savePost({ postId: "p1", customerId: "c1" }, db)).data, { saved: true });
  assert.deepEqual((await savePost({ postId: "p1", customerId: "c1" }, db)).data, { saved: true });
  assert.equal(db.__tables.saved.length, 1);

  assert.deepEqual((await unsavePost({ postId: "p1", customerId: "c1" }, db)).data, { saved: false });
  assert.deepEqual((await unsavePost({ postId: "p1", customerId: "c1" }, db)).data, { saved: false });
});

test("no se guarda lo que no se ve", async () => {
  const db = world();
  assert.equal((await savePost({ postId: "p2", customerId: "c1" }, db)).status, 404);
});
