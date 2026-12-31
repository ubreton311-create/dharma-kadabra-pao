/**
 * Bitácora · espacio de miembro · Dharma Kadabra 2027
 *
 * Cuaderno privado: la consigna del día se calcula en el servidor y las
 * entradas se quedan en el dispositivo. No hay persistencia en la nube en esta
 * fase, y la página lo dice en voz alta para que nadie suponga lo contrario.
 */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { JournalView } from "@/components/dk/member/journal-view";
import { JournalRealView } from "@/components/dk/member/journal-real";
import { getCustomerSession } from "@/lib/customer-auth";
import { journalPageViewer } from "@/lib/journal/access";
import { listarEntradas } from "@/lib/journal/service";
import { promptOfDay } from "@/lib/member/circles";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Bitácora · Dharma Kadabra",
  description: "Tu cuaderno de prácticas: consigna del día, entradas y racha.",
  path: "/mi-cuenta/bitacora",
  image: "cuenta",
});

export default async function BitacoraPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fbitacora");

  // Fase lógica PR C: con el flag encendido, la bitácora persiste en la base
  // (aislada por cuenta). Apagado, se conserva el cuaderno local editorial.
  const viewer = await journalPageViewer();
  if (viewer.featureOn) {
    const nowReal = new Date();
    const promptReal = promptOfDay(nowReal);
    const todayReal = new Intl.DateTimeFormat("es-MX", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "America/Tijuana",
    }).format(nowReal);

    let iniciales: Awaited<ReturnType<typeof listarEntradas>> = [];
    let falloLectura = false;
    if (viewer.customerId && viewer.hasAccess) {
      try {
        iniciales = await listarEntradas(viewer.customerId);
      } catch (error) {
        console.error("[bitacora] No se pudo leer la bitácora real:", error);
        falloLectura = true;
      }
    }

    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="min-h-screen bg-dk-crema text-dk-cafe">
          <MemberShell active="bitacora">
            <MemberPageHeader
              kicker={`Bitácora · ${todayReal}`}
              title="Tu cuaderno"
              accent="privado"
              intro="Un lugar para dejar lo que no cabe en una conversación. Tus entradas se guardan con tu cuenta, solo para ti."
              action={
                <MemberPill tone={viewer.hasAccess ? "ok" : "gold"}>
                  {viewer.hasAccess ? "Guardado en tu cuenta" : "Requiere membresía"}
                </MemberPill>
              }
            />

            {viewer.customerId && viewer.hasAccess ? (
              <JournalRealView
                prompt={promptReal}
                iniciales={iniciales.map((e) => ({
                  ...e,
                  createdAt: e.createdAt.toISOString(),
                  updatedAt: e.updatedAt.toISOString(),
                }))}
                falloLectura={falloLectura}
              />
            ) : (
              <div className="rounded-[26px] border border-dk-linea bg-white/60 px-6 py-8">
                <h2 className="font-serif text-[1.4rem] text-dk-cafe">La bitácora es parte de tu membresía</h2>
                <p className="mt-2 max-w-[56ch] text-[13px] leading-[1.75] text-dk-humo">
                  Tu cuaderno privado persiste con tu cuenta y nadie más puede leerlo. Activa la
                  membresía anual para empezar a escribir.
                </p>
                <a
                  href="/mi-cuenta/membresia"
                  className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-full border border-dk-oro bg-dk-oro px-5 text-[11px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105"
                >
                  Ver la membresía
                </a>
              </div>
            )}

            <p className="mt-4 rounded-[20px] border border-dk-linea bg-white/50 px-5 py-4 text-[12px] leading-[1.75] text-dk-humo">
              <strong className="font-semibold text-dk-cafe">Privacidad.</strong> Estas entradas se
              guardan en tu cuenta y solo las ves tú: no salen a notificaciones, analítica ni a
              Cozy. Puedes exportar todo en JSON o borrar tu bitácora desde aquí mismo.
            </p>
          </MemberShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const now = new Date();
  const prompt = promptOfDay(now);
  const today = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Tijuana",
  }).format(now);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="bitacora">
          <MemberPageHeader
            kicker={`Bitácora · ${today}`}
            title="Tu cuaderno"
            accent="privado"
            intro="Un lugar para dejar lo que no cabe en una conversación. Escribe poco, vuelve seguido: lo que se registra se puede mirar después."
            action={<MemberPill tone="neutral">Solo en tu dispositivo</MemberPill>}
          />

          <JournalView prompt={prompt} />

          <p className="mt-4 rounded-[20px] border border-dk-linea bg-white/50 px-5 py-4 text-[12px] leading-[1.75] text-dk-humo">
            <strong className="font-semibold text-dk-cafe">Privacidad.</strong> Estas entradas no se
            envían al servidor ni las lee Cozy. Se guardan en el almacenamiento del navegador; si
            borras los datos del sitio o cambias de dispositivo, desaparecen. Puedes exportar o
            borrar todo desde este mismo cuaderno.
          </p>
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
