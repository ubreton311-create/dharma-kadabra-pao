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
