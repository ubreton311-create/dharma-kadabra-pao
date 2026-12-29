/**
 * Dashboard · Reportes
 *
 * Una lectura honesta del estado del negocio y de la comunidad. Esta vista
 * conserva **solo las cifras clave** (miembros activos, publicaciones, reportes
 * abiertos, membresías por vencer y uso de Cozy); los desgloses viven en
 * `/dashboard/comunidad` y `/dashboard/membresias`, que es donde se actúa.
 * Sin gráficas inventadas ni proyecciones: cifras del día con su origen a la
 * vista, y una raya donde no hubo lectura.
 *
 * Cada bloque se lee por separado (`loadCommunityMetrics` devuelve `null` donde
 * no pudo leer), así una tabla que aún no existe no tumba el resto del panel.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CircleCheck, CircleDashed } from "lucide-react";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { FEATURES, enabledFeatureKeys } from "../../../lib/features";
import { loadCommunityMetrics, metric } from "../../../lib/dashboard/metrics";
import { paymentsReady } from "../../../lib/payments";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";

export const dynamic = "force-dynamic";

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

  const metrics = await loadCommunityMetrics();
  const flags = enabledFeatureKeys();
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

      <StatGrid columns={5}>
        <Stat
          label="Miembros activos"
          value={metric(metrics.activeMemberships)}
          hint="Membresías con acceso vigente hoy"
          tone="gold"
        />
        <Stat label="Publicaciones" value={metric(metrics.publishedPosts)} hint="Visibles en el feed" />
        <Stat
          label="Reportes abiertos"
          value={metric(metrics.openReports)}
          hint={reports > 0 ? "Requieren decisión" : "Nada pendiente"}
          tone={reports > 0 ? "warn" : "plain"}
        />
        {/* Raya, no cero: la cifra depende del cálculo de renovaciones, que no vive aquí. */}
        <Stat label="Membresías por vencer" value="—" hint="Aún sin lectura en este panel" />
        {/* Cozy no registra uso por conversación; no se inventa un número. */}
        <Stat label="Uso de Cozy" value="—" hint="Cozy no registra uso todavía" />
      </StatGrid>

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
                label="Filtro previo"
                detail={FEATURES.FEATURE_DK_MODERATION ? "Activo" : "En pausa; todo se publica"}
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
                  {metric(metrics.pendingPosts)} en revisión · {metric(metrics.openReports)} reportes abiertos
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
                  {metric(metrics.invitesUsed)} invitaciones canjeadas · {metric(metrics.waitlistPending)} en lista de
                  espera
                </p>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
