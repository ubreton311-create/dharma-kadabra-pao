/**
 * Cozy · espacio de miembro · Dharma Kadabra 2027
 *
 * Identidad «Customer» siempre. Con `FEATURE_DK_COZY_V2` encendido, la
 * página conecta con las conversaciones persistidas de la base de datos
 * (`CozyReal`, PR D): listar, crear, renombrar, archivar, borrar y enviar
 * mensajes reales, con panel de memoria consentida cuando
 * `FEATURE_DK_COZY_MEMORY` también está encendido. Con el flag apagado se
 * conserva la vista previa local de siempre.
 *
 * El agente de ventas que vive en `/api/cozy` (tienda) no se toca: esta
 * ruta es la interfaz del asistente de miembro.
 */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/dk/site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { CozyChat } from "@/components/dk/member/cozy-chat";
import { CozyReal } from "@/components/dk/member/cozy-real";
import { cozyPageViewer } from "@/lib/cozy/access";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Cozy · Dharma Kadabra",
  description: "Conversa con Cozy: intenciones, runas, círculos y tu práctica, guardando tus conversaciones en tu cuenta.",
  path: "/mi-cuenta/cozy",
  image: "cuenta",
});

export default async function CozyMemberPage() {
  const { v2On, memoryOn, ragOn, customerId, hasMemoryEntitlement } = await cozyPageViewer();
  if (!customerId) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fcozy");

  const pill = v2On
    ? ragOn
      ? "Conversación persistida · con recuperación"
      : "Conversación persistida"
    : ragOn
      ? "Con recuperación"
      : "Vista previa";

  return (
    <DkToastProvider>
      <SiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="cozy">
          <MemberPageHeader
            kicker="Acompañamiento"
            title="Conversar con"
            accent="Cozy"
            intro={
              v2On
                ? "Un espacio para ordenar una intención, encontrar la lección que sigue o preparar una pregunta para el círculo. Tus conversaciones quedan guardadas en tu cuenta; Cozy no es Paola ni sustituye a una guía humana."
                : "Un espacio para ordenar una intención, encontrar la lección que sigue o preparar una pregunta para el círculo. Cuando te cite algo, te dirá de dónde viene."
            }
            action={<MemberPill tone={v2On ? "ok" : "gold"}>{pill}</MemberPill>}
          />

          {v2On ? (
            <CozyReal memoriaVisible={memoryOn} memoriaConCapacidad={hasMemoryEntitlement} />
          ) : (
            <>
              <CozyChat ragEnabled={ragOn} />
              {!ragOn ? (
                <p className="mt-4 rounded-[20px] border border-dk-linea bg-white/50 px-5 py-4 text-[12px] leading-[1.75] text-dk-humo">
                  <strong className="font-semibold text-dk-cafe">Vista previa.</strong> Esta versión
                  responde con un motor local: reconoce seis temas del espacio de miembro y cita
                  contenido publicado. El chat persistido con proveedor real (DeepSeek → OpenAI)
                  se enciende con <code>FEATURE_DK_COZY_V2</code>; hasta entonces, Cozy no guarda
                  nada en el servidor.
                </p>
              ) : null}
            </>
          )}
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
