import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createCommunityDb } from "./helpers/community-fake-db.mjs";

/**
 * Moderación de punta a punta sobre el feed (Apéndice §13).
 *
 * Con `FEATURE_DK_MODERATION=true`:
 * - texto limpio → se publica;
 * - señal blanda (spam, enlaces, insultos, frecuencia, duplicado) → `PENDING`,
 *   visible solo para su autora, con motivo y aviso;
 * - amenaza o datos personales → `HIDDEN` inmediato (sin borrar la fila).
 *
 * Con el flag apagado, todo se publica: el interruptor es una decisión de
 * despliegue, no un cambio de comportamiento escondido.
 */
const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../prisma" || specifier === "./prisma") {
      return asModule("export const prisma = {};");
    }
    if (specifier === "../resend") {
      return asModule("export const sendEmail = async () => ({ ok: true });");
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { addComment, createPost, getPost, listComments } = await import("../lib/community/posts.ts");
const { listFeed } = await import("../lib/community/feed.ts");
const { AUTO_MODERATOR, POST_FREQUENCY_LIMIT } = await import("../lib/community/moderation-policy.ts");

const now = new Date("2027-03-01T12:00:00Z");
const world = () =>
  createCommunityDb({
    now,
    customers: [
      { id: "c1", name: "Ana", email: "ana@correo.com", memberProfile: null },
      { id: "c2", name: "Elena", email: "elena@correo.com", memberProfile: null },
    ],
  });

function withModeration(value) {
  const previous = process.env.FEATURE_DK_MODERATION;
  if (value === undefined) delete process.env.FEATURE_DK_MODERATION;
  else process.env.FEATURE_DK_MODERATION = value;
  return () => {
    if (previous === undefined) delete process.env.FEATURE_DK_MODERATION;
    else process.env.FEATURE_DK_MODERATION = previous;
  };
}

test("con la moderación apagada el filtro no opina: todo se publica", async () => {
  const restore = withModeration(undefined);
  try {
    const db = world();
    const result = await createPost(
      { authorId: "c1", body: "Descuento y promoción en https://tienda.example.com, compra ahora" },
      db,
    );
    assert.equal(result.ok, true);
    assert.equal(result.data.status, "PUBLISHED");
    assert.equal(result.data.pending, false);
    assert.equal(db.__tables.posts[0].moderationReason ?? null, null);
  } finally {
    restore();
  }
});

test("el texto limpio se publica con la moderación encendida", async () => {
  const restore = withModeration("true");
  try {
    const db = world();
    const result = await createPost({ authorId: "c1", body: "Hoy medité veinte minutos y quería compartirlo." }, db);
    assert.equal(result.ok, true);
    assert.equal(result.data.status, "PUBLISHED");
    assert.equal(db.__tables.notifications.length, 0, "sin decisión no hay aviso de moderación");
  } finally {
    restore();
  }
});

test("spam con enlace queda en revisión, solo lo ve su autora y se avisa con motivo", async () => {
  const restore = withModeration("true");
  try {
    const db = world();
    const created = await createPost(
      { authorId: "c1", body: "Promoción exclusiva, código promo DHARMA, compra ahora en https://tienda.example.com" },
      db,
    );

    assert.equal(created.ok, true);
    assert.equal(created.data.status, "PENDING");
    assert.equal(created.data.pending, true);
    assert.match(created.data.moderationReason, /en revisión/i);

    const row = db.__tables.posts[0];
    assert.equal(row.status, "PENDING");
    assert.equal(row.moderatedBy, AUTO_MODERATOR);
    assert.ok(row.moderatedAt instanceof Date);

    // Aviso dentro de la plataforma + correo transaccional encolado.
    assert.equal(db.__tables.notifications.length, 1);
    assert.equal(db.__tables.notifications[0].type, "MODERATION");
    assert.equal(db.__tables.notifications[0].customerId, "c1");
    assert.equal(db.__tables.outbox.length, 1);
    assert.equal(db.__tables.outbox[0].template, "MODERATION_NOTICE");

    // La autora lo sigue viendo; las demás no.
    const ownFeed = await listFeed({ viewerId: "c1" }, db);
    assert.equal(ownFeed.posts.length, 1);
    assert.equal(ownFeed.posts[0].pending, true);

    const otherFeed = await listFeed({ viewerId: "c2" }, db);
    assert.equal(otherFeed.posts.length, 0);

    assert.equal((await getPost(created.data.id, "c1", db)).ok, true);
    const otherView = await getPost(created.data.id, "c2", db);
    assert.equal(otherView.ok, false);
    assert.equal(otherView.status, 404);
  } finally {
    restore();
  }
});

test("una amenaza se oculta de inmediato, sin borrar la publicación", async () => {
  const restore = withModeration("true");
  try {
    const db = world();
    const created = await createPost({ authorId: "c1", body: "Sé dónde vives, te voy a buscar." }, db);

    assert.equal(created.ok, true);
    assert.equal(created.data.status, "HIDDEN");
    assert.equal(created.data.hidden, true);
    assert.match(created.data.moderationReason, /apelar/i);

    const row = db.__tables.posts[0];
    assert.equal(row.status, "HIDDEN");
    assert.equal(row.body.length > 0, true, "la fila se conserva como evidencia");

    const otherFeed = await listFeed({ viewerId: "c2" }, db);
    assert.equal(otherFeed.posts.length, 0);
    const ownFeed = await listFeed({ viewerId: "c1" }, db);
    assert.equal(ownFeed.posts[0].hidden, true);
  } finally {
    restore();
  }
});

test("el duplicado y el exceso de frecuencia quedan en revisión", async () => {
  const restore = withModeration("true");
  try {
    const db = world();
    const first = await createPost({ authorId: "c1", body: "Texto limpio para duplicar" }, db);
    assert.equal(first.data.status, "PUBLISHED");

    const copy = await createPost({ authorId: "c1", body: "Texto limpio para duplicar" }, db);
    assert.equal(copy.data.status, "PENDING");
    assert.match(copy.data.moderationReason, /repetida|revisión/i);

    const db2 = world();
    for (let index = 1; index <= POST_FREQUENCY_LIMIT; index += 1) {
      const result = await createPost({ authorId: "c1", body: `Reflexión número ${index} del día` }, db2);
      assert.equal(result.data.status, "PUBLISHED");
    }
    const overflow = await createPost({ authorId: "c1", body: "Reflexión número extra del día" }, db2);
    assert.equal(overflow.data.status, "PENDING");
    assert.match(overflow.data.moderationReason, /publicaciones seguidas/i);
  } finally {
    restore();
  }
});

test("responder un comentario guarda el parentId y se pinta anidado", async () => {
  const db = world();
  const post = await createPost({ authorId: "c1", body: "¿Alguien tiene un ritual para la luna llena?" }, db);

  const root = await addComment({ postId: post.data.id, authorId: "c2", body: "Yo hago una lista de intenciones." }, db);
  assert.equal(root.ok, true);
  const reply = await addComment(
    { postId: post.data.id, authorId: "c1", body: "Gracias, lo voy a probar.", parentId: root.data.id },
    db,
  );
  assert.equal(reply.ok, true);
  assert.equal(reply.data.parentId, root.data.id);

  const comments = await listComments(post.data.id, "c1", db);
  assert.equal(comments.ok, true);
  assert.equal(comments.data.length, 2);
  assert.equal(comments.data.find((item) => item.id === reply.data.id).parentId, root.data.id);
});

test("un comentario en revisión no suma al contador ni avisa a la autora del post", async () => {
  const restore = withModeration("true");
  try {
    const db = world();
    const post = await createPost({ authorId: "c1", body: "Comparto mi práctica de respiración." }, db);

    const commented = await addComment(
      { postId: post.data.id, authorId: "c2", body: "Sé dónde vives, te voy a buscar." },
      db,
    );
    assert.equal(commented.ok, true);
    assert.equal(commented.data.status, "HIDDEN");
    assert.equal(commented.data.pending, false);

    assert.equal(db.__tables.posts[0].commentCount, 0, "para el resto de la comunidad no existe");

    const visible = await listComments(post.data.id, "c1", db);
    assert.equal(visible.data.length, 0, "la autora del post no lo ve");

    const own = await listComments(post.data.id, "c2", db);
    assert.equal(own.data.length, 1, "su autora sí, con el aviso");
    assert.equal(own.data[0].status, "HIDDEN");

    const postNotice = db.__tables.notifications.find((row) => row.customerId === "c1");
    assert.equal(postNotice, undefined, "no se avisa a la autora del post por contenido oculto");
    assert.ok(db.__tables.notifications.some((row) => row.customerId === "c2" && row.type === "MODERATION"));
  } finally {
    restore();
  }
});
