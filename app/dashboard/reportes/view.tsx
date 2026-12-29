/**
 * Dashboard · Reportes
 *
 * Una lectura honesta del estado del negocio y de la comunidad: cuántas
 * clientas hay, cuántas membresías están vigentes, qué está pasando en el feed
 * y qué falta atender. Sin gráficas inventadas ni proyecciones: cifras del día
 * con su origen a la vista.
 *
 * Cada bloque se lee por separado (`loadCommunityMetrics` devuelve `null` donde
 * no pudo leer), así una tabla que aún no existe no tumba el resto del panel.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, BarChart3, CircleCheck, CircleDashed } from "lucide-react";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { FEATURES, enabledFeatureKeys } from "../../../lib/features";
import { loadCommunityMetrics, metric, type CommunityMetrics } from "../../../lib/dashboard/metrics";
import { prisma } from "../../../lib/prisma";
import { paymentsReady } from "../../../lib/payments";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";

export const dynamic = "force-dynamic";

async function appointmentsLast30Days(): Promise<number | null> {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    return await prisma.appointment.count({ where: { date: { gte: since } } });
  } catch (error) {
    console.error("[dashboard] No se pudieron contar las citas:", error);
    return null;
  }
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-dk-linea/70 py-2.5 last:border-0">
      <dt className="text-sm text-dk-cafe">
        {label}
        {hint ? <span className="block text-[11px] text-dk-humo">{hint}</span> : null}
      </dt>
      <dd className="font-display text-lg tabular-nums text-dk-cafe">{value}</dd>
    </div>
  );
}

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

export default async function ReportesDashboardPage() {
  const staff = await getStaffPrincipal();
  if (!staff) redirect("/login?callbackUrl=/dashboard/reportes");
  if (staff.role !== "ADMIN" || !isRouteAllowedForRole(staff.role, "/dashboard/reportes")) {
    redirect(DASHBOARD_HOME_BY_ROLE[staff.role]);
  }

  const [metrics, appointments] = await Promise.all([loadCommunityMetrics(), appointmentsLast30Days()]);
  const flags = enabledFeatureKeys();
  const pending = (metrics as CommunityMetrics).pendingPosts ?? 0;
  const reports = metrics.openReports ?? 0;
  const unreadable = Object.values(metrics).filter((value) => value === null).length;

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
            muestra una raya, no un cero: un dato ausente no es lo mismo que un dato en cero.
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
            {unreadable} de 9 lecturas no respondieron. Suele ser la base inaccesible o una tabla de
            Fase 2 sin aplicar; el resto del panel sigue siendo válido.
          </span>
        </div>
      ) : null}

      <StatGrid>
        <Stat label="Clientas" value={metric(metrics.customers)} hint="Cuentas en /mi-cuenta" tone="gold" />
        <Stat
          label="Membresías activas"
          value={metric(metrics.activeMemberships)}
          hint="Con acceso vigente hoy"
        />
        <Stat
          label="Citas · 30 días"
          value={metric(appointments)}
          hint="Todas las modalidades"
        />
        <Stat
          label="Reportes abiertos"
          value={metric(metrics.openReports)}
          hint={reports > 0 ? "Requieren decisión" : "Nada pendiente"}
          tone={reports > 0 ? "warn" : "plain"}
        />
      </StatGrid>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Comunidad</CardTitle>
              <CardDescription>Feed privado, sin versión pública.</CardDescription>
            </div>
            <BarChart3 size={18} className="text-dk-oro-tinta" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <dl>
              <Row label="Publicaciones visibles" value={metric(metrics.publishedPosts)} />
              <Row label="En revisión" value={metric(metrics.pendingPosts)} hint="Solo su autora y el equipo" />
              <Row label="Ocultas" value={metric(metrics.hiddenPosts)} />
              <Row label="Moderadoras activas" value={metric(metrics.activeModerators)} />
            </dl>
            <Link
              href="/dashboard/comunidad"
              className="mt-3 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
            >
              Abrir la cola de moderación →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Acceso</CardTitle>
            <CardDescription>Invitaciones y lista de espera.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl>
              <Row label="Invitaciones canjeadas" value={metric(metrics.invitesUsed)} />
              <Row label="En lista de espera" value={metric(metrics.waitlistPending)} />
              <Row
                label="Pendientes de moderar"
                value={metric(pending)}
                hint={pending > 0 ? "Entra a la cola para decidir" : "La cola está vacía"}
              />
            </dl>
            <Link
              href="/dashboard/membresias"
              className="mt-3 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
            >
              Ver membresías y altas →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Estado del sistema</CardTitle>
            <CardDescription>Lo que condiciona las cifras de arriba.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-dk-linea/60">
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
                label="Filtro previo"
                detail={FEATURES.FEATURE_DK_MODERATION ? "Activo" : "En pausa; todo se publica"}
              />
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-dk-humo">
              Flags encendidos en este entorno: {flags.length === 0 ? "ninguno" : flags.join(", ")}.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
