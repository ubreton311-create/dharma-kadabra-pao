/**
 * Privacidad · espacio de miembro · Dharma Kadabra 2027
 *
 * Explica, en el mismo lugar donde se usan, qué se comparte, qué guarda Cozy y
 * qué se queda en el dispositivo. La lista de datos locales se puede borrar
 * desde aquí sin pasar por soporte.
 *
 * No sustituye al aviso legal (`/aviso-de-privacidad`), lo enlaza.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberCard, MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { LocalDataReset } from "@/components/dk/member/local-data-reset";
import { getCustomerSession } from "@/lib/customer-auth";
import { MEMORY_SCOPE } from "@/lib/member/cozy";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Privacidad · Dharma Kadabra",
  description: "Qué compartes, qué guarda Cozy y qué se queda en tu dispositivo.",
  path: "/mi-cuenta/privacidad",
  image: "cuenta",
});

export default async function PrivacidadPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fprivacidad");

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="privacidad">
          <MemberPageHeader
            kicker="Privacidad"
            title="Qué compartes y qué"
            accent="no"
            intro="Sin letra pequeña: aquí está lo que se ve, lo que se guarda y lo que puedes borrar tú misma, ahora mismo."
            action={
              <MemberPill tone="ok">
                <ShieldCheck size={12} aria-hidden="true" /> Sesión privada
              </MemberPill>
            }
          />

          <div className="grid gap-3 lg:grid-cols-2">
            <MemberCard
              eyebrow="Comunidad"
              title="Lo que ven las demás"
              description="Tu nombre visible, tu foto y tu bio se ven según la visibilidad que elijas. Con el perfil en privado, tu nombre aparece como «persona miembro» y nada más."
              footer={
                <Link
                  href="/mi-cuenta/perfil"
                  className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                >
                  Revisar mi perfil →
                </Link>
              }
            />

            <MemberCard
              eyebrow="Moderación"
              title="Publicaciones en revisión"
              description="Si el filtro previo deja algo en revisión, solo tú y el equipo lo ven. Puedes apelar durante quince días; mientras tanto nada se borra y nadie más lo lee."
              footer={
                <Link
                  href="/mi-cuenta/comunidad"
                  className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                >
                  Ir a mi feed →
                </Link>
              }
            />

            <MemberCard
              eyebrow="Correos"
              title="Avisos por correo"
              description="Los avisos de actividad se agrupan y solo se envían si los activaste en tu perfil. La moderación sí es transaccional: si una publicación tuya cambia de estado, te llega igual."
              footer={
                <Link
                  href="/mi-cuenta/perfil"
                  className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                >
                  Cambiar preferencia →
                </Link>
              }
            />

            <MemberCard
              eyebrow="Tus derechos"
              title="Llevarte o borrar tu cuenta"
              description="Puedes pedir una copia de tus datos o el cierre de tu cuenta escribiendo al equipo. Respondemos con el detalle de qué se borra y qué se conserva por obligación fiscal."
              footer={
                <div className="flex flex-wrap gap-3 text-[12px]">
                  <Link href="/paola" className="font-semibold text-dk-oro-tinta underline underline-offset-4">
                    Contactar al equipo
                  </Link>
                  <Link href="/aviso-de-privacidad" className="text-dk-humo underline underline-offset-4">
                    Aviso de privacidad
                  </Link>
                </div>
              }
            />
          </div>

          <section className="mt-4 grid gap-3 lg:grid-cols-2">
            <MemberCard
              eyebrow="Cozy"
              title="Su memoria, en tus manos"
              description="La memoria de Cozy guarda temas, no frases: «hablamos de runas», nunca lo que escribiste. Se apaga desde la conversación y al apagarla se olvida todo."
            >
              <ul className="mt-3 space-y-2">
                {MEMORY_SCOPE.map((item) => (
                  <li key={item.label} className="text-[11.5px] leading-[1.65] text-dk-humo">
                    <span
                      className={
                        item.label.startsWith("Nunca")
                          ? "font-semibold text-[#8a3f28]"
                          : "font-semibold text-dk-cafe"
                      }
                    >
                      {item.label}:
                    </span>{" "}
                    {item.detail}
                  </li>
                ))}
              </ul>
              <Link
                href="/mi-cuenta/cozy"
                className="mt-4 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
              >
                Abrir Cozy →
              </Link>
            </MemberCard>

            <MemberCard
              eyebrow="En tu dispositivo"
              title="Lo que nunca sale de aquí"
              description="La Bitácora, el avance de la Academia, la memoria de Cozy y los círculos guardados viven en el almacenamiento de este navegador. Nada de eso viaja al servidor."
            >
              <LocalDataReset />
            </MemberCard>
          </section>
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
