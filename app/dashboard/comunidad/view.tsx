/**
 * Dashboard · Comunidad y moderación
 *
 * Una sola pantalla para lo que hay que atender: la cola del filtro previo (con
 * la decisión y su motivo), las apelaciones abiertas, las invitaciones de un
 * solo uso, la lista de espera y quién puede moderar.
 *
 * Solo ADMIN. La lectura de cada bloque degrada por separado: si la base no
 * responde, el panel lo dice y sigue mostrando lo que sí leyó.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { BellRing, Mail, ShieldCheck, Users } from "lucide-react";
import { CommunityModeration } from "../../../components/dashboard/community-moderation";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { listInvites } from "../../../lib/community/invites";
import { listModerationQueue } from "../../../lib/community/moderation";
import { listModerators } from "../../../lib/community/moderators";
import { listWaitlist } from "../../../lib/community/waitlist";
import type {
  CommunityInviteDto,
  CommunityModeratorDto,
  CommunityWaitlistDto,
  ModerationQueueItemDto,
} from "../../../lib/community/types";
import { loadCommunityMetrics } from "../../../lib/dashboard/metrics";
import { FEATURES } from "../../../lib/features";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";

export const dynamic = "force-dynamic";

async function safe<T>(label: string, loader: () => Promise<T>, fallback: T): Promise<{ data: T; failed: boolean }> {
  try {
    return { data: await loader(), failed: false };
  } catch (error) {
    console.error(`[dashboard] No se pudo leer ${label}:`, error);
    return { data: fallback, failed: true };
  }
}

const shortDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("es-MX", {
        day: "2-digit",
        month: "short",
        year: "2-digit",
        timeZone: "America/Tijuana",
      }).format(new Date(value))
    : "—";

export default async function ComunidadDashboardPage() {
  const staff = await getStaffPrincipal();
  if (!staff) redirect("/login?callbackUrl=/dashboard/comunidad");
  if (staff.role !== "ADMIN" || !isRouteAllowedForRole(staff.role, "/dashboard/comunidad")) {
    redirect(DASHBOARD_HOME_BY_ROLE[staff.role]);
  }

  const [queue, invites, waitlist, moderators, metrics] = await Promise.all([
    safe<ModerationQueueItemDto[]>("la cola de moderación", () => listModerationQueue({ limit: 40 }), []),
    safe<CommunityInviteDto[]>("las invitaciones", () => listInvites({ limit: 12 }), []),
    safe<CommunityWaitlistDto[]>("la lista de espera", () => listWaitlist({ status: "PENDING", limit: 12 }), []),
    safe<CommunityModeratorDto[]>("las moderadoras", () => listModerators(), []),
    loadCommunityMetrics(),
  ]);

  const failed = queue.failed || invites.failed || waitlist.failed || moderators.failed;
  const appeals = queue.data.filter((item) => item.appealStatus === "REQUESTED").length;

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
            Comunidad · Moderación
          </p>
          <h1 className="font-display text-4xl text-dk-cafe">El círculo, cuidado</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-dk-humo">
            Lo que el filtro previo dejó en revisión, las apelaciones abiertas y la operación de las
            invitaciones. El feed público sigue apagado: todo esto ocurre dentro de la comunidad
            privada.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs ${
              FEATURES.FEATURE_DK_MODERATION
                ? "border-dk-oro/50 bg-dk-oro/15 text-dk-oro-tinta"
                : "border-dk-linea bg-white text-dk-humo"
            }`}
          >
            {FEATURES.FEATURE_DK_MODERATION ? "Filtro previo activo" : "Filtro previo en pausa"}
          </span>
          <Link
            href="/mi-cuenta/comunidad"
            className="rounded-full border border-dk-linea bg-white px-3 py-1 text-xs text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
          >
            Ver la comunidad como miembro →
          </Link>
        </div>
      </header>

      {failed ? (
        <div role="alert" className="rounded-[26px] border border-[#c8694b]/40 bg-[#f9ece8] px-5 py-4 text-sm text-[#8a3522]">
          Algunos bloques no se pudieron leer (tablas de Fase 2 sin aplicar o base inaccesible). Lo
          que sí cargó se muestra abajo; el resto queda pendiente de revisar.
        </div>
      ) : null}

      <StatGrid>
        <Stat
          label="En revisión"
          value={metrics.pendingPosts ?? "—"}
          hint={queue.data.filter((item) => item.status === "PENDING").length + " en la cola ahora mismo"}
          tone="gold"
        />
        <Stat
          label="Ocultas"
          value={metrics.hiddenPosts ?? "—"}
          hint={metrics.hiddenPosts === null ? "Sin lectura" : "Solo visibles para su autora y el equipo"}
        />
        <Stat
          label="Reportes abiertos"
          value={metrics.openReports ?? "—"}
          hint={appeals > 0 ? `${appeals} apelaciones abiertas` : "Sin apelaciones abiertas"}
          tone={appeals > 0 ? "warn" : "plain"}
        />
        <Stat
          label="Lista de espera"
          value={metrics.waitlistPending ?? "—"}
          hint={`${metrics.invitesUsed ?? 0} invitaciones canjeadas`}
        />
      </StatGrid>

      <section aria-labelledby="dk-cola" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="dk-cola" className="font-display text-2xl text-dk-cafe">
              Cola de moderación
            </h2>
            <p className="mt-1 text-sm text-dk-humo">
              Publicar, ocultar o devolver a revisión. El motivo queda registrado y lo lee la autora.
            </p>
          </div>
          <span className="rounded-full border border-dk-oro/40 bg-white px-3 py-1 text-xs text-dk-humo">
            {queue.data.length} elementos
          </span>
        </div>
        <CommunityModeration items={queue.data} />
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Invitaciones</CardTitle>
              <CardDescription>Un solo uso, con caducidad. El token se ve una vez al crearlo.</CardDescription>
            </div>
            <Mail size={18} className="text-dk-oro-tinta" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {invites.data.length === 0 ? (
              <p className="text-sm leading-6 text-dk-humo">
                No hay invitaciones emitidas. Se crean desde la comunidad con
                {" "}
                <code className="rounded bg-dk-arena px-1.5 py-0.5 text-[11px]">FEATURE_DK_COMMUNITY</code>{" "}
                encendido.
              </p>
            ) : (
              <ul className="divide-y divide-dk-linea text-sm">
                {invites.data.map((invite) => (
                  <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-dk-cafe">{invite.email}</span>
                      <span className="block text-[11px] text-dk-humo">Expira {shortDate(invite.expiresAt)}</span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.14em] ${
                        invite.usedAt
                          ? "bg-[#e4efe2] text-[#2c5a34]"
                          : "bg-dk-arena text-dk-oro-tinta"
                      }`}
                    >
                      {invite.usedAt ? `Usada ${shortDate(invite.usedAt)}` : "Pendiente"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Lista de espera</CardTitle>
              <CardDescription>Quién pidió entrar y todavía no tiene invitación.</CardDescription>
            </div>
            <Users size={18} className="text-dk-oro-tinta" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {waitlist.data.length === 0 ? (
              <p className="text-sm leading-6 text-dk-humo">
                Nadie en espera. La lista se llena desde la landing de la comunidad.
              </p>
            ) : (
              <ul className="divide-y divide-dk-linea text-sm">
                {waitlist.data.map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate text-dk-cafe">{entry.email}</span>
                      <span className="text-[11px] text-dk-humo">{shortDate(entry.createdAt)}</span>
                    </span>
                    {entry.note ? (
                      <span className="mt-1 block text-[11.5px] leading-relaxed text-dk-humo">
                        «{entry.note}»
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Quién puede moderar</CardTitle>
              <CardDescription>
                Permisos acotados y revocables. La ADMIN siempre puede; el resto se concede por persona.
              </CardDescription>
            </div>
            <ShieldCheck size={18} className="text-dk-oro-tinta" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {moderators.data.length === 0 ? (
              <p className="text-sm leading-6 text-dk-humo">
                Sin moderadoras adicionales: solo la administradora atiende la cola.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {moderators.data.map((moderator) => (
                  <li
                    key={moderator.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dk-linea bg-white/70 px-4 py-2.5"
                  >
                    <span>
                      <span className="block text-sm text-dk-cafe">{moderator.displayName}</span>
                      <span className="block text-[11px] text-dk-humo">
                        Desde {shortDate(moderator.grantedAt)} · {moderator.reason || "sin motivo registrado"}
                      </span>
                    </span>
                    <span className="rounded-full bg-dk-arena px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                      {moderator.revokedAt ? "Revocada" : "Activa"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="flex items-start gap-2 rounded-[22px] border border-dk-linea bg-white/60 px-5 py-4 text-[12px] leading-relaxed text-dk-humo">
        <BellRing size={15} className="mt-0.5 shrink-0 text-dk-oro-tinta" aria-hidden="true" />
        Los avisos de moderación a la autora son transaccionales: salen aunque tenga apagados los
        correos de actividad. Los de actividad se agrupan una vez al día desde
        <code className="mx-1 rounded bg-dk-arena px-1.5 py-0.5 text-[11px]">cron/community-digest</code>.
      </p>
    </div>
  );
}
