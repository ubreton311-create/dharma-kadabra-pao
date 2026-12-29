import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createCommunityDb } from "./helpers/community-fake-db.mjs";

/**
 * Correo de la comunidad (Apéndice §4).
 *
 * - Actividad social: **un resumen por persona y hora**, solo con opt-in.
 * - Moderación: aviso transaccional inmediato, sin depender del opt-in.
 * - Buzón con clave de idempotencia y reintentos con backoff.
 */
const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../prisma" || specifier === "./prisma") {
      return asModule("export const prisma = {};");
    }
    // `resend` y las plantillas de React Email solo se cargan si no se inyecta
    // un `send`: aquí siempre se inyecta uno falso.
    if (specifier === "../resend") {
      return asModule("export const sendEmail = async () => ({ ok: true });");
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const {
  EMAIL_BACKOFF_MINUTES,
  EMAIL_MAX_ATTEMPTS,
  flushOutbox,
  notifyModeration,
  queueEmail,
  runCommunityEmailCron,
  sendHourlyDigests,
} = await import("../lib/community/email.ts");

const now = new Date("2027-03-01T12:05:00Z");
const hourAgo = new Date(now.getTime() - 30 * 60_000);

const world = (overrides = {}) =>
  createCommunityDb({
    now,
    customers: [
      { id: "c1", name: "Ana", email: "ana@correo.com" },
      { id: "c2", name: "Elena", email: "elena@correo.com" },
    ],
    profiles: [
      { id: "pf1", customerId: "c1", emailActivityOptIn: true },
      { id: "pf2", customerId: "c2", emailActivityOptIn: false },
    ],
    notifications: [
      { id: "n1", customerId: "c1", type: "COMMENT", body: "comentó tu publicación", postId: "p1", createdAt: hourAgo },
      { id: "n2", customerId: "c1", type: "REACTION", body: "reaccionó a tu publicación", postId: "p1", createdAt: hourAgo },
      { id: "n3", customerId: "c2", type: "COMMENT", body: "comentó tu publicación", postId: "p1", createdAt: hourAgo },
    ],
    ...overrides,
  });

test("el resumen agrupa varios avisos en un solo correo por persona", async () => {
  const db = world();
  const sent = [];
  const result = await sendHourlyDigests(db, {
    now,
    send: async (email) => {
      sent.push(email);
      return { ok: true, id: "re_1" };
    },
  });

  assert.equal(sent.length, 1, "una persona con opt-in recibe un único correo");
  assert.equal(sent[0].to, "ana@correo.com");
  assert.equal(sent[0].template, "COMMUNITY_DIGEST");
  assert.equal(sent[0].payload.total, 2);
  assert.equal(sent[0].payload.items.length, 2);
  assert.equal(result.digests, 1);
  assert.equal(result.notifications, 2);
  assert.equal(result.skipped, 1, "sin opt-in no se envía nada");
});

test("quien no dio opt-in no recibe actividad, pero sus avisos quedan marcados", async () => {
  const db = world();
  const sent = [];
  await sendHourlyDigests(db, { now, send: async (email) => (sent.push(email), { ok: true }) });

  assert.equal(sent.some((email) => email.to === "elena@correo.com"), false);
  assert.ok(db.__tables.notifications.find((row) => row.id === "n3").emailedAt, "se marca para no reintentar");
});

test("una segunda pasada en la misma hora no reenvía (clave de idempotencia)", async () => {
  const db = world();
  const sent = [];
  const send = async (email) => (sent.push(email), { ok: true });

  await sendHourlyDigests(db, { now, send });
  const second = await sendHourlyDigests(db, { now: new Date(now.getTime() + 60_000), send });

  assert.equal(sent.length, 1);
  assert.equal(db.__tables.outbox.length, 1);
  assert.equal(second.digests, 0);
});

test("un fallo de Resend deja el correo en el buzón para reintentar", async () => {
  const db = world();
  const result = await sendHourlyDigests(db, {
    now,
    send: async () => {
      throw new Error("Resend caído");
    },
  });

  assert.equal(result.failed, 1);
  const row = db.__tables.outbox[0];
  assert.equal(row.status, "PENDING");
  assert.equal(row.attempts, 1);
  assert.match(row.lastError, /Resend caído/);
  assert.ok(row.scheduledFor.getTime() > now.getTime(), `espera ${EMAIL_BACKOFF_MINUTES[1]} min antes de reintentar`);
});

test("el reintento respeta el backoff y termina en SENT", async () => {
  const db = world();
  await sendHourlyDigests(db, {
    now,
    send: async () => {
      throw new Error("temporal");
    },
  });

  // Antes de que venza el backoff no se intenta.
  const early = await flushOutbox(db, { now: new Date(now.getTime() + 30_000), send: async () => ({ ok: true }) });
  assert.deepEqual(early, { sent: 0, failed: 0 });

  // El primer fallo espera 5 minutos antes de reintentar.
  assert.equal(
    db.__tables.outbox[0].scheduledFor.getTime() - now.getTime(),
    EMAIL_BACKOFF_MINUTES[1] * 60_000,
  );

  const later = await flushOutbox(db, {
    now: new Date(now.getTime() + 6 * 60_000),
    send: async () => ({ ok: true, id: "re_2" }),
  });
  assert.deepEqual(later, { sent: 1, failed: 0 });
  assert.equal(db.__tables.outbox[0].status, "SENT");
  assert.equal(db.__tables.outbox[0].providerMessageId, "re_2");
});

test("tras el último intento el correo queda FAILED y no se reintenta solo", async () => {
  const db = createCommunityDb({ now, outbox: [
    {
      id: "e1",
      to: "ana@correo.com",
      subject: "Resumen",
      template: "COMMUNITY_DIGEST",
      payload: {},
      idempotencyKey: "digest:c1:2027-03-01T12Z",
      scheduledFor: hourAgo,
      status: "PENDING",
      attempts: EMAIL_MAX_ATTEMPTS - 1,
      createdAt: hourAgo,
    },
  ] });

  const result = await flushOutbox(db, {
    now,
    send: async () => {
      throw new Error("sigue caído");
    },
  });
  assert.deepEqual(result, { sent: 0, failed: 1 });
  assert.equal(db.__tables.outbox[0].status, "FAILED");
  assert.equal(db.__tables.outbox[0].attempts, EMAIL_MAX_ATTEMPTS);

  const again = await flushOutbox(db, { now: new Date(now.getTime() + 86_400_000), send: async () => ({ ok: true }) });
  assert.deepEqual(again, { sent: 0, failed: 0 });
});

test("el aviso de moderación es inmediato, no depende del opt-in y no repite datos de terceros", async () => {
  const db = world();
  const sent = [];
  const result = await notifyModeration(
    {
      customerId: "c2", // sin opt-in de actividad
      targetType: "POST",
      targetId: "p1",
      decision: "PENDING",
      reason: "El filtro detectó enlaces repetidos.",
      excerpt: "Mira mi enlace",
      postId: "p1",
      baseUrl: "https://dharmakadabra.mx",
      deps: { send: async (email) => (sent.push(email), { ok: true, id: "re_mod" }) },
    },
    db,
  );

  assert.equal(result.queued, true);
  assert.equal(result.delivered, "sent");
  assert.equal(sent.length, 1, "se envía en el acto, sin esperar al resumen horario");
  assert.equal(sent[0].to, "elena@correo.com");
  assert.equal(sent[0].template, "MODERATION_NOTICE");
  assert.match(sent[0].payload.reason, /enlaces repetidos/i);

  const row = db.__tables.outbox[0];
  assert.equal(row.to, "elena@correo.com");
  assert.equal(row.template, "MODERATION_NOTICE");
  assert.match(row.idempotencyKey, /^moderation:POST:p1:PENDING:/);
  assert.equal(row.status, "SENT");
  assert.equal(JSON.stringify(row).includes("reporter"), false);

  assert.equal(db.__tables.notifications.length, 4, "también queda el aviso dentro de la plataforma");
  const notice = db.__tables.notifications.at(-1);
  assert.equal(notice.type, "MODERATION");
  assert.equal(notice.customerId, "c2");
});

test("el aviso de moderación no se duplica el mismo día para la misma decisión", async () => {
  const db = world();
  const input = {
    customerId: "c1",
    targetType: "COMMENT",
    targetId: "cm1",
    decision: "HIDDEN",
    reason: "Insulto",
  };
  await notifyModeration(input, db);
  await notifyModeration(input, db);
  assert.equal(db.__tables.outbox.length, 1);
});

test("queueEmail no lanza si la clave ya existe", async () => {
  const db = world();
  const email = {
    to: "ana@correo.com",
    subject: "Prueba",
    template: "COMMUNITY_DIGEST",
    payload: {},
    idempotencyKey: "manual:1",
  };
  assert.ok(await queueEmail(db, email));
  assert.equal(await queueEmail(db, email), null);
});

test("el cron hace resumen + reintentos en una sola pasada", async () => {
  const db = world();
  const result = await runCommunityEmailCron(db, { now, send: async () => ({ ok: true }) });
  assert.equal(result.digests, 1);
  assert.deepEqual(result.outbox, { sent: 0, failed: 0 });
});
