/**
 * Fase lógica PR E · Moderación, reportes y auditoría reales.
 *
 * Lo que se protege aquí:
 * 1. Puerta de moderación: sin `FEATURE_DK_MODERATION` ni ADMIN ni moderadora
 *    pasan (403 `FEATURE_DISABLED`); con flag, ADMIN del panel o moderadora
 *    de la comunidad con permiso vigente; el resto, 403 `MODERATOR_REQUIRED`
 *    o la negativa de sesión de la compuerta.
 * 2. Reportes reales: cada bloque de `loadDashboardReport` agrega desde la
 *    base (miembros por membresía o grant vigente, publicaciones por estado,
 *    reportes, esperas por ciudad, cursos/avance, conteos de Cozy sin
 *    contenido y auditoría reciente).
 * 3. Degradación honesta: un bloque ilegible queda `null` (la vista pinta
 *    «—») sin tumbar al resto, y Cozy jamás expone texto de conversaciones.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    const padre = context.parentURL ?? "";
    if (specifier === "next/server") {
      return {
        url: "data:text/javascript,export class NextResponse{constructor(body,init){this.body=body;this.status=init?.status??200;}static json(body,init){return new NextResponse(JSON.stringify(body),init);}}",
        shortCircuit: true,
      };
    }
    if (padre.includes("/lib/dashboard/metrics.ts") && specifier === "../prisma") {
      return { url: "data:text/javascript,export const prisma = {};", shortCircuit: true };
    }
    if (padre.includes("/lib/community/authorization.ts")) {
      if (specifier === "../rbac") {
        return { url: "data:text/javascript,export const authorize = (...a)=>(globalThis.__authorize ?? (async()=>({ok:false,status:401,response:{}})))(...a);", shortCircuit: true };
      }
      if (specifier === "./access") {
        return { url: "data:text/javascript,export const communityGate = (...a)=>(globalThis.__communityGate ?? (async()=>({ok:false,status:401,error:'x',code:'SESSION_REQUIRED'})))(...a);", shortCircuit: true };
      }
      if (specifier === "./moderators") {
        return { url: "data:text/javascript,export const isCommunityModerator = (...a)=>(globalThis.__isModerator ?? (async()=>false))(...a);", shortCircuit: true };
      }
      if (specifier.startsWith(".")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const AHORA = new Date("2026-12-29T12:00:00Z");
const DIA = 86_400_000;
const enDias = (dias) => new Date(AHORA.getTime() + dias * DIA);

const { loadDashboardReport } = await import("../lib/dashboard/metrics.ts");
const { requireModerator } = await import("../lib/community/authorization.ts");

/* --------------------------------- puerta ---------------------------------- */

async function conFlagModeracion(valor, fn) {
  const previo = process.env.FEATURE_DK_MODERATION;
  if (valor === undefined) delete process.env.FEATURE_DK_MODERATION;
  else process.env.FEATURE_DK_MODERATION = valor;
  try {
    return await fn();
  } finally {
    if (previo === undefined) delete process.env.FEATURE_DK_MODERATION;
    else process.env.FEATURE_DK_MODERATION = previo;
  }
}

const cuerpo = (respuesta) => JSON.parse(respuesta.body);

test("puerta: sin FEATURE_DK_MODERATION ni ADMIN ni moderadora operan la cola", async () => {
  globalThis.__authorize = async () => ({ ok: true, principal: { kind: "staff", id: "a1", email: "a@dk.mx", role: "ADMIN" } });
  globalThis.__communityGate = async () => ({ ok: true, customerId: "c9" });
  globalThis.__isModerator = async () => true;

  const apagado = await conFlagModeracion(undefined, () => requireModerator());
  assert.equal(apagado.ok, false);
  assert.equal(apagado.response.status, 403);
  assert.equal(cuerpo(apagado.response).code, "FEATURE_DISABLED");
});

test("puerta: con flag, ADMIN pasa como staff con correo; moderadora de comunidad pasa como tal", async () => {
  await conFlagModeracion("true", async () => {
    globalThis.__authorize = async () => ({ ok: true, principal: { kind: "staff", id: "a1", email: "admin@dk.mx", role: "ADMIN" } });
    const staff = await requireModerator();
    assert.deepEqual(staff, { ok: true, actor: { kind: "staff", id: "a1", email: "admin@dk.mx" } });

    globalThis.__authorize = async () => ({ ok: false, status: 403, response: {} });
    globalThis.__communityGate = async () => ({ ok: true, customerId: "c9" });
    globalThis.__isModerator = async (customerId) => customerId === "c9";
    const moderadora = await requireModerator();
    assert.deepEqual(moderadora, { ok: true, actor: { kind: "moderator", id: "c9" } });
  });
});

test("puerta: sin permiso de moderadora → 403 MODERATOR_REQUIRED; sin sesión → negativa de la compuerta", async () => {
  await conFlagModeracion("true", async () => {
    globalThis.__authorize = async () => ({ ok: false, status: 403, response: {} });
    globalThis.__communityGate = async () => ({ ok: true, customerId: "c9" });
    globalThis.__isModerator = async () => false;
    const sinPermiso = await requireModerator();
    assert.equal(sinPermiso.ok, false);
    assert.equal(sinPermiso.response.status, 403);
    assert.equal(cuerpo(sinPermiso.response).code, "MODERATOR_REQUIRED");

    globalThis.__authorize = async () => ({ ok: false, status: 401, response: {} });
    globalThis.__communityGate = async () => ({ ok: false, status: 401, error: "Inicia sesión.", code: "SESSION_REQUIRED" });
    const sinSesion = await requireModerator();
    assert.equal(sinSesion.ok, false);
    assert.equal(sinSesion.response.status, 401);
    assert.equal(cuerpo(sinSesion.response).code, "SESSION_REQUIRED");
  });
});

/* --------------------------------- métricas --------------------------------- */

function coincide(row, where = {}) {
  return Object.entries(where).every(([clave, condicion]) => {
    if (clave === "OR") return condicion.some((parte) => coincide(row, parte));
    if (condicion === null) return row[clave] == null;
    if (condicion && typeof condicion === "object" && !(condicion instanceof Date)) {
      if ("gt" in condicion && !(row[clave] > condicion.gt)) return false;
      if ("gte" in condicion && !(row[clave] >= condicion.gte)) return false;
      if ("lte" in condicion && !(row[clave] <= condicion.lte)) return false;
      return true;
    }
    return row[clave] === condicion;
  });
}

function delegate(rows) {
  return {
    count: async ({ where } = {}) => rows.filter((row) => coincide(row, where)).length,
    findMany: async ({ where, orderBy, take } = {}) => {
      let salida = rows.filter((row) => coincide(row, where));
      if (orderBy?.createdAt === "desc") salida = [...salida].sort((a, b) => b.createdAt - a.createdAt);
      return take ? salida.slice(0, take) : salida;
    },
  };
}

function crearDbReporte() {
  const memberships = delegate([
    { customerId: "c1", status: "ACTIVE", endsAt: enDias(10) },
    { customerId: "c2", status: "ACTIVE", endsAt: enDias(90) },
    { customerId: "c3", status: "ACTIVE", endsAt: enDias(5) },
    { customerId: "c1", status: "CANCELED", endsAt: enDias(10) },
  ]);
  return {
    customer: delegate([{ id: "c1" }, { id: "c2" }, { id: "c3" }, { id: "c4" }]),
    membership: memberships,
    membershipList: memberships,
    entitlementGrant: delegate([
      { customerId: "c3", startsAt: enDias(-5), endsAt: null, revokedAt: null },
      { customerId: "c4", startsAt: enDias(-1), endsAt: enDias(20), revokedAt: null },
      { customerId: "c1", startsAt: enDias(-5), endsAt: null, revokedAt: enDias(-1) },
      { customerId: "c2", startsAt: enDias(3), endsAt: null, revokedAt: null },
    ]),
    post: delegate([
      { status: "PUBLISHED" }, { status: "PUBLISHED" }, { status: "PENDING" },
      { status: "HIDDEN" }, { status: "REMOVED" },
    ]),
    contentReport: delegate([
      { status: "OPEN" }, { status: "OPEN" }, { status: "RESOLVED" }, { status: "DISMISSED" },
    ]),
    communityWaitlistList: delegate([
      { status: "PENDING", ciudad: "Tijuana", estadoRegion: "BC", pais: "MX", ciudadNorm: "tijuana|mx" },
      { status: "PENDING", ciudad: "Tijuana", estadoRegion: "BC", pais: "MX", ciudadNorm: "tijuana|mx" },
      { status: "PENDING", ciudad: "Mexicali", estadoRegion: "BC", pais: "MX", ciudadNorm: "mexicali|mx" },
      { status: "PENDING", ciudad: null, estadoRegion: null, pais: null, ciudadNorm: null },
      { status: "INVITED", ciudad: "Tijuana", estadoRegion: "BC", pais: "MX", ciudadNorm: "tijuana|mx" },
    ]),
    course: delegate([
      { id: "curso-f", title: "Fundamentos", status: "PUBLISHED" },
      { id: "curso-r", title: "Runas", status: "PUBLISHED" },
      { id: "curso-b", title: "Borrador", status: "DRAFT" },
    ]),
    lesson: delegate([
      { id: "l1", courseId: "curso-f" }, { id: "l2", courseId: "curso-f" }, { id: "l3", courseId: "curso-r" },
    ]),
    enrollment: delegate([{ courseId: "curso-f" }, { courseId: "curso-f" }, { courseId: "curso-r" }]),
    lessonProgress: delegate([
      { lessonId: "l1", percent: 100, completedAt: enDias(-2) },
      { lessonId: "l1", percent: 50, completedAt: null },
      { lessonId: "l3", percent: 100, completedAt: enDias(-1) },
    ]),
    cozyConversation: delegate([{ id: "cv1" }, { id: "cv2" }]),
    cozyMessage: delegate([
      { role: "user", content: "texto privado que no debe salir" },
      { role: "user", content: "otro texto privado" },
      { role: "user", content: "uno más" },
      { role: "assistant", content: "respuesta privada" },
      { role: "assistant", content: "otra respuesta" },
    ]),
    auditLog: delegate([
      {
        id: "au1", actorKind: "staff", actorId: "a1", actorEmail: "admin@dk.mx",
        action: "MODERATION_DECISION", targetType: "POST", targetId: "p1",
        customerId: "c2", reason: "Insulto reiterado", createdAt: enDias(-1),
      },
      {
        id: "au2", actorKind: "moderator", actorId: "c9", actorEmail: null,
        action: "ENTITLEMENT_GRANT", targetType: "EntitlementGrant", targetId: "g1",
        customerId: "c4", reason: "", createdAt: enDias(-3),
      },
    ]),
  };
}

test("reporte: miembros = unión membresía/grant vigentes; por vencer a 30 días", async () => {
  const report = await loadDashboardReport(AHORA, crearDbReporte());
  assert.deepEqual(report.members, {
    totalCustomers: 4,
    activeMembers: 4, // c1, c2, c3 por membresía; c4 solo por grant
    activeMemberships: 3,
    expiring30d: 2, // c1 (+10d) y c3 (+5d)
  });
});

test("reporte: publicaciones por estado y reportes abiertos/resueltos", async () => {
  const report = await loadDashboardReport(AHORA, crearDbReporte());
  assert.deepEqual(report.posts, { total: 5, published: 2, pending: 1, hidden: 1, removed: 1 });
  assert.deepEqual(report.reports, { open: 2, resolved: 1, dismissed: 1 });
});

test("reporte: lista de espera por ciudad/país solo de pendientes", async () => {
  const report = await loadDashboardReport(AHORA, crearDbReporte());
  assert.equal(report.waitlist.pending, 4);
  assert.deepEqual(report.waitlist.byPlace, [
    { label: "Tijuana, BC, MX", count: 2 },
    { label: "Mexicali, BC, MX", count: 1 },
    { label: "Sin ciudad registrada", count: 1 },
  ]);
});

test("reporte: cursos con inscripciones y avance agregado en servidor", async () => {
  const report = await loadDashboardReport(AHORA, crearDbReporte());
  assert.equal(report.courses.publishedCourses, 2);
  assert.equal(report.courses.enrollments, 3);
  assert.equal(report.courses.completedLessons, 2);
  assert.deepEqual(report.courses.byCourse, [
    { title: "Fundamentos", status: "PUBLISHED", enrollments: 2, lessons: 2, completedLessons: 1, progressPercent: 38 },
    { title: "Runas", status: "PUBLISHED", enrollments: 1, lessons: 1, completedLessons: 1, progressPercent: 100 },
  ]);
});

test("reporte: Cozy solo cuenta filas por rol; jamás expone contenido", async () => {
  const report = await loadDashboardReport(AHORA, crearDbReporte());
  assert.deepEqual(report.cozy, { conversations: 2, messages: 5, userMessages: 3, assistantMessages: 2 });
  assert.ok(!JSON.stringify(report.cozy).includes("privado"));
});

test("reporte: auditoría reciente ordenada, con actor legible y sin metadata", async () => {
  const report = await loadDashboardReport(AHORA, crearDbReporte());
  assert.equal(report.audit.length, 2);
  assert.equal(report.audit[0].action, "MODERATION_DECISION");
  assert.equal(report.audit[0].actorLabel, "admin@dk.mx");
  assert.equal(report.audit[0].reason, "Insulto reiterado");
  assert.equal(report.audit[1].actorLabel, "c9");
  assert.ok(!("metadata" in report.audit[0]));
});

test("reporte: un bloque ilegible degrada a null sin tumbar al resto", async () => {
  const db = crearDbReporte();
  db.cozyConversation = undefined;
  db.auditLog = {
    findMany: async () => {
      throw new Error("tabla sin aplicar");
    },
  };
  const report = await loadDashboardReport(AHORA, db);
  assert.equal(report.cozy, null);
  assert.equal(report.audit, null);
  assert.equal(report.members.totalCustomers, 4);
  assert.equal(report.posts.total, 5);
});
