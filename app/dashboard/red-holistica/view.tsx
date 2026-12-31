/**
 * Dashboard · Operación de la Red Holística (`/dashboard/red-holistica`).
 *
 * Panel real del ecosistema persistido: nodos, casas, experiencias, reservas y
 * solicitudes. Solo ADMIN/ENGINEER (guardia de servidor + middleware + RBAC de
 * API). La lectura degrada por separado: sin `db push` se ve el estado honesto
 * «Base pendiente» y las instrucciones para aplicarla, nunca filas fingidas.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { Compass, Database } from "lucide-react";
import { RedHolisticaPanel } from "../../../components/dashboard/red-holistica-panel";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { aPanelVista } from "../../../lib/holistica/panel-view";
import { leerPanelMatch } from "../../../lib/holistica/match-servidor";
import { cargarDbEcosistema, leerPanelHolistico } from "../../../lib/holistica/servidor";
import { contarInteresadasPorCiudad, type ListaEsperaDb } from "../../../lib/holistica/waitlist";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";

export const dynamic = "force-dynamic";

export default async function RedHolisticaPanelPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await getStaffPrincipal();
  if (!staff) redirect("/login?callbackUrl=/dashboard/red-holistica");
  if (
    !["ADMIN", "ENGINEER"].includes(staff.role) ||
    !isRouteAllowedForRole(staff.role, "/dashboard/red-holistica")
  ) {
    redirect(DASHBOARD_HOME_BY_ROLE[staff.role]);
  }

  const [panel, db, match] = await Promise.all([leerPanelHolistico(), cargarDbEcosistema(), leerPanelMatch()]);
  let conteos: Awaited<ReturnType<typeof contarInteresadasPorCiudad>> = null;
  if (db) {
    try {
      conteos = await contarInteresadasPorCiudad(db as unknown as ListaEsperaDb);
    } catch {
      conteos = null;
    }
  }
  const mapaConteos = conteos
    ? Object.fromEntries(conteos.map((c) => [c.ciudadNorm, c.total]))
    : undefined;
  const vista = aPanelVista(panel, mapaConteos);
  const pendientes = vista.solicitudes.filter((s) => s.status === "PENDING").length;
  const porConfirmar = vista.reservas.filter((r) => r.status === "PENDING").length;
  /* PR 4: los accesos directos del sidebar (…?tab=seguridad) preselección su pestaña. */
  const params = await searchParams;
  const tabCrudo = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const tabInicial = ["nodos", "casas", "experiencias", "solicitudes", "reservas", "match", "seguridad"].includes(
    tabCrudo ?? "",
  )
    ? (tabCrudo as "nodos" | "casas" | "experiencias" | "solicitudes" | "reservas" | "match" | "seguridad")
    : "nodos";

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
            Red Holística · Operación
          </p>
          <h1 className="font-display text-4xl text-dk-cafe">La red, en vivo</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-dk-humo">
            Nodos en formación, casas verificadas, experiencias publicadas y las reservas y solicitudes
            que llegan desde el hub público. Los cambios se aplican con validación y guardia de rol.
          </p>
        </div>
        <Link
          href="/red-holistica"
          className="rounded-full border border-dk-linea bg-white px-3 py-1.5 text-xs text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
        >
          Ver el hub público →
        </Link>
      </header>

      {!vista.disponible ? (
        <div role="alert" className="flex items-start gap-3 rounded-[26px] border border-dk-oro/45 bg-dk-arena/50 px-5 py-4 text-sm text-dk-cafe">
          <Database size={17} className="mt-0.5 shrink-0 text-dk-oro-tinta" aria-hidden="true" />
          <p className="leading-6">
            <b>Base pendiente.</b> Aún no hay registros del ecosistema o no se aplicó el esquema.
            Ejecuta <code className="rounded bg-white/70 px-1.5 py-0.5 text-[11px]">npx prisma generate && npx prisma db push</code>{" "}
            y <code className="rounded bg-white/70 px-1.5 py-0.5 text-[11px]">npm run seed:holistica</code>.
            Mientras tanto el hub público muestra únicamente semillas «Ejemplo / Semilla».
          </p>
        </div>
      ) : null}

      <StatGrid>
        <Stat label="Nodos" value={vista.nodos.length} hint={`${vista.nodos.filter((n) => n.status === "ACTIVE").length} activos`} tone="gold" />
        <Stat label="Casas" value={vista.casas.length} hint={`${vista.casas.filter((c) => c.verificada).length} verificadas`} />
        <Stat label="Experiencias" value={vista.experiencias.length} hint={`${vista.experiencias.filter((e) => e.estado === "PUBLISHED").length} publicadas`} />
        <Stat label="Solicitudes" value={vista.solicitudes.length} hint={`${pendientes} por revisar`} tone={pendientes > 0 ? "warn" : "plain"} />
        <Stat label="Reservas" value={vista.reservas.length} hint={`${porConfirmar} por confirmar`} tone={porConfirmar > 0 ? "warn" : "plain"} />
        <Stat label="Matches mutuos" value={match.metricas?.mutuos ?? null} hint="Consentimiento recíproco" tone="gold" />
      </StatGrid>

      <section aria-label="Panel del ecosistema" className="min-w-0">
        <RedHolisticaPanel panel={vista} rol={staff.role} match={match} tabInicial={tabInicial} />
      </section>

      <p className="flex items-start gap-2 rounded-[22px] border border-dk-linea bg-white/60 px-5 py-4 text-[12px] leading-relaxed text-dk-humo">
        <Compass size={15} className="mt-0.5 shrink-0 text-dk-oro-tinta" aria-hidden="true" />
        Las reservas son manuales y sin cobro: no se toca Stripe ni el booking de 77 minutos. Los
        datos de contacto solo se muestran aquí, detrás de sesión ADMIN/ENGINEER.
      </p>
    </div>
  );
}
