/**
 * Cozy · espacio de miembro · Dharma Kadabra 2027
 *
 * Solo pide sesión de `Customer`. El agente de ventas que vive en `/api/cozy`
 * no se toca: esta página es la interfaz del asistente de miembro, que en esta
 * fase responde con el motor local (`lib/member/cozy.ts`) y cita contenido real
 * de la plataforma. Con `FEATURE_DK_COZY_RAG` encendido, el mismo contrato se
 * llenará desde la recuperación del servidor.
 */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/dk/site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { CozyChat } from "@/components/dk/member/cozy-chat";
import { getCustomerSession } from "@/lib/customer-auth";
import { FEATURES } from "@/lib/features";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Cozy · Dharma Kadabra",
  description: "Conversa con Cozy: intenciones, runas, círculos y tu práctica, con fuentes.",
  path: "/mi-cuenta/cozy",
  image: "cuenta",
});

export default async function CozyMemberPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fcozy");

  const ragEnabled = FEATURES.FEATURE_DK_COZY_RAG;

  return (
    <DkToastProvider>
      <SiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="cozy">
          <MemberPageHeader
            kicker="Acompañamiento"
            title="Conversar con"
            accent="Cozy"
            intro="Un espacio para ordenar una intención, encontrar la lección que sigue o preparar una pregunta para el círculo. Cuando te cite algo, te dirá de dónde viene."
            action={<MemberPill tone={ragEnabled ? "ok" : "gold"}>{ragEnabled ? "Con recuperación" : "Vista previa"}</MemberPill>}
          />

          <CozyChat ragEnabled={ragEnabled} />

          {!ragEnabled ? (
            <p className="mt-4 rounded-[20px] border border-dk-linea bg-white/50 px-5 py-4 text-[12px] leading-[1.75] text-dk-humo">
              <strong className="font-semibold text-dk-cafe">Vista previa.</strong> Esta versión
              responde con un motor local: reconoce seis temas del espacio de miembro y cita
              contenido publicado. El motor con recuperación sobre tus materiales se conecta en la
              siguiente fase; hasta entonces, Cozy no guarda nada en el servidor.
            </p>
          ) : null}
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
