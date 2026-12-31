/**
 * Dashboard · Reportes · Fase lógica PR E
 *
 * Lectura real y agregada del negocio y de la comunidad desde la base:
 * miembros (membresía o grant vigente), publicaciones por estado, reportes
 * abiertos/resueltos, membresías por vencer (30 días), lista de espera por
 * ciudad/país, cursos con inscripciones y avance agregado, uso de Cozy por
 * conteos y los últimos eventos de auditoría.
 *
 * Cada bloque se lee por separado (`loadDashboardReport` devuelve `null`
 * donde no pudo leer) y se pinta «—»: un dato ausente no es un cero. Ningún
 * bloque selecciona contenido privado: de Cozy solo se cuentan filas por
 * rol y la bitácora no se consulta.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CircleCheck, CircleDashed } from "lucide-react";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { FEATURES, enabledFeatureKeys } from "../../../lib/features";
import { loadCommunityMetrics, loadDashboardReport, metric } from "../../../lib/dashboard/metrics";
import { paymentsReady } from "../../../lib/payments";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";

export const dynamic = "force-dynamic";

const AUDIT_DATE = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Tijuana",
});

function Status({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  const Icon = ok ? CircleCheck : CircleDashed;
  return (
    <li className="flex items-start gap-2.5 py-2">
      <Icon
        size={16}
        aria-hidden="true"
        className={`mt-0.5 shrink-0 ${ok ? "text-[#2c5a34]" : "text-dk-humo/70"}`}
      />
      <span>
        <span className="block text-sm text-dk-cafe">{label}</span>
        <span className="block text-[11px] leading-snug text-dk-humo">{detail}</span>
      </span>
    </li>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3 border-b border-dk-linea/60 py-2 last:border-0">
      <span className="text-[13px] text-dk-humo">{label}</span>
      <span className="text-[13px] font-semibold tabular-nums text-dk-cafe">{value}</span>
    </li>
  );
}

export default async function ReportesDashboardPage() {
  const staff = await getStaffPrincipal();
  if (!staff) redirect("/login?callbackUrl=/dashboard/reportes");
  if (staff.role !== "ADMIN" || !isRouteAllowedForRole(staff.role, "/dashboard/reportes")) {
    redirect(DASHBOARD_HOME_BY_ROLE[staff.role]);
  }

  const [report, metrics] = await Promise.all([loadDashboardReport(), loadCommunityMetrics()]);
  const flags = enabledFeatureKeys();
  const blocks = [report.members, report.posts, report.reports, report.waitlist, report.courses, report.cozy, report.audit, report.holistica];
  const unreadable = blocks.filter((block) => block === null).length;

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
            Reportes · Lectura del día
          </p>
          <h1 className="font-display text-4xl text-dk-cafe">Dónde estamos</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-dk-humo">
            Cifras del negocio y de la comunidad, tal como están ahora. Si una lectura falla se
            muestra una raya, no un cero. Todo es agregado: no se lee el texto de la bitácora ni de
            las conversaciones de Cozy.
          </p>
        </div>
        <span className="rounded-full border border-dk-linea bg-white px-3 py-1 text-xs text-dk-humo">
          {new Intl.DateTimeFormat("es-MX", {
            dateStyle: "long",
            timeStyle: "short",
            timeZone: "America/Tijuana",
          }).format(new Date())}
        </span>
      </header>

      {unreadable > 0 ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-[26px] border border-[#c8694b]/40 bg-[#f9ece8] px-5 py-4 text-sm leading-6 text-[#8a3522]">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {unreadable} de {blocks.length} lecturas no respondieron. Suele ser la base inaccesible o una tabla
            aún sin aplicar; el resto del panel sigue siendo válido.
          </span>
        </div>
      ) : null}

      <StatGrid columns={5}>
        <Stat
          label="Miembros activos"
          value={metric(report.members?.activeMembers ?? null)}
          hint={
            report.members
              ? `De ${metric(report.members.totalCustomers)} clientas · membresía o grant vigente`
              : "Sin lectura"
          }
          tone="gold"
        />
        <Stat
          label="Publicaciones"
          value={metric(report.posts?.total ?? null)}
          hint={
            report.posts
              ? `${metric(report.posts.published)} publicadas · ${metric(report.posts.pending)} en revisión`
              : "Sin lectura"
          }
        />
        <Stat
          label="Reportes abiertos"
          value={metric(report.reports?.open ?? null)}
          hint={
            report.reports
              ? `${metric(report.reports.resolved)} resueltos · ${metric(report.reports.dismissed)} descartados`
              : "Sin lectura"
          }
          tone={report.reports && report.reports.open > 0 ? "warn" : "plain"}
        />
        <Stat
          label="Membresías por vencer"
          value={metric(report.members?.expiring30d ?? null)}
          hint={report.members ? "Vencen en los próximos 30 días" : "Sin lectura"}
        />
        <Stat
          label="Uso de Cozy"
          value={metric(report.cozy?.conversations ?? null)}
          hint={
            report.cozy
              ? `${metric(report.cozy.messages)} mensajes guardados · solo conteos`
              : "Sin lectura"
          }
        />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Publicaciones por estado</CardTitle>
            <CardDescription>Posts de la comunidad, tal como están hoy.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul>
              <Row label="Publicadas" value={metric(report.posts?.published ?? null)} />
              <Row label="En revisión" value={metric(report.posts?.pending ?? null)} />
              <Row label="Ocultas" value={metric(report.posts?.hidden ?? null)} />
              <Row label="Retiradas" value={metric(report.posts?.removed ?? null)} />
              <Row label="Total" value={metric(report.posts?.total ?? null)} />
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Reportes de contenido</CardTitle>
            <CardDescription>Un contador no decide: resuelve una persona.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul>
              <Row label="Abiertos" value={metric(report.reports?.open ?? null)} />
              <Row label="Resueltos" value={metric(report.reports?.resolved ?? null)} />
              <Row label="Descartados" value={metric(report.reports?.dismissed ?? null)} />
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-dk-humo">
              La cola de decisión vive en{" "}
              <Link href="/dashboard/comunidad" className="font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline">
                /dashboard/comunidad
              </Link>
              .
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lista de espera por ciudad</CardTitle>
            <CardDescription>Personas en espera (`CommunityWaitlist`), por lugar.</CardDescription>
          </CardHeader>
          <CardContent>
            {report.waitlist ? (
              report.waitlist.pending === 0 ? (
                <p className="text-[13px] text-dk-humo">Sin personas en espera por ahora.</p>
              ) : (
                <>
                  <ul>
                    {report.waitlist.byPlace.map((place) => (
                      <Row key={place.label} label={place.label} value={metric(place.count)} />
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] text-dk-humo">
                    {metric(report.waitlist.pending)} en espera en total.
                  </p>
                </>
              )
            ) : (
              <p className="text-[13px] text-dk-humo">Sin lectura.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Cursos, inscripciones y avance</CardTitle>
            <CardDescription>Agregado por curso; sin datos de ninguna alumna en particular.</CardDescription>
          </CardHeader>
          <CardContent>
            {report.courses ? (
              <>
                <p className="text-[13px] text-dk-cafe">
                  {metric(report.courses.publishedCourses)} cursos publicados ·{" "}
                  {metric(report.courses.enrollments)} inscripciones ·{" "}
                  {metric(report.courses.completedLessons)} lecciones completadas
                </p>
                {report.courses.byCourse.length === 0 ? (
                  <p className="mt-3 text-[13px] text-dk-humo">Aún sin inscripciones en los cursos.</p>
                ) : (
                  <ul className="mt-2">
                    {report.courses.byCourse.map((course) => (
                      <li
                        key={course.title}
                        className="flex flex-wrap items-baseline justify-between gap-2 border-b border-dk-linea/60 py-2 last:border-0"
                      >
                        <span className="text-[13px] font-medium text-dk-cafe">{course.title}</span>
                        <span className="text-[12px] tabular-nums text-dk-humo">
                          {metric(course.enrollments)} inscripciones · {metric(course.completedLessons)} lecciones ·{" "}
                          {course.progressPercent === null ? "—" : `${course.progressPercent}%`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="text-[13px] text-dk-humo">Sin lectura.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Uso de Cozy</CardTitle>
            <CardDescription>Conteos por rol; nunca el contenido de una conversación.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul>
              <Row label="Conversaciones" value={metric(report.cozy?.conversations ?? null)} />
              <Row label="Mensajes" value={metric(report.cozy?.messages ?? null)} />
              <Row label="De la clienta" value={metric(report.cozy?.userMessages ?? null)} />
              <Row label="De Cozy" value={metric(report.cozy?.assistantMessages ?? null)} />
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ecosistema holístico</CardTitle>
          <CardDescription>
            Reservas de experiencias, casas activas, solicitudes y matches mutuos. Conteos reales;
            si una tabla aún no se aplicó, se muestra una raya y no un cero.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-x-8 sm:grid-cols-2">
            <ul>
              <Row label="Reservas de experiencias" value={metric(report.holistica?.reservas ?? null)} />
              <Row label="Casas activas" value={metric(report.holistica?.casasActivas ?? null)} />
              <Row label="Solicitudes pendientes" value={metric(report.holistica?.solicitudesPendientes ?? null)} />
            </ul>
            <ul>
              <Row label="Matches mutuos" value={metric(report.holistica?.matchesMutuos ?? null)} />
              <Row label="Perfiles visibles (opt-in)" value={metric(report.holistica?.perfilesVisibles ?? null)} />
              <Row label="Mensajes conscientes publicados" value={metric(report.holistica?.mensajes ?? null)} />
              <Row label="Conversaciones activas / bloqueadas" value={report.holistica ? `${report.holistica.conversacionesActivas} / ${report.holistica.conversacionesBloqueadas}` : "—"} />
              <Row label="Reportes de conversación pendientes" value={metric(report.holistica?.reportesPendientes ?? null)} />
              <li className="pt-2 text-[11px] leading-relaxed text-dk-humo">
                Desglose por intención y ciudad en{" "}
                <Link href="/dashboard/red-holistica" className="font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline">
                  /dashboard/red-holistica
                </Link>
                .
              </li>
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Auditoría reciente</CardTitle>
          <CardDescription>
            Últimos eventos registrados (altas, revocaciones y decisiones de moderación). Solo
            lectura; nada se edita desde aquí.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {report.audit ? (
            report.audit.length === 0 ? (
              <p className="text-[13px] text-dk-humo">Aún no hay eventos registrados.</p>
            ) : (
              <ul className="divide-y divide-dk-linea/60">
                {report.audit.map((event) => (
                  <li key={event.id} className="grid gap-1 py-2.5 sm:grid-cols-[150px_180px_1fr] sm:gap-3">
                    <time dateTime={event.at} className="text-[11px] tabular-nums text-dk-humo">
                      {AUDIT_DATE.format(new Date(event.at))}
                    </time>
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-semibold text-dk-cafe">{event.action}</span>
                      <span className="block truncate text-[11px] text-dk-humo">
                        {event.targetType}
                        {event.targetId ? ` · ${event.targetId.slice(0, 12)}…` : ""} · {event.actorLabel}
                      </span>
                    </span>
                    <span className="line-clamp-2 text-[12px] leading-relaxed text-dk-humo">
                      {event.reason || "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <p className="text-[13px] text-dk-humo">Sin lectura de auditoría.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Estado del sistema</CardTitle>
            <CardDescription>Lo que condiciona las cifras de arriba.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-x-8 sm:grid-cols-2">
              <Status
                ok={unreadable === 0}
                label="Base de datos"
                detail={unreadable === 0 ? "Todas las lecturas respondieron" : `${unreadable} lecturas sin respuesta`}
              />
              <Status
                ok={paymentsReady()}
                label="Cobro en línea"
                detail={paymentsReady() ? "Stripe configurado" : "Stripe pendiente; se registra a mano"}
              />
              <Status
                ok={FEATURES.FEATURE_DK_COMMUNITY}
                label="Comunidad"
                detail={FEATURES.FEATURE_DK_COMMUNITY ? "Encendida en este entorno" : "Apagada por flag"}
              />
              <Status
                ok={FEATURES.FEATURE_DK_MODERATION}
                label="Moderación"
                detail={FEATURES.FEATURE_DK_MODERATION ? "Activa (filtro y cola)" : "En pausa; la cola no se opera"}
              />
              <Status
                ok={FEATURES.FEATURE_DK_OPEN_BETA}
                label="Beta abierta"
                detail={
                  FEATURES.FEATURE_DK_OPEN_BETA
                    ? "Modo beta abierto activo: sesión válida basta, sin membresía ni grant"
                    : "Apagada: mandan membresía y grants"
                }
              />
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-dk-humo">
              Flags encendidos en este entorno: {flags.length === 0 ? "ninguno" : flags.join(", ")}.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Dónde se actúa</CardTitle>
            <CardDescription>Los desgloses completos tienen su propia pantalla.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              <li>
                <Link
                  href="/dashboard/comunidad"
                  className="text-[13px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                >
                  Cola de moderación y grupos →
                </Link>
                <p className="mt-1 text-[11px] leading-snug text-dk-humo">
                  {metric(report.posts?.pending ?? null)} en revisión · {metric(report.reports?.open ?? null)} reportes abiertos
                </p>
              </li>
              <li>
                <Link
                  href="/dashboard/membresias"
                  className="text-[13px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                >
                  Membresías, altas e invitaciones →
                </Link>
                <p className="mt-1 text-[11px] leading-snug text-dk-humo">
                  {metric(metrics.invitesUsed)} invitaciones canjeadas · {metric(report.waitlist?.pending ?? metrics.waitlistPending)} en lista de espera
                </p>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
