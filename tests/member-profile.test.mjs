import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

// Handlers reales con servidor, base, sesión y Blob de prueba (mismo patrón
// que `tests/reading-payment-api.test.mjs`): se ejercitan los contratos HTTP
// sin PostgreSQL ni credenciales.
registerHooks({
  resolve(specifier, context, next) {
    const parent = context.parentURL ?? "";
    if (!parent.includes("/app/api/mi-cuenta/perfil/")) return next(specifier, context);
    if (specifier === "next/server") return asModule(`export const NextResponse = { json(body, init = {}) { return new Response(JSON.stringify(body), { ...init, headers: { "Content-Type": "application/json", ...init.headers } }); } };`);
    if (specifier.endsWith("/lib/prisma")) return asModule("export const prisma = globalThis.__profileDb;");
    if (specifier.endsWith("/lib/rbac")) return asModule("export const getCustomerPrincipal = async () => globalThis.__profileCustomer;");
    if (specifier.endsWith("/lib/storage")) return asModule(`export const storeUpload = async (file, folder) => { globalThis.__profileUploads.push({ name: file.name, type: file.type, folder }); return { url: "https://blob.test/avatar.jpg", backend: "blob" }; };`);
    if (specifier.startsWith(".") && /\/lib\//.test(specifier) && !specifier.endsWith(".ts")) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const rows = [];
let seq = 0;
globalThis.__profileDb = {
  memberProfile: {
    async findUnique({ where }) {
      return rows.find((row) => row.customerId === where.customerId) ?? null;
    },
    async upsert({ where, create, update }) {
      const found = rows.find((row) => row.customerId === where.customerId);
      if (found) {
        Object.assign(found, update, { updatedAt: new Date() });
        return found;
      }
      const row = {
        id: `perfil-${++seq}`,
        avatarUrl: null,
        ...create,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      rows.push(row);
      return row;
    },
  },
};
globalThis.__profileUploads = [];

const CUSTOMER = { kind: "customer", id: "cust-1", email: "ana@example.test", name: "Ana Prueba", role: "CLIENT" };
globalThis.__profileCustomer = CUSTOMER;

const { GET, PUT } = await import("../app/api/mi-cuenta/perfil/handler.ts");
const avatar = await import("../app/api/mi-cuenta/perfil/avatar/handler.ts");

const put = (body) =>
  PUT(
    new Request("https://example.test/api/mi-cuenta/perfil", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const VALID = {
  displayName: "Ana",
  bio: "Busco calma y ritmo.",
  interests: ["Runas", "Meditación"],
  visibility: "MEMBERS",
};

test("GET sin MemberProfile responde 200 { profile: null }", async () => {
  rows.length = 0;
  globalThis.__profileCustomer = CUSTOMER;
  const response = await GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { profile: null });
});

test("GET y PUT sin sesión responden 401", async () => {
  globalThis.__profileCustomer = null;
  assert.equal((await GET()).status, 401);
  assert.equal((await put(VALID)).status, 401);
  globalThis.__profileCustomer = CUSTOMER;
});

test("PUT crea el MemberProfile y marca el onboarding completado", async () => {
  rows.length = 0;
  const response = await put(VALID);
  assert.equal(response.status, 200);
  const { profile } = await response.json();
  assert.equal(profile.customerId, "cust-1");
  assert.equal(profile.displayName, "Ana");
  assert.deepEqual(profile.interests, ["Runas", "Meditación"]);
  assert.equal(profile.visibility, "MEMBERS");
  assert.ok(profile.onboardingCompletedAt);

  assert.equal(rows.length, 1);
  const get = await GET();
  assert.equal((await get.json()).profile.id, profile.id);
});

test("un segundo PUT actualiza sin duplicar ni mover onboardingCompletedAt", async () => {
  const first = rows[0];
  const response = await put({ ...VALID, bio: "Bio nueva", visibility: "PRIVATE" });
  assert.equal(response.status, 200);
  const { profile } = await response.json();
  assert.equal(rows.length, 1);
  assert.equal(profile.bio, "Bio nueva");
  assert.equal(profile.visibility, "PRIVATE");
  assert.equal(profile.onboardingCompletedAt, first.onboardingCompletedAt.toISOString());
});

test("PUT valida el enum de visibilidad", async () => {
  const response = await put({ ...VALID, visibility: "EVERYONE" });
  assert.equal(response.status, 400);
});

test("PUT rechaza intereses que no son lista de textos", async () => {
  assert.equal((await put({ ...VALID, interests: "Runas" })).status, 400);
  assert.equal((await put({ ...VALID, interests: ["x".repeat(41)] })).status, 400);
});

test("POST avatar sin sesión responde 401 y con tipo inválido 400", async () => {
  const form = new FormData();
  form.set("file", new File(["gif"], "foto.gif", { type: "image/gif" }));
  const request = () => new Request("https://example.test/api/mi-cuenta/perfil/avatar", { method: "POST", body: form });

  globalThis.__profileCustomer = null;
  assert.equal((await avatar.POST(request())).status, 401);

  globalThis.__profileCustomer = CUSTOMER;
  assert.equal((await avatar.POST(request())).status, 400);
  assert.equal(globalThis.__profileUploads.length, 0);
});

test("POST avatar válido guarda la URL y la deja en el perfil", async () => {
  const form = new FormData();
  form.set("file", new File(["png"], "foto.png", { type: "image/png" }));
  const response = await avatar.POST(
    new Request("https://example.test/api/mi-cuenta/perfil/avatar", { method: "POST", body: form }),
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.avatarUrl, "https://blob.test/avatar.jpg");
  assert.equal(rows[0].avatarUrl, "https://blob.test/avatar.jpg");
  assert.equal(globalThis.__profileUploads.at(-1).folder, "avatars");
});
