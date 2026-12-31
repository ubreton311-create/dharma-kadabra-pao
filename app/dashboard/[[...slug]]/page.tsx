import { notFound, redirect } from "next/navigation";
import AdminPanelPage from "../admin/view";
import AgendaPage from "../agenda/view";
import AgenteMarketingPage from "../agente-marketing/view";
import AgenteVentasPage from "../agente-ventas/view";
import AcademiaDashboardPage from "../academia/view";
import AudioPage from "../audio/view";
import ColaboradoresPage from "../colaboradores/view";
import ComunidadDashboardPage from "../comunidad/view";
import CozyPage from "../cozy/view";
import DisenoPage from "../diseno/view";
import EventsPage from "../eventos/view";
import InfoPage from "../info/view";
import IngenieriaPage from "../ingenieria/view";
import InventarioPage from "../inventario/view";
import MarketingPage from "../marketing/view";
import MembresiasDashboardPage from "../membresias/view";
import { redirectDashboardHome } from "../view";
import PagosPage from "../pagos/view";
import PerfilPage from "../perfil/view";
import PlanesDashboardPage from "../planes/view";
import PosPage from "../pos/view";
import RedHolisticaPanelPage from "../red-holistica/view";
import RedesPage from "../redes/view";
import ReportesDashboardPage from "../reportes/view";
import RunasPage from "../runas/view";
import TourDashboardPage from "../tour/view";
import VentasPage from "../ventas/view";
import VideoPage from "../video/view";

export const dynamic = "force-dynamic";

/**
 * Dashboard catch-all: retains every existing /dashboard URL while making
 * Next.js emit one SSR function for the entire authenticated dashboard.
 */
export default async function DashboardRouter({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const route = (await params).slug?.join("/") ?? "";

  switch (route) {
    case "":
      return redirectDashboardHome();
    case "admin":
      return <AdminPanelPage />;
    case "agenda":
      return <AgendaPage />;
    case "agente-marketing":
      return <AgenteMarketingPage />;
    case "agente-ventas":
      return <AgenteVentasPage />;
    case "academia":
      return <AcademiaDashboardPage />;
    case "audio":
      return <AudioPage />;
    case "colaboradores":
      return <ColaboradoresPage />;
    case "comunidad":
      return <ComunidadDashboardPage />;
    case "cozy":
      return <CozyPage />;
    case "diseno-base":
      redirect("/dashboard/diseno");
    case "diseno":
      return <DisenoPage />;
    case "eventos":
      return <EventsPage />;
    case "info":
      return <InfoPage />;
    case "informacion-general":
      redirect("/dashboard/info");
    case "ingenieria":
      return <IngenieriaPage />;
    case "inventario":
      return <InventarioPage searchParams={searchParams} />;
    case "marketing":
      return <MarketingPage />;
    case "membresias":
      return <MembresiasDashboardPage searchParams={searchParams} />;
    case "planes":
      return <PlanesDashboardPage />;
    case "pagos":
      return <PagosPage />;
    case "panel-administrativo":
      redirect("/dashboard/admin");
    case "pasarela-pagos":
      redirect("/dashboard/pagos");
    case "perfil":
      return <PerfilPage />;
    case "pos":
      return <PosPage />;
    case "red-holistica":
      return <RedHolisticaPanelPage searchParams={searchParams} />;
    case "redes":
      return <RedesPage />;
    case "reportes":
      return <ReportesDashboardPage />;
    case "resumen":
      redirect("/dashboard");
    case "runas":
      return <RunasPage />;
    case "tour":
      return <TourDashboardPage />;
    case "ventas":
      return <VentasPage />;
    case "video":
      return <VideoPage />;
    default:
      notFound();
  }
}
