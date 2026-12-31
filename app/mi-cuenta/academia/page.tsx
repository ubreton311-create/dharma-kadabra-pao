/**
 * Academia · espacio de miembro · Dharma Kadabra 2027
 *
 * Catálogo editorial (tres cursos, doce lecciones) con avance en el
 * dispositivo. La página solo pide sesión de `Customer`: el contenido es de
 * consulta; cuando `FEATURE_DK_ACADEMIA` se encienda, las lecciones y el
 * progreso llegarán del servidor con el mismo contrato.
 */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { AcademiaView } from "@/components/dk/member/academia-view";
import { AcademiaListado } from "@/components/dk/member/academia-listado";
import { getCustomerSession } from "@/lib/customer-auth";
import { academiaPageViewer } from "@/lib/academia/access";
import { FEATURES } from "@/lib/features";
import { TOTAL_LESSONS, TOTAL_MINUTES } from "@/lib/member/academia";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Academia · Dharma Kadabra",
  description: "Cursos cortos de símbolo, runas y ciclos, con avance propio.",
  path: "/mi-cuenta/academia",
  image: "cuenta",
});

export default async function AcademiaPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Facademia");

  // Fase lógica PR C: con el flag encendido, catálogo, inscripción y avance
  // son reales (base). Apagado, se conserva la vista editorial local.
  const viewer = await academiaPageViewer();
  if (viewer.featureOn) {
    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="min-h-screen bg-dk-crema text-dk-cafe">
          <MemberShell active="academia">
            <MemberPageHeader
              kicker="Estudio"
              title="La Academia"
              accent="de la casa"
              intro="Cursos cortos para acompañar la práctica. Tu avance se guarda con tu cuenta y viaja contigo entre dispositivos."
              action={
                <MemberPill tone={viewer.hasAcademiaAccess ? "ok" : "gold"}>
                  {viewer.hasAcademiaAccess ? "Con cuenta de alumna" : "Cursos con membresía"}
                </MemberPill>
              }
            />

            <AcademiaListado customerId={viewer.customerId} tieneAcceso={viewer.hasAcademiaAccess} />

            <p className="mt-4 rounded-[20px] border border-dk-linea bg-white/50 px-5 py-4 text-[12px] leading-[1.75] text-dk-humo">
              <strong className="font-semibold text-dk-cafe">Sobre tu avance.</strong> Se guarda en
              el servidor con tu cuenta: marca una lección como completada y el porcentaje se
              calcula aquí mismo. Las lecciones con candado se abren al inscribirte (los cursos
              premium piden la membresía anual).
            </p>
          </MemberShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="academia">
          <MemberPageHeader
            kicker="Estudio"
            title="La Academia"
            accent="de la casa"
            intro={`Tres cursos cortos y ${TOTAL_LESSONS} lecciones de ${TOTAL_MINUTES} minutos en total. Sin exámenes: se marca lo visto y se vuelve cuando haga falta.`}
            action={
              <MemberPill tone={FEATURES.FEATURE_DK_ACADEMIA ? "ok" : "neutral"}>
                {FEATURES.FEATURE_DK_ACADEMIA ? "Con cuenta de alumna" : "Avance en este dispositivo"}
              </MemberPill>
            }
          />

          <AcademiaView />

          <p className="mt-4 rounded-[20px] border border-dk-linea bg-white/50 px-5 py-4 text-[12px] leading-[1.75] text-dk-humo">
            <strong className="font-semibold text-dk-cafe">Sobre tu avance.</strong> En esta fase se
            guarda en tu navegador, no en el servidor: si cambias de dispositivo empiezas de cero.
            Cuando la Academia tenga cuenta de alumna, el avance viajará contigo y no se perderá.
          </p>
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
