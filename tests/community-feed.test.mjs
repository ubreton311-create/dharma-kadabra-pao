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

const { buildPostWhere, clampPageSize, initialsOf, listFeed, postViewDenial, toAuthorDto, toPostDto } =
  await import("../lib/community/feed.ts");
const { FEED_MAX_PAGE_SIZE, FEED_PAGE_SIZE, HIDDEN_MEMBER_LABEL } = await import("../lib/community/types.ts");

const at = (iso) => new Date(iso);

/* ------------------------------ autoras ---------------------------------- */

test("las iniciales salen de las dos primeras palabras", () => {
  assert.equal(initialsOf("Ana Sofía Ruiz"), "AS");
  assert.equal(initialsOf("  paola "), "P");
  assert.equal(initialsOf(""), "");
});

test("un perfil privado se muestra como etiqueta neutra para las demás", () => {
  const author = {
    id: "c2",
    name: "Ana",
    memberProfile: { displayName: "Anita", avatarUrl: "https://blob.test/a.jpg", visibility: "PRIVATE" },
  };

  const seenByOther = toAuthorDto(author, "c1");
  assert.equal(seenByOther.displayName, HIDDEN_MEMBER_LABEL);
  assert.equal(seenByOther.avatarUrl, null);
  assert.equal(seenByOther.isPrivate, true);

  const seenBySelf = toAuthorDto(author, "c2");
  assert.equal(seenBySelf.displayName, "Anita");
  assert.equal(seenBySelf.avatarUrl, "https://blob.test/a.jpg");
  assert.equal(seenBySelf.isViewer, true);
});

test("sin perfil extendido se usa el nombre de la cuenta", () => {
  assert.equal(toAuthorDto({ id: "c3", name: "Elena", memberProfile: null }, "c1").displayName, "Elena");
  assert.equal(toAuthorDto({ id: "c4", name: "", memberProfile: null }, "c1").displayName, HIDDEN_MEMBER_LABEL);
});

/* ----------------------------- paginación -------------------------------- */

test("la página nunca pasa del tope y cae al tamaño por defecto", () => {
  assert.equal(clampPageSize(undefined), FEED_PAGE_SIZE);
  assert.equal(clampPageSize(0), FEED_PAGE_SIZE);
  assert.equal(clampPageSize(-4), FEED_PAGE_SIZE);
  assert.equal(clampPageSize(7.9), 7);
  assert.equal(clampPageSize(500), FEED_MAX_PAGE_SIZE);
});

/* ------------------------------- where ----------------------------------- */

test("el where del feed excluye bloqueos y compone estado + visibilidad", () => {
  const where = buildPostWhere({ viewerId: "c1", blockedIds: ["c9"], memberGroupIds: ["g1"] });

  // Ya no hay `status` en la raíz: el estado entra en cada rama del OR para que
  // la autora siga viendo lo suyo en revisión u oculto.
  assert.equal(where.status, undefined);
  assert.deepEqual(where.authorId, { notIn: ["c9"] });
  assert.deepEqual(where.OR, [
    { status: "PUBLISHED", visibility: "COMMUNITY" },
    { status: "PUBLISHED", visibility: "GROUP", groupId: { in: ["g1"] } },
    { status: "PUBLISHED", visibility: "GROUP", authorId: "c1" },
    { status: "PENDING", authorId: "c1" },
    { status: "HIDDEN", authorId: "c1" },
  ]);
});

test("sin bloqueos no se añade filtro de autora y sin grupos el `in` va vacío", () => {
  const where = buildPostWhere({ viewerId: "c1", blockedIds: [], memberGroupIds: [] });
  assert.equal(where.authorId, undefined);
  assert.deepEqual(where.OR[1], { status: "PUBLISHED", visibility: "GROUP", groupId: { in: [] } });
});

test("el where de un grupo se limita a ese grupo y a lo visible", () => {
  const where = buildPostWhere({ viewerId: "c1", blockedIds: [], memberGroupIds: [], groupId: "g1" });
  assert.deepEqual(where, {
    groupId: "g1",
    visibility: "GROUP",
    OR: [{ status: "PUBLISHED" }, { status: { in: ["PENDING", "HIDDEN"] }, authorId: "c1" }],
  });
});

/* --------------------------- visibilidad --------------------------------- */

const context = (overrides = {}) => ({ viewerId: "c1", blockedIds: [], memberGroupIds: [], ...overrides });

test("lo retirado no se ve nunca; lo oculto y lo pendiente solo lo ve su autora", () => {
  assert.equal(postViewDenial({ authorId: "c2", status: "REMOVED", visibility: "COMMUNITY", groupId: null }, context()), "REMOVED");
  assert.equal(
    postViewDenial({ authorId: "c2", status: "PENDING", visibility: "COMMUNITY", groupId: null }, context()),
    "PENDING",
  );
  assert.equal(
    postViewDenial({ authorId: "c1", status: "PENDING", visibility: "COMMUNITY", groupId: null }, context()),
    null,
  );
  assert.equal(postViewDenial({ authorId: "c2", status: "HIDDEN", visibility: "COMMUNITY", groupId: null }, context()), "HIDDEN");
  assert.equal(
    postViewDenial({ authorId: "c1", status: "HIDDEN", visibility: "COMMUNITY", groupId: null }, context()),
    null,
  );
});

test("un bloqueo oculta la publicación en las dos direcciones", () => {
  assert.equal(
    postViewDenial({ authorId: "c9", status: "PUBLISHED", visibility: "COMMUNITY", groupId: null }, context({ blockedIds: ["c9"] })),
    "BLOCKED",
  );
});

test("una publicación de grupo exige pertenecer a ese grupo", () => {
  const post = { authorId: "c2", status: "PUBLISHED", visibility: "GROUP", groupId: "g1" };
  assert.equal(postViewDenial(post, context()), "NOT_GROUP_MEMBER");
  assert.equal(postViewDenial(post, context({ memberGroupIds: ["g1"] })), null);
});

/* -------------------------------- DTO ------------------------------------ */

test("el DTO de publicación resuelve reacción propia, guardado y permiso de edición", () => {
  const dto = toPostDto(
    {
      id: "p1",
      authorId: "c1",
      groupId: null,
      body: "Hola",
      visibility: "COMMUNITY",
      status: "PUBLISHED",
      commentCount: 3,
      reactionCount: 5,
      createdAt: at("2027-02-01T18:00:00Z"),
      author: { id: "c1", name: "Ana", memberProfile: { displayName: "Anita", avatarUrl: null, visibility: "MEMBERS" } },
      group: null,
      media: [{ id: "m1", type: "IMAGE", url: "https://blob.test/1.jpg", alt: "altar", position: 0 }],
      reactions: [{ type: "LOVE" }],
      savedBy: [{ id: "s1" }],
    },
    "c1",
  );

  assert.equal(dto.createdAt, "2027-02-01T18:00:00.000Z");
  assert.equal(dto.myReaction, "LOVE");
  assert.equal(dto.saved, true);
  assert.equal(dto.canEdit, true);
  assert.equal(dto.media[0].alt, "altar");
  assert.equal(dto.author.displayName, "Anita");
});

test("quien no es autora no puede editar y sin reacciones el campo va en null", () => {
  const dto = toPostDto(
    {
      id: "p2",
      authorId: "c2",
      groupId: null,
      body: "Hola",
      visibility: "COMMUNITY",
      status: "PUBLISHED",
      commentCount: 0,
      reactionCount: 0,
      createdAt: at("2027-02-01T18:00:00Z"),
      author: { id: "c2", name: "Elena", memberProfile: null },
      group: null,
      media: [],
      reactions: [],
      savedBy: [],
    },
    "c1",
  );
  assert.equal(dto.canEdit, false);
  assert.equal(dto.myReaction, null);
  assert.equal(dto.saved, false);
});

/* ------------------------------- listFeed -------------------------------- */

const seedDb = () =>
  createCommunityDb({
    now: at("2027-03-01T12:00:00Z"),
    customers: [
      { id: "c1", name: "Ana", memberProfile: { displayName: "Anita", avatarUrl: null, visibility: "MEMBERS" } },
      { id: "c2", name: "Elena", memberProfile: null },
      { id: "c9", name: "Bloqueada", memberProfile: null },
    ],
    groups: [
      { id: "g1", slug: "lunas", name: "Lunas", visibility: "MEMBERS", createdById: "c2" },
      { id: "g2", slug: "runas", name: "Runas", visibility: "PUBLIC", createdById: "c2" },
      { id: "g3", slug: "secreto", name: "Secreto", visibility: "PRIVATE", createdById: "c2" },
    ],
    memberships: [{ groupId: "g1", customerId: "c1" }],
    posts: [
      { id: "p3", authorId: "c2", body: "Tercera", visibility: "COMMUNITY", createdAt: at("2027-03-01T11:00:00Z") },
      { id: "p2", authorId: "c2", body: "Del grupo", visibility: "GROUP", groupId: "g1", createdAt: at("2027-03-01T10:00:00Z") },
      { id: "p1", authorId: "c9", body: "De bloqueada", visibility: "COMMUNITY", createdAt: at("2027-03-01T09:00:00Z") },
      { id: "p4", authorId: "c2", body: "De grupo ajeno", visibility: "GROUP", groupId: "g3", createdAt: at("2027-03-01T08:00:00Z") },
      { id: "p5", authorId: "c2", body: "De grupo público", visibility: "GROUP", groupId: "g2", createdAt: at("2027-03-01T07:00:00Z") },
      { id: "p6", authorId: "c2", body: "Sexta", visibility: "COMMUNITY", createdAt: at("2027-03-01T06:00:00Z") },
      { id: "p7", authorId: "c2", body: "Séptima", visibility: "COMMUNITY", createdAt: at("2027-03-01T05:00:00Z") },
    ],
    blocks: [{ blockerId: "c1", blockedId: "c9" }],
  });

test("el feed trae solo lo visible: ni bloqueos ni grupos ajenos ni grupos a los que no perteneces", async () => {
  const db = seedDb();
  const page = await listFeed({ viewerId: "c1" }, db);

  // p1 bloqueada, p4 de un grupo privado ajeno, p5 de un grupo público en el
  // que no participa: las tres quedan fuera del feed general (la de grupo
  // público se lee dentro del grupo, no aquí).
  assert.deepEqual(page.posts.map((post) => post.id), ["p3", "p2", "p6", "p7"]);
  assert.equal(page.nextCursor, null);
  assert.equal(page.posts[0].author.displayName, "Elena");
});

test("la paginación usa cursor y avanza sin repetir filas", async () => {
  const db = seedDb();
  const first = await listFeed({ viewerId: "c1", limit: 2 }, db);
  assert.deepEqual(first.posts.map((post) => post.id), ["p3", "p2"]);
  assert.equal(first.nextCursor, "p2");

  const second = await listFeed({ viewerId: "c1", limit: 2, cursor: first.nextCursor }, db);
  assert.deepEqual(second.posts.map((post) => post.id), ["p6", "p7"]);
  assert.equal(second.nextCursor, null);
});

test("el feed de un grupo solo se sirve a sus miembros", async () => {
  const db = seedDb();

  // c1 pertenece a g1.
  const mine = await listFeed({ viewerId: "c1", groupId: "g1" }, db);
  assert.deepEqual(mine.posts.map((post) => post.id), ["p2"]);

  // Grupo `MEMBERS` sin membresía: página vacía, nunca sus publicaciones.
  const others = await listFeed({ viewerId: "c2", groupId: "g1" }, db);
  assert.deepEqual(others.posts, []);
});

test("un grupo privado sin membresía no filtra nada por la API de feed", async () => {
  const db = seedDb();
  assert.deepEqual(await listFeed({ viewerId: "c1", groupId: "g3" }, db), { posts: [], nextCursor: null });
});

test("un grupo público se puede leer sin unirse", async () => {
  const db = seedDb();
  const page = await listFeed({ viewerId: "c1", groupId: "g2" }, db);
  assert.deepEqual(page.posts.map((post) => post.id), ["p5"]);
});
