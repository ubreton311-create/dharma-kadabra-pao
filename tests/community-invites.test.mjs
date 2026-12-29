import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createCommunityDb } from "./helpers/community-fake-db.mjs";

/**
 * Operación de la comunidad (Apéndice §3): invitaciones de un solo uso y lista
 * de espera.
 *
 * Lo importante: el token se guarda hasheado, vence a los 7 días, solo sirve
 * para el correo invitado y se consume una única vez. La lista de espera es
 * idempotente y no guarda datos de más.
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

const { INVITE_TTL_DAYS, checkInvite, createInvite, hashInviteToken, isValidEmail, listInvites, normalizeEmail, redeemInvite } =
  await import("../lib/community/invites.ts");
const { joinWaitlist, listWaitlist, markWaitlistInvited } = await import("../lib/community/waitlist.ts");

const now = new Date("2027-03-01T12:00:00Z");
const db = () => createCommunityDb({ now, customers: [{ id: "c1", name: "Ana" }] });

/* ----------------------------- invitaciones ------------------------------- */

test("la invitación nace ligada a un correo, vence en 7 días y solo guarda el hash", async () => {
  const client = db();
  const created = await createInvite({ email: "  Ana.Ejemplo@Correo.com ", createdBy: "admin-1" }, client, {
    now,
    token: "token-de-prueba-123",
  });

  assert.equal(created.ok, true);
  assert.equal(created.data.invite.email, "ana.ejemplo@correo.com");
  const expires = new Date(created.data.invite.expiresAt).getTime() - now.getTime();
  assert.equal(expires, INVITE_TTL_DAYS * 86_400_000);

  // El token en claro se devuelve una vez; en la tabla solo queda su hash.
  assert.equal(created.data.token, "token-de-prueba-123");
  assert.equal(created.data.path, "/mi-cuenta/comunidad/entrar?invitacion=token-de-prueba-123");
  const stored = client.__tables.invites[0];
  assert.equal(stored.tokenHash, hashInviteToken("token-de-prueba-123"));
  assert.equal(JSON.stringify(stored).includes("token-de-prueba-123"), false);
});

test("un correo inválido no crea invitación", async () => {
  const client = db();
  const created = await createInvite({ email: "no-es-correo", createdBy: "admin-1" }, client, { now });
  assert.equal(created.ok, false);
  assert.equal(created.code, "INVALID_EMAIL");
  assert.equal(client.__tables.invites.length, 0);
  assert.equal(isValidEmail("no-es-correo"), false);
  assert.equal(normalizeEmail(" Ana@Correo.com "), "ana@correo.com");
});

test("la invitación solo sirve para el correo invitado", async () => {
  const client = db();
  await createInvite({ email: "ana@correo.com", createdBy: "admin-1" }, client, { now, token: "tok-ana-123456" });

  const other = await redeemInvite({ token: "tok-ana-123456", email: "otra@correo.com" }, client, { now });
  assert.equal(other.ok, false);
  assert.equal(other.code, "EMAIL_MISMATCH");

  // Y el chequeo público no revela que el token existe.
  const check = await checkInvite({ token: "tok-ana-123456", email: "otra@correo.com" }, client, { now });
  assert.equal(check.status, "EMAIL_MISMATCH");
  assert.equal(check.invite, null);
});

test("se canjea una sola vez: el segundo intento falla con ALREADY_USED", async () => {
  const client = db();
  await createInvite({ email: "ana@correo.com", createdBy: "admin-1" }, client, { now, token: "tok-unico-123456" });

  const first = await redeemInvite({ token: "tok-unico-123456", email: "ana@correo.com" }, client, { now });
  assert.equal(first.ok, true);
  assert.ok(first.data.invite.usedAt);

  const second = await redeemInvite({ token: "tok-unico-123456", email: "ana@correo.com" }, client, { now });
  assert.equal(second.ok, false);
  assert.equal(second.code, "ALREADY_USED");
});

test("una invitación vencida no se canjea aunque no se haya usado", async () => {
  const client = db();
  await createInvite({ email: "ana@correo.com", createdBy: "admin-1" }, client, { now, token: "tok-viejo-123456" });

  const later = new Date(now.getTime() + (INVITE_TTL_DAYS + 1) * 86_400_000);
  const expired = await redeemInvite({ token: "tok-viejo-123456", email: "ana@correo.com" }, client, { now: later });
  assert.equal(expired.ok, false);
  assert.equal(expired.code, "EXPIRED");
  assert.equal(client.__tables.invites[0].usedAt, null, "una invitación vencida no se quema al intentarlo");
});

test("un token inexistente responde NOT_FOUND y el listado no expone tokens", async () => {
  const client = db();
  await createInvite({ email: "ana@correo.com", createdBy: "admin-1" }, client, { now, token: "tok-lista-123456" });

  const missing = await redeemInvite({ token: "no-existe-123456", email: "ana@correo.com" }, client, { now });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "NOT_FOUND");

  const invites = await listInvites({}, client);
  assert.equal(invites.length, 1);
  assert.equal("token" in invites[0], false);
  assert.equal("tokenHash" in invites[0], false);
});

/* ----------------------------- lista de espera ---------------------------- */

test("la lista de espera pide solo correo y nota, y es idempotente", async () => {
  const client = db();
  const first = await joinWaitlist({ email: "Luz@Correo.com", note: "Llegué por Instagram" }, client);
  assert.equal(first.ok, true);
  assert.equal(first.data.duplicate, false);
  assert.equal(first.data.entry.email, "luz@correo.com");
  assert.equal(first.data.entry.status, "PENDING");

  const again = await joinWaitlist({ email: "luz@correo.com", note: "Otra vez" }, client);
  assert.equal(again.ok, true);
  assert.equal(again.data.duplicate, true);
  assert.equal(client.__tables.waitlist.length, 1, "un doble clic no duplica el registro");
  assert.equal(client.__tables.waitlist[0].note, "Llegué por Instagram");
});

test("un correo inválido no entra a la lista", async () => {
  const client = db();
  const result = await joinWaitlist({ email: "sin-arroba" }, client);
  assert.equal(result.ok, false);
  assert.equal(result.code, "INVALID_EMAIL");
  assert.equal(client.__tables.waitlist.length, 0);
});

test("la administradora marca a la persona como invitada y puede filtrar la lista", async () => {
  const client = db();
  await joinWaitlist({ email: "luz@correo.com" }, client);
  await joinWaitlist({ email: "sol@correo.com" }, client);

  const invited = await markWaitlistInvited({ email: "luz@correo.com" }, client);
  assert.equal(invited.ok, true);
  assert.equal(invited.data.entry.status, "INVITED");
  assert.ok(invited.data.entry.invitedAt);

  const pending = await listWaitlist({ status: "PENDING" }, client);
  assert.deepEqual(
    pending.map((entry) => entry.email),
    ["sol@correo.com"],
  );
});
