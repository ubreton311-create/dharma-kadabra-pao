/**
 * Cifras de la comunidad y del negocio · dashboard
 *
 * `src/generated/prisma` puede ir un paso por detrás del esquema (los modelos
 * de Fase 2 se aplican con `npm run db:push`), así que este módulo declara la
 * forma mínima que necesita y la comprueba en tiempo de ejecución con `count`.
 * Nada de `any`: la interfaz es estrecha y explícita.
 *
 * Cada cifra se pide por separado: si una tabla todavía no existe, esa cifra
 * queda en `null` y el resto del panel sigue siendo útil.
 */

import { prisma } from "../prisma";

interface CountDelegate {
  count(args?: { where?: Record<string, unknown> }): Promise<number>;
}

interface MetricsDb {
  customer: CountDelegate;
  membership: CountDelegate;
  contentReport: CountDelegate;
  communityInvite: CountDelegate;
  communityWaitlist: CountDelegate;
  communityModerator: CountDelegate;
  post: CountDelegate;
}

const db = prisma as unknown as MetricsDb;

export interface CommunityMetrics {
  customers: number | null;
  activeMemberships: number | null;
  publishedPosts: number | null;
  pendingPosts: number | null;
  hiddenPosts: number | null;
  openReports: number | null;
  waitlistPending: number | null;
  invitesUsed: number | null;
  activeModerators: number | null;
}

const EMPTY: CommunityMetrics = {
  customers: null,
  activeMemberships: null,
  publishedPosts: null,
  pendingPosts: null,
  hiddenPosts: null,
  openReports: null,
  waitlistPending: null,
  invitesUsed: null,
  activeModerators: null,
};

async function safeCount(
  label: string,
  delegate: CountDelegate | undefined,
  where: Record<string, unknown> = {},
): Promise<number | null> {
  if (!delegate) return null;
  try {
    return await delegate.count({ where });
  } catch (error) {
    console.error(`[dashboard] No se pudo contar ${label}:`, error);
    return null;
  }
}

/** Lee el panel completo; las cifras ilegibles quedan en `null`. */
export async function loadCommunityMetrics(now: Date = new Date()): Promise<CommunityMetrics> {
  const [
    customers,
    activeMemberships,
    publishedPosts,
    pendingPosts,
    hiddenPosts,
    openReports,
    waitlistPending,
    invitesUsed,
    activeModerators,
  ] = await Promise.all([
    safeCount("clientas", db.customer),
    safeCount("membresías activas", db.membership, { status: "ACTIVE", endsAt: { gt: now } }),
    safeCount("publicaciones publicadas", db.post, { status: "PUBLISHED" }),
    safeCount("publicaciones en revisión", db.post, { status: "PENDING" }),
    safeCount("publicaciones ocultas", db.post, { status: "HIDDEN" }),
    safeCount("reportes abiertos", db.contentReport, { status: "OPEN" }),
    safeCount("lista de espera", db.communityWaitlist, { status: "PENDING" }),
    safeCount("invitaciones usadas", db.communityInvite, { usedAt: { not: null } }),
    safeCount("moderadoras activas", db.communityModerator, { revokedAt: null }),
  ]);

  return {
    ...EMPTY,
    customers,
    activeMemberships,
    publishedPosts,
    pendingPosts,
    hiddenPosts,
    openReports,
    waitlistPending,
    invitesUsed,
    activeModerators,
  };
}

/** `null` se pinta como raya, nunca como cero. */
export function metric(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("es-MX").format(value);
}

export function metricHint(value: number | null, whenEmpty: string, whenMissing = "Sin lectura"): string {
  if (value === null) return whenMissing;
  return value === 0 ? whenEmpty : "";
}

/* ─── Reporte completo · Fase lógica PR E ───────────────────────────────────
 *
 * Lecturas agregadas y de solo lectura para `/dashboard/reportes`. Cada
 * bloque se lee por separado y degrada a `null` (la vista pinta «—», nunca un
 * cero inventado) si su tabla aún no existe o la base no responde.
 *
 * Privacidad: ningún bloque lee contenido privado. Cozy se cuenta (filas por
 * rol), jamás se selecciona `content`; la bitácora ni se toca. La auditoría
 * muestra acción/objetivo/motivo, sin el `metadata` completo.
 */

interface ListDelegate<Row> {
  findMany(args?: {
    where?: Record<string, unknown>;
    select?: Record<string, unknown>;
    orderBy?: Record<string, unknown>;
    take?: number;
  }): Promise<Row[]>;
}

interface ReportDb extends MetricsDb {
  entitlementGrant?: ListDelegate<{ customerId: string }>;
  membershipList?: ListDelegate<{ customerId: string }>;
  communityWaitlistList?: ListDelegate<{
    ciudad?: string | null;
    estadoRegion?: string | null;
    pais?: string | null;
    ciudadNorm?: string | null;
  }>;
  course?: ListDelegate<{ id: string; title: string; status: string }>;
  lesson?: ListDelegate<{ id: string; courseId: string }>;
  enrollment?: CountDelegate & ListDelegate<{ courseId: string }>;
  lessonProgress?: ListDelegate<{ lessonId: string; percent?: number | null; completedAt?: Date | string | null }>;
  cozyConversation?: CountDelegate;
  cozyMessage?: CountDelegate;
  /* PR 3 · ecosistema holístico: solo conteos agregados. */
  experienceReservation?: CountDelegate;
  holisticHouse?: CountDelegate;
  houseProfessionalApplication?: CountDelegate;
  matchInterest?: CountDelegate;
  holisticMatchProfile?: CountDelegate;
  /* PR 4 · mensajería consciente: solo conteos agregados. */
  matchMessage?: CountDelegate;
  matchConversation?: CountDelegate;
  matchReport?: CountDelegate;
  auditLog?: ListDelegate<{
    id: string;
    actorKind: string;
    actorId?: string | null;
    actorEmail?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    customerId?: string | null;
    reason?: string | null;
    createdAt: Date | string;
  }>;
}

export interface MiembrosReporte {
  totalCustomers: number;
  /** Personas distintas con membresía vigente o un grant vigente. */
  activeMembers: number;
  activeMemberships: number;
  expiring30d: number;
}

export interface PublicacionesReporte {
  total: number;
  published: number;
  pending: number;
  hidden: number;
  removed: number;
}

export interface ReportesContenido {
  open: number;
  resolved: number;
  dismissed: number;
}

export interface WaitlistReporte {
  pending: number;
  byPlace: Array<{ label: string; count: number }>;
}

export interface CursoReporte {
  title: string;
  status: string;
  enrollments: number;
  lessons: number;
  completedLessons: number;
  /** 0–100 redondeado; `null` si aún no hay inscripciones en ese curso. */
  progressPercent: number | null;
}

export interface CursosReporte {
  publishedCourses: number;
  enrollments: number;
  completedLessons: number;
  byCourse: CursoReporte[];
}

export interface CozyReporte {
  conversations: number;
  messages: number;
  userMessages: number;
  assistantMessages: number;
}

export interface AuditoriaReporteItem {
  id: string;
  at: string;
  actorKind: string;
  actorLabel: string;
  action: string;
  targetType: string;
  targetId: string | null;
  customerId: string | null;
  reason: string;
}

export interface DashboardReport {
  members: MiembrosReporte | null;
  posts: PublicacionesReporte | null;
  reports: ReportesContenido | null;
  waitlist: WaitlistReporte | null;
  courses: CursosReporte | null;
  cozy: CozyReporte | null;
  audit: AuditoriaReporteItem[] | null;
  holistica: HolisticaReporte | null;
}

/** Conteos reales del ecosistema holístico (PR 2 + PR 3 + PR 4), sin cifras inventadas. */
export interface HolisticaReporte {
  reservas: number;
  casasActivas: number;
  solicitudesPendientes: number;
  matchesMutuos: number;
  perfilesVisibles: number;
  /** PR 4: mensajes publicados en conversaciones conscientes (agregado). */
  mensajes: number;
  /** PR 4: conversaciones activas y bloqueadas (agregados). */
  conversacionesActivas: number;
  conversacionesBloqueadas: number;
  /** PR 4: reportes de conversación pendientes de revisión. */
  reportesPendientes: number;
}

const DAY_MS = 86_400_000;

function reportDb(): ReportDb {
  const base = db as ReportDb;
  return {
    ...base,
    membershipList: base.membership as unknown as ReportDb["membershipList"],
    communityWaitlistList: base.communityWaitlist as unknown as ReportDb["communityWaitlistList"],
    entitlementGrant: (prisma as unknown as ReportDb).entitlementGrant,
    course: (prisma as unknown as ReportDb).course,
    lesson: (prisma as unknown as ReportDb).lesson,
    enrollment: (prisma as unknown as ReportDb).enrollment,
    lessonProgress: (prisma as unknown as ReportDb).lessonProgress,
    cozyConversation: (prisma as unknown as ReportDb).cozyConversation,
    cozyMessage: (prisma as unknown as ReportDb).cozyMessage,
    auditLog: (prisma as unknown as ReportDb).auditLog,
    experienceReservation: (prisma as unknown as ReportDb).experienceReservation,
    holisticHouse: (prisma as unknown as ReportDb).holisticHouse,
    houseProfessionalApplication: (prisma as unknown as ReportDb).houseProfessionalApplication,
    matchInterest: (prisma as unknown as ReportDb).matchInterest,
    holisticMatchProfile: (prisma as unknown as ReportDb).holisticMatchProfile,
    matchMessage: (prisma as unknown as ReportDb).matchMessage,
    matchConversation: (prisma as unknown as ReportDb).matchConversation,
    matchReport: (prisma as unknown as ReportDb).matchReport,
  };
}

async function safeBlock<T>(label: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    console.error(`[dashboard] No se pudo leer ${label}:`, error);
    return null;
  }
}

function ensure<T>(value: T | undefined, label: string): T {
  if (!value) throw new Error(`Sin delegado para ${label}`);
  return value;
}

function customerIds(rows: Array<{ customerId: string }>): Set<string> {
  return new Set(rows.map((row) => row.customerId));
}

function placeLabel(row: {
  ciudad?: string | null;
  estadoRegion?: string | null;
  pais?: string | null;
  ciudadNorm?: string | null;
}): string {
  const parts = [row.ciudad, row.estadoRegion, row.pais]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  if (parts.length > 0) return parts.join(", ");
  if (row.ciudadNorm) {
    return row.ciudadNorm
      .split("|")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .filter(Boolean)
      .join(", ");
  }
  return "Sin ciudad registrada";
}

/** Lee el reporte completo de PR E; cada bloque degrada a `null` por separado. */
export async function loadDashboardReport(
  now: Date = new Date(),
  delegateDb: ReportDb = reportDb(),
): Promise<DashboardReport> {
  const members = await safeBlock("miembros", async (): Promise<MiembrosReporte> => {
    const totalCustomers = await ensure(delegateDb.customer, "clientas").count();
    const vigentes = await ensure(delegateDb.membershipList, "membresías").findMany({
      where: { status: "ACTIVE", endsAt: { gt: now } },
      select: { customerId: true },
    });
    const grants = await ensure(delegateDb.entitlementGrant, "grants").findMany({
      where: {
        revokedAt: null,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { customerId: true },
    });
    const limite = new Date(now.getTime() + 30 * DAY_MS);
    const expiring30d = await ensure(delegateDb.membership, "membresías").count({
      where: { status: "ACTIVE", endsAt: { gte: now, lte: limite } },
    });
    const personas = new Set<string>([...customerIds(vigentes), ...customerIds(grants)]);
    return { totalCustomers, activeMembers: personas.size, activeMemberships: vigentes.length, expiring30d };
  });

  const posts = await safeBlock("publicaciones por estado", async (): Promise<PublicacionesReporte> => {
    const post = ensure(delegateDb.post, "publicaciones");
    const [total, published, pending, hidden, removed] = await Promise.all([
      post.count(),
      post.count({ where: { status: "PUBLISHED" } }),
      post.count({ where: { status: "PENDING" } }),
      post.count({ where: { status: "HIDDEN" } }),
      post.count({ where: { status: "REMOVED" } }),
    ]);
    return { total, published, pending, hidden, removed };
  });

  const reports = await safeBlock("reportes de contenido", async (): Promise<ReportesContenido> => {
    const contentReport = ensure(delegateDb.contentReport, "reportes");
    const [open, resolved, dismissed] = await Promise.all([
      contentReport.count({ where: { status: "OPEN" } }),
      contentReport.count({ where: { status: "RESOLVED" } }),
      contentReport.count({ where: { status: "DISMISSED" } }),
    ]);
    return { open, resolved, dismissed };
  });

  const waitlist = await safeBlock("lista de espera por ciudad", async (): Promise<WaitlistReporte> => {
    const rows = await ensure(delegateDb.communityWaitlistList, "lista de espera").findMany({
      where: { status: "PENDING" },
      select: { ciudad: true, estadoRegion: true, pais: true, ciudadNorm: true },
    });
    const conteos = new Map<string, number>();
    for (const row of rows) {
      const label = placeLabel(row);
      conteos.set(label, (conteos.get(label) ?? 0) + 1);
    }
    const byPlace = [...conteos.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 8);
    return { pending: rows.length, byPlace };
  });

  const courses = await safeBlock("cursos e inscripciones", async (): Promise<CursosReporte> => {
    const [courseRows, enrollmentRows, lessonRows, progressRows] = await Promise.all([
      ensure(delegateDb.course, "cursos").findMany({ select: { id: true, title: true, status: true } }),
      ensure(delegateDb.enrollment, "inscripciones").findMany({ select: { courseId: true } }),
      ensure(delegateDb.lesson, "lecciones").findMany({ select: { id: true, courseId: true } }),
      ensure(delegateDb.lessonProgress, "avance").findMany({
        select: { lessonId: true, percent: true, completedAt: true },
      }),
    ]);

    const courseOfLesson = new Map(lessonRows.map((lesson) => [lesson.id, lesson.courseId]));
    const enrollmentsByCourse = new Map<string, number>();
    for (const row of enrollmentRows) {
      enrollmentsByCourse.set(row.courseId, (enrollmentsByCourse.get(row.courseId) ?? 0) + 1);
    }
    const lessonsByCourse = new Map<string, number>();
    for (const row of lessonRows) {
      lessonsByCourse.set(row.courseId, (lessonsByCourse.get(row.courseId) ?? 0) + 1);
    }
    const completedByCourse = new Map<string, number>();
    const percentByCourse = new Map<string, number>();
    for (const row of progressRows) {
      const courseId = courseOfLesson.get(row.lessonId);
      if (!courseId) continue;
      if (row.completedAt) completedByCourse.set(courseId, (completedByCourse.get(courseId) ?? 0) + 1);
      const percent = row.percent ?? (row.completedAt ? 100 : 0);
      percentByCourse.set(courseId, (percentByCourse.get(courseId) ?? 0) + percent);
    }

    const byCourse: CursoReporte[] = courseRows
      .map((course) => {
        const enrollments = enrollmentsByCourse.get(course.id) ?? 0;
        const lessons = lessonsByCourse.get(course.id) ?? 0;
        const possible = enrollments * lessons;
        const progressPercent =
          possible > 0 ? Math.round(((percentByCourse.get(course.id) ?? 0) / 100 / possible) * 100) : null;
        return {
          title: course.title,
          status: course.status,
          enrollments,
          lessons,
          completedLessons: completedByCourse.get(course.id) ?? 0,
          progressPercent,
        };
      })
      .filter((course) => course.enrollments > 0)
      .sort((a, b) => b.enrollments - a.enrollments || a.title.localeCompare(b.title))
      .slice(0, 8);

    return {
      publishedCourses: courseRows.filter((course) => course.status === "PUBLISHED").length,
      enrollments: enrollmentRows.length,
      completedLessons: progressRows.filter((row) => row.completedAt).length,
      byCourse,
    };
  });

  const cozy = await safeBlock("uso de Cozy", async (): Promise<CozyReporte> => {
    const conversations = await ensure(delegateDb.cozyConversation, "conversaciones de Cozy").count();
    const messages = ensure(delegateDb.cozyMessage, "mensajes de Cozy");
    const [total, userMessages, assistantMessages] = await Promise.all([
      messages.count(),
      messages.count({ where: { role: "user" } }),
      messages.count({ where: { role: "assistant" } }),
    ]);
    return { conversations, messages: total, userMessages, assistantMessages };
  });

  const audit = await safeBlock("auditoría reciente", async (): Promise<AuditoriaReporteItem[]> => {
    const rows = await ensure(delegateDb.auditLog, "auditoría").findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        actorKind: true,
        actorId: true,
        actorEmail: true,
        action: true,
        targetType: true,
        targetId: true,
        customerId: true,
        reason: true,
        createdAt: true,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      at: new Date(row.createdAt).toISOString(),
      actorKind: row.actorKind,
      actorLabel: row.actorEmail ?? row.actorId ?? row.actorKind,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId ?? null,
      customerId: row.customerId ?? null,
      reason: row.reason ?? "",
    }));
  });

  /* PR 3 + PR 4 · ecosistema holístico: cada conteo agregado se pide por separado. */
  const holistica = await safeBlock("ecosistema holístico", async (): Promise<HolisticaReporte> => {
    const [
      reservas,
      casasActivas,
      solicitudesPendientes,
      matchesMutuos,
      perfilesVisibles,
      mensajes,
      conversacionesActivas,
      conversacionesBloqueadas,
      reportesPendientes,
    ] = await Promise.all([
      ensure(delegateDb.experienceReservation, "reservas de experiencias").count(),
      ensure(delegateDb.holisticHouse, "casas holísticas").count({ where: { status: "ACTIVE" } }),
      ensure(delegateDb.houseProfessionalApplication, "solicitudes de casa").count({ where: { status: "PENDING" } }),
      ensure(delegateDb.matchInterest, "intereses de match").count({ where: { status: "MUTUAL" } }),
      ensure(delegateDb.holisticMatchProfile, "perfiles holísticos").count({ where: { isDiscoverable: true } }),
      ensure(delegateDb.matchMessage, "mensajes de match").count({ where: { status: "PUBLISHED" } }),
      ensure(delegateDb.matchConversation, "conversaciones de match").count({ where: { status: "ACTIVE" } }),
      ensure(delegateDb.matchConversation, "conversaciones bloqueadas").count({ where: { status: "BLOCKED" } }),
      ensure(delegateDb.matchReport, "reportes de conversación").count({ where: { status: "PENDING" } }),
    ]);
    return {
      reservas,
      casasActivas,
      solicitudesPendientes,
      matchesMutuos,
      perfilesVisibles,
      mensajes,
      conversacionesActivas,
      conversacionesBloqueadas,
      reportesPendientes,
    };
  });

  return { members, posts, reports, waitlist, courses, cozy, audit, holistica };
}
