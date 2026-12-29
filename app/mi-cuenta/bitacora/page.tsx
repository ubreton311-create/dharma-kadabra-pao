/**
 * Bitácora · espacio de miembro · Dharma Kadabra 2027
 *
 * Cuaderno privado: la consigna del día se calcula en el servidor y las
 * entradas se quedan en el dispositivo. No hay persistencia en la nube en esta
 * fase, y la página lo dice en voz alta para que nadie suponga lo contrario.
 */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/dk/site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { JournalView } from "@/components/dk/member/journal-view";
import { getCustomerSession } from "@/lib/customer-auth";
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
      <SiteHeader />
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
