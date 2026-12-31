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
import {
  CARGAS_COZY_IDS,
  ETIQUETAS_CARGA,
  bloqueContextoCozy,
  buscarSugerenciasReales,
  respuestaCalidaPorCarga,
  type SugerenciaReal,
} from "@/lib/holistica/sugerencias";
import {
  generarSeguimientosPendientes,
  listarSeguimientos,
  type FollowupDb,
} from "@/lib/holistica/cozy-followup";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Cozy · Dharma Kadabra",
  description: "Conversa con Cozy: intenciones, runas, círculos y tu práctica, guardando tus conversaciones en tu cuenta.",
  path: "/mi-cuenta/cozy",
  image: "cuenta",
});

/** Destino de una sugerencia: externa tal cual, ruta propia tal cual, ancla del hub con prefijo. */
function destinoSugerencia(s: SugerenciaReal): { href: string; externo: boolean } {
  if (/^https?:\/\//i.test(s.destino)) return { href: s.destino, externo: true };
  if (s.destino.startsWith("/")) return { href: s.destino, externo: false };
  return { href: `/red-holistica${s.destino}`, externo: false };
}

const TIPO_SUGERENCIA_LABEL: Record<string, string> = {
  experiencia: "Experiencia",
  casa: "Casa",
  circulo: "Círculo",
  nodo: "Nodo de ciudad",
  curso: "Curso",
  profesional: "Profesional / Casa verificada",
  espera: "Lista de espera",
};

export default async function CozyMemberPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { v2On, memoryOn, ragOn, customerId, hasMemoryEntitlement } = await cozyPageViewer();
  if (!customerId) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fcozy");

  const params = searchParams ? await searchParams : {};
  const cargaParam = Array.isArray(params.carga) ? params.carga[0] : params.carga;
  const cargaSeleccionada = cargaParam && CARGAS_COZY_IDS.includes(cargaParam) ? cargaParam : "";

  /* PR 3 · Cozy conectado a la red real de la ciudad de la clienta. */
  const dbMatch = await cargarDbMatch();
  const miPerfil = await perfilPropio(dbMatch, customerId);
  const dbSugerencias = await cargarDbSugerencias();
  const red = await buscarSugerenciasReales(dbSugerencias, {
    ciudad: miPerfil?.city ?? "",
    limite: 3,
  });
  const sinPropuesta = red.sinDatos;
  const bloque = bloqueContextoCozy(red.sugerencias, red.ciudad);

  /* PR 6 · chip de carga: respuesta cálida + tarjetas reales de esa carga. */
  const porCarga = cargaSeleccionada
    ? await buscarSugerenciasReales(dbSugerencias, {
        carga: cargaSeleccionada,
        ciudad: miPerfil?.city ?? "",
        limite: 3,
      })
    : null;

  /* PR 6 · follow-up proactivo y respetuoso: al abrir Cozy se genera (una
     sola vez por hecho y solo si no hay otro pendiente) y se muestra la
     pregunta «¿Cómo te sentiste después de…?» con un siguiente paso real. */
  let seguimientoPendiente: Awaited<ReturnType<typeof listarSeguimientos>>[number] | null = null;
  try {
    const dbFollowup = (dbMatch as unknown as FollowupDb | null) ?? null;
    if (dbFollowup) {
      await generarSeguimientosPendientes(dbFollowup, customerId);
      const seguimientos = await listarSeguimientos(dbFollowup, customerId);
      seguimientoPendiente = seguimientos.find((n) => !n.readAt) ?? null;
    }
  } catch {
    /* Sin seguimiento legible, la página sigue: el aviso no es obligatorio. */
  }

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

          {seguimientoPendiente ? (
            <section
              aria-labelledby="cozy-seguimiento-titulo"
              className="mb-6 rounded-[26px] border border-dk-linea bg-white/70 px-5 py-5 sm:px-7"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
                Cozy · seguimiento
              </p>
              <h2 id="cozy-seguimiento-titulo" className="mt-2 font-display text-2xl text-dk-cafe">
                {seguimientoPendiente.title}
              </h2>
              <p className="mt-2 max-w-3xl text-[13px] leading-6 text-dk-humo">
                {seguimientoPendiente.body}
              </p>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">
                Un siguiente paso posible
              </p>
              {!sinPropuesta ? (
                <ul className="mt-2 grid gap-3 sm:grid-cols-2">
                  {red.sugerencias.map((s: SugerenciaReal) => {
                    const destino = destinoSugerencia(s);
                    return (
                      <li key={`${s.tipo}-${s.titulo}`} className="rounded-[18px] border border-dk-linea/70 bg-dk-crema/60 px-4 py-3">
                        <span className="block text-[10px] uppercase tracking-[.16em] text-dk-oro-tinta">
                          {TIPO_SUGERENCIA_LABEL[s.tipo] ?? s.tipo}
                        </span>
                        <b className="mt-1 block text-[14px] font-semibold text-dk-cafe">{s.titulo}</b>
                        <span className="mt-1 block text-[12px] leading-5 text-dk-humo">{s.detalle}</span>
                        <a
                          className="mt-2 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4"
                          href={destino.href}
                          {...(destino.externo ? { target: "_blank", rel: "noreferrer noopener" } : {})}
                        >
                          Ver detalle
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <a
                  href="/red-holistica#lista"
                  className="mt-2 inline-flex rounded-full border border-dk-linea bg-white px-4 py-2 text-[12px] font-semibold text-dk-cafe hover:border-dk-oro-tinta"
                >
                  Dejar mi interés en la lista de espera
                </a>
              )}
              <p className="mt-4 text-[11px] leading-5 text-dk-humo">
                Responde abajo en el chat, con tus palabras. Este aviso se marca como leído desde{" "}
                <a className="font-semibold text-dk-oro-tinta underline underline-offset-4" href="/mi-cuenta/notificaciones">
                  tus notificaciones
                </a>
                . Nadie más ve tu seguimiento.
              </p>
            </section>
          ) : null}

          <section
            aria-labelledby="cozy-cargas-titulo"
            className="mb-6 rounded-[26px] border border-dk-linea bg-white/70 px-5 py-5 sm:px-7"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
              ¿Qué llevas cargando a solas?
            </p>
            <h2 id="cozy-cargas-titulo" className="mt-2 font-display text-2xl text-dk-cafe">
              Elige lo que resuena ahora
            </h2>
            <p className="mt-2 max-w-3xl text-[13px] leading-6 text-dk-humo">
              Cozy responde con calidez y te muestra tarjetas reales de tu ciudad: casas,
              experiencias, círculos, cursos o profesionales verificados. Si no hay dato real,
              lo dice y ofrece la lista de espera. Cozy no diagnostica ni sustituye
              acompañamiento profesional.
            </p>
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="¿Qué llevas cargando a solas?">
              {CARGAS_COZY_IDS.map((id) => (
                <a
                  key={id}
                  href={`/mi-cuenta/cozy?carga=${encodeURIComponent(id)}`}
                  aria-current={cargaSeleccionada === id ? "true" : undefined}
                  className={
                    cargaSeleccionada === id
                      ? "inline-flex min-h-[38px] items-center rounded-full bg-dk-oro px-4 text-[12px] font-semibold text-dk-cafe"
                      : "inline-flex min-h-[38px] items-center rounded-full border border-dk-linea bg-white px-4 text-[12px] font-semibold text-dk-cafe hover:border-dk-oro-tinta"
                  }
                >
                  {ETIQUETAS_CARGA[id]}
                </a>
              ))}
            </div>
            {porCarga && cargaSeleccionada ? (
              <div className="mt-5" role="status">
                <p className="max-w-3xl text-[14px] leading-6 text-dk-cafe">
                  {respuestaCalidaPorCarga(cargaSeleccionada)}
                </p>
                {!porCarga.sinDatos ? (
                  <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                    {porCarga.sugerencias.map((s: SugerenciaReal) => {
                      const destino = destinoSugerencia(s);
                      return (
                        <li key={`${s.tipo}-${s.titulo}`} className="rounded-[18px] border border-dk-linea/70 bg-dk-crema/60 px-4 py-3">
                          <span className="block text-[10px] uppercase tracking-[.16em] text-dk-oro-tinta">
                            {TIPO_SUGERENCIA_LABEL[s.tipo] ?? s.tipo}
                          </span>
                          <b className="mt-1 block text-[14px] font-semibold text-dk-cafe">{s.titulo}</b>
                          <span className="mt-1 block text-[12px] leading-5 text-dk-humo">{s.detalle}</span>
                          {s.ciudad ? (
                            <span className="mt-1 block text-[11px] text-dk-humo">{s.ciudad}</span>
                          ) : null}
                          <a
                            className="mt-2 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4"
                            href={destino.href}
                            {...(destino.externo ? { target: "_blank", rel: "noreferrer noopener" } : {})}
                          >
                            Ver detalle
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 max-w-3xl text-[13px] leading-6 text-dk-humo">
                    Todavía no hay una propuesta publicada
                    {porCarga.ciudad ? ` en ${porCarga.ciudad}` : ""} para esta carga. No vamos a
                    inventar fechas, precios ni cupos.{" "}
                    <a className="font-semibold text-dk-oro-tinta underline underline-offset-4" href="/red-holistica#lista">
                      Dejar mi interés en la lista de espera
                    </a>
                    .
                  </p>
                )}
              </div>
            ) : null}
          </section>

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
                    <a
                      className="mt-2 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4"
                      href={destinoSugerencia(s).href}
                      {...(destinoSugerencia(s).externo ? { target: "_blank", rel: "noreferrer noopener" } : {})}
                    >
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
