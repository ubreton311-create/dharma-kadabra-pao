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
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { CozyChat } from "@/components/dk/member/cozy-chat";
import { CozyReal } from "@/components/dk/member/cozy-real";
import { cozyPageViewer } from "@/lib/cozy/access";
import { cargarDbMatch, cargarDbSugerencias, perfilPropio } from "@/lib/holistica/match-servidor";
import { bloqueContextoCozy, buscarSugerenciasReales, type SugerenciaReal } from "@/lib/holistica/sugerencias";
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

  /* PR 3 · Cozy conectado a la red real de la ciudad de la clienta. */
  const miPerfil = await perfilPropio(await cargarDbMatch(), customerId);
  const red = await buscarSugerenciasReales(await cargarDbSugerencias(), {
    ciudad: miPerfil?.city ?? "",
    limite: 3,
  });
  const sinPropuesta = red.sinDatos;
  const bloque = bloqueContextoCozy(red.sugerencias, red.ciudad);

  const pill = v2On
    ? ragOn
      ? "Conversación persistida · con recuperación"
      : "Conversación persistida"
    : ragOn
      ? "Con recuperación"
      : "Vista previa";

  return (
    <DkToastProvider>
      <AutoSiteHeader />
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

          <section
            aria-labelledby="cozy-red-titulo"
            className="mb-6 rounded-[26px] border border-dk-linea bg-white/70 px-5 py-5 sm:px-7"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
              Red presencial · datos reales
            </p>
            <h2 id="cozy-red-titulo" className="mt-2 font-display text-2xl text-dk-cafe">
              {sinPropuesta
                ? `Todavía no hay una propuesta publicada${red.ciudad ? ` en ${red.ciudad}` : ""}`
                : `Círculos, casas y experiencias${red.ciudad ? ` en ${red.ciudad}` : ""}`}
            </h2>
            <p className="mt-2 max-w-3xl text-[13px] leading-6 text-dk-humo">
              {sinPropuesta
                ? "No encontramos círculos, casas ni experiencias reales para acompañarte por ahora. Cozy no va a inventar fechas, precios ni cupos: puedes dejar tu interés y te avisamos cuando abra."
                : "Cozy solo puede recomendar lo que está publicado en la base; los ejemplos se declaran «Ejemplo / Semilla» y nunca como datos confirmados."}
            </p>
            {!sinPropuesta ? (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {red.sugerencias.map((s: SugerenciaReal) => (
                  <li key={`${s.tipo}-${s.titulo}`} className="rounded-[18px] border border-dk-linea/70 bg-dk-crema/60 px-4 py-3">
                    <span className="block text-[10px] uppercase tracking-[.16em] text-dk-oro-tinta">{s.tipo}</span>
                    <b className="mt-1 block text-[14px] font-semibold text-dk-cafe">{s.titulo}</b>
                    <span className="mt-1 block text-[12px] leading-5 text-dk-humo">{s.detalle}</span>
                    <a className="mt-2 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4" href={`/red-holistica${s.destino}`}>
                      Ver en la red holística
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <a
                href="/red-holistica#lista"
                className="mt-4 inline-flex rounded-full border border-dk-linea bg-white px-4 py-2 text-[12px] font-semibold text-dk-cafe hover:border-dk-oro-tinta"
              >
                Dejar mi interés en la lista de espera
              </a>
            )}
            <p className="mt-4 text-[11px] leading-5 text-dk-humo">
              {miPerfil
                ? `Ciudad de tu perfil holístico: ${miPerfil.showCity ? miPerfil.city || "no compartida" : "oculta por ti"}.`
                : "Aún no tienes perfil holístico; puedes crearlo en el mazo de /red-holistica."}
            </p>
            <details className="mt-3 text-[11px] text-dk-humo">
              <summary className="cursor-pointer font-semibold text-dk-oro-tinta">Lo que Cozy puede y no puede recomendar</summary>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-[11px] leading-5">{bloque}</pre>
            </details>
          </section>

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
