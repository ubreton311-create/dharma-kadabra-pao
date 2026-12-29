import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createCommunityDb } from "./helpers/community-fake-db.mjs";

/**
 * Contrato HTTP de `/api/community/*` (Fase 2 Comunidad 2027).
 *
 * Se ejercitan los `handler.ts` reales con `next/server`, la guardia de acceso
 * y la base sustituidos: lo que se comprueba es el contrato (códigos, cuerpos
 * y la guardia delante de todo), no SQL.
 */
const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") {
      return asModule(
        "export const NextResponse = { json(body, init = {}) { return new Response(JSON.stringify(body), { status: init.status ?? 200, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } }); } };",
      );
    }
    if (specifier.endsWith("lib/community/access")) {
      return asModule("export const communityGate = async () => globalThis.__communityGate;");
    }
    if (specifier === "../prisma" || specifier === "./prisma") {
      return asModule("export const prisma = globalThis.__communityDb;");
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const now = new Date("2027-03-01T12:00:00Z");
globalThis.__communityDb = createCommunityDb({
  now,
  customers: [
    { id: "c1", name: "Ana", memberProfile: { displayName: "Anita", avatarUrl: null, visibility: "MEMBERS" } },
    { id: "c2", name: "Elena", memberProfile: null },
  ],
  groups: [{ id: "g1", slug: "lunas", name: "Lunas", visibility: "MEMBERS", createdById: "c2", memberCount: 1 }],
  memberships: [{ groupId: "g1", customerId: "c1" }],
  posts: [{ id: "p1", authorId: "c2", body: "Hola", visibility: "COMMUNITY" }],
});
globalThis.__communityGate = { ok: true, customerId: "c1" };

const feed = await import("../app/api/community/feed/handler.ts");
const posts = await import("../app/api/community/posts/handler.ts");
const postById = await import("../app/api/community/posts/[id]/handler.ts");
const comments = await import("../app/api/community/posts/[id]/comments/handler.ts");
const reactions = await import("../app/api/community/posts/[id]/reactions/handler.ts");
const save = await import("../app/api/community/posts/[id]/save/handler.ts");
const groups = await import("../app/api/community/groups/handler.ts");
const groupById = await import("../app/api/community/groups/[id]/handler.ts");
const join = await import("../app/api/community/groups/[id]/join/handler.ts");
const reports = await import("../app/api/community/reports/handler.ts");
const blocks = await import("../app/api/community/blocks/handler.ts");
const notifications = await import("../app/api/community/notifications/handler.ts");

const get = (path) => new Request(`http://localhost${path}`);
const send = (path, method, body) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = (value) => ({ params: Promise.resolve(value) });
const json = async (response) => ({ status: response.status, body: await response.json() });

/* ------------------------------- guardia --------------------------------- */

test("con el flag apagado el feed responde 403 FEATURE_DISABLED", async () => {
  globalThis.__communityGate = {
    ok: false,
    status: 403,
    code: "FEATURE_DISABLED",
    error: "La comunidad está desactivada.",
  };
  const { status, body } = await json(await feed.GET(get("/api/community/feed")));
  assert.equal(status, 403);
  assert.equal(body.code, "FEATURE_DISABLED");

  globalThis.__communityGate = { ok: true, customerId: "c1" };
});

test("sin sesión, todas las rutas responden 401 antes de tocar datos", async () => {
  globalThis.__communityGate = { ok: false, status: 401, code: "SESSION_REQUIRED", error: "Inicia sesión." };
  try {
    const responses = await Promise.all([
      feed.GET(get("/api/community/feed")),
      posts.GET(get("/api/community/posts")),
      groups.GET(),
      notifications.GET(get("/api/community/notifications")),
    ]);
    for (const response of responses) assert.equal(response.status, 401);
  } finally {
    globalThis.__communityGate = { ok: true, customerId: "c1" };
  }
});

/* -------------------------------- feed ----------------------------------- */

test("GET /api/community/feed devuelve la página con su cursor", async () => {
  const { status, body } = await json(await feed.GET(get("/api/community/feed?limit=5")));
  assert.equal(status, 200);
  assert.equal(body.posts.length, 1);
  assert.equal(body.posts[0].id, "p1");
  assert.equal(body.nextCursor, null);
});

/* -------------------------------- posts ---------------------------------- */

test("POST /api/community/posts valida el cuerpo y responde 400 si falta texto", async () => {
  const { status, body } = await json(await posts.POST(send("/api/community/posts", "POST", { body: "  " })));
  assert.equal(status, 400);
  assert.equal(body.code, "INVALID");
});

test("POST /api/community/posts publica y devuelve 201 con el DTO", async () => {
  const { status, body } = await json(
    await posts.POST(send("/api/community/posts", "POST", { body: "Mi primera luna" })),
  );
  assert.equal(status, 201);
  assert.equal(body.post.body, "Mi primera luna");
  assert.equal(body.post.visibility, "COMMUNITY");
  assert.equal(body.post.author.isViewer, true);
});

test("POST en un grupo al que no perteneces responde 403", async () => {
  const { status, body } = await json(
    await posts.POST(
      send("/api/community/posts", "POST", { body: "Hola", visibility: "GROUP", groupId: "g2" }),
    ),
  );
  assert.equal(status, 403);
  assert.equal(body.code, "NOT_GROUP_MEMBER");
});

test("GET /api/community/posts/[id] devuelve el detalle y 404 si no existe", async () => {
  const found = await json(await postById.GET(get("/api/community/posts/p1"), params({ id: "p1" })));
  assert.equal(found.status, 200);
  assert.equal(found.body.post.id, "p1");

  const missing = await json(await postById.GET(get("/api/community/posts/nope"), params({ id: "nope" })));
  assert.equal(missing.status, 404);
});

test("PATCH y DELETE /api/community/posts/[id] exigen ser la autora", async () => {
  const patch = await json(
    await postById.PATCH(send("/api/community/posts/p1", "PATCH", { body: "editado" }), params({ id: "p1" })),
  );
  assert.equal(patch.status, 403);

  const remove = await json(await postById.DELETE(get("/api/community/posts/p1"), params({ id: "p1" })));
  assert.equal(remove.status, 403);
});

/* ------------------------------ comentarios ------------------------------- */

test("comentar responde 201 y suma al contador", async () => {
  const { status, body } = await json(
    await comments.POST(send("/api/community/posts/p1/comments", "POST", { body: "Qué bonito" }), params({ id: "p1" })),
  );
  assert.equal(status, 201);
  assert.equal(body.comment.body, "Qué bonito");

  const list = await json(await comments.GET(get("/api/community/posts/p1/comments"), params({ id: "p1" })));
  assert.equal(list.status, 200);
  assert.equal(list.body.comments.length, 1);
});

test("un comentario vacío responde 400", async () => {
  const { status } = await json(
    await comments.POST(send("/api/community/posts/p1/comments", "POST", { body: "" }), params({ id: "p1" })),
  );
  assert.equal(status, 400);
});

/* ------------------------------- reacciones ------------------------------- */

test("reaccionar devuelve el contador nuevo y quitar la reacción no falla", async () => {
  const on = await json(
    await reactions.POST(send("/api/community/posts/p1/reactions", "POST", { type: "LOVE" }), params({ id: "p1" })),
  );
  assert.equal(on.status, 200);
  assert.deepEqual(on.body.reaction, { active: true, type: "LOVE", count: 1 });

  const off = await json(await reactions.DELETE(get("/api/community/posts/p1/reactions"), params({ id: "p1" })));
  assert.equal(off.status, 200);
  assert.deepEqual(off.body.reaction, { active: false, type: null, count: 0 });
});

test("un tipo de reacción inventado responde 400", async () => {
  const { status } = await json(
    await reactions.POST(send("/api/community/posts/p1/reactions", "POST", { type: "ENOJADO" }), params({ id: "p1" })),
  );
  assert.equal(status, 400);
});

/* --------------------------------- guardar -------------------------------- */

test("guardar y quitar el guardado son idempotentes y responden 200", async () => {
  const first = await json(await save.POST(get("/api/community/posts/p1/save"), params({ id: "p1" })));
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { saved: true });

  const off = await json(await save.DELETE(get("/api/community/posts/p1/save"), params({ id: "p1" })));
  assert.deepEqual(off.body, { saved: false });
});

/* --------------------------------- grupos --------------------------------- */

test("GET /api/community/groups lista y POST crea (201)", async () => {
  const list = await json(await groups.GET());
  assert.equal(list.status, 200);
  assert.equal(list.body.groups.length, 1);
  assert.equal(list.body.groups[0].slug, "lunas");

  const created = await json(await groups.POST(send("/api/community/groups", "POST", { name: "Nuevo círculo" })));
  assert.equal(created.status, 201);
  assert.equal(created.body.group.slug, "nuevo-circulo");
});

test("un grupo con nombre demasiado corto responde 400", async () => {
  const { status } = await json(await groups.POST(send("/api/community/groups", "POST", { name: "ab" })));
  assert.equal(status, 400);
});

test("GET /api/community/groups/[id] acepta slug y unirse responde 200", async () => {
  const bySlug = await json(await groupById.GET(get("/api/community/groups/lunas"), params({ id: "lunas" })));
  assert.equal(bySlug.status, 200);
  assert.equal(bySlug.body.group.id, "g1");

  const joined = await json(await join.POST(get("/api/community/groups/g1/join"), params({ id: "g1" })));
  assert.equal(joined.status, 200);
  assert.equal(joined.body.joined, true);
});

/* ------------------------------- moderación ------------------------------- */

test("reportar responde 201 la primera vez y 200 si era duplicado", async () => {
  const first = await json(
    await reports.POST(send("/api/community/reports", "POST", { targetType: "POST", targetId: "p1", reason: "SPAM" })),
  );
  assert.equal(first.status, 201);
  assert.equal(first.body.recorded, true);

  const again = await json(
    await reports.POST(send("/api/community/reports", "POST", { targetType: "POST", targetId: "p1", reason: "SPAM" })),
  );
  assert.equal(again.status, 200);
  assert.equal(again.body.duplicate, true);
});

test("reportar el propio contenido responde 400", async () => {
  const own = await json(
    await reports.POST(send("/api/community/reports", "POST", { targetType: "MEMBER", targetId: "c1", reason: "OTHER" })),
  );
  assert.equal(own.status, 400);
  assert.equal(own.body.code, "CANNOT_REPORT_OWN");
});

test("bloquear, listar y desbloquear funcionan por HTTP", async () => {
  const created = await json(await blocks.POST(send("/api/community/blocks", "POST", { customerId: "c2" })));
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { blocked: true });

  const list = await json(await blocks.GET());
  assert.equal(list.status, 200);
  assert.equal(list.body.blocked.length, 1);

  const removed = await json(await blocks.DELETE(get("/api/community/blocks?customerId=c2")));
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body, { blocked: false });

  const noTarget = await json(await blocks.DELETE(get("/api/community/blocks")));
  assert.equal(noTarget.status, 400);
});

/* --------------------------------- avisos --------------------------------- */

test("los avisos se listan con su contador y se marcan como leídos", async () => {
  const list = await json(await notifications.GET(get("/api/community/notifications")));
  assert.equal(list.status, 200);
  assert.equal(typeof list.body.unread, "number");
  assert.ok(Array.isArray(list.body.notifications));

  const patched = await json(await notifications.PATCH(send("/api/community/notifications", "PATCH", {})));
  assert.equal(patched.status, 200);
  assert.equal(typeof patched.body.updated, "number");
});
