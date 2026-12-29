/**
 * Detalle real de un círculo · Fase lógica PR B (componente de servidor).
 *
 * Sesiones en la zona del círculo (el enlace solo viaja hacia adentro),
 * consigna del día con respuestas privadas del círculo y, para la
 * facilitadora, su panel de sesiones/consignas.
 */

import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, ExternalLink, MapPin, Sparkles, Users } from "lucide-react";
import { MemberCard, MemberPill } from "./parts";
import { CircleJoinButton, FacilitatorPanel, PromptResponder } from "./circulos-acciones";
import { ESTADO_ETIQUETA, type CirculoDetalle, type EstadoCirculo } from "@/lib/circles/service";
import { dateKeyEnZona, etiquetaSesion } from "@/lib/circles/time";

const tonoEstado: Record<EstadoCirculo, "neutral" | "ok" | "warn"> = {
  FORMANDO: "neutral",
  ACTIVO: "ok",
  COMPLETO: "warn",
  CERRADO: "neutral",
};

export function CirculoDetalle({
  circulo,
  hasMembership,
  now,
}: {
  circulo: CirculoDetalle;
  hasMembership: boolean;
  now: Date;
}) {
  const porcentaje = circulo.capacity > 0 ? Math.min(100, Math.round((circulo.ocupantes / circulo.capacity) * 100)) : 0;
  const soyFacilitadora = circulo.miRol === "FACILITATOR";

  return (
    <>
      <Link
        href="/mi-cuenta/comunidad/circulos"
        className="mb-5 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo hover:text-dk-oro-tinta"
      >
        <ArrowLeft size={13} aria-hidden="true" /> Todos los círculos
      </Link>

      <header>
        <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
          {circulo.theme || "Encuentro"} · {circulo.city || "Por confirmar"}
        </p>
        <h1 className="mt-2 font-serif text-[clamp(1.8rem,4vw,2.8rem)] leading-tight text-dk-cafe">{circulo.name}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <MemberPill tone={tonoEstado[circulo.estado]}>{ESTADO_ETIQUETA[circulo.estado]}</MemberPill>
          {circulo.esMiembro ? (
            <MemberPill tone="ok">
              {soyFacilitadora ? "Facilitadora del círculo" : "Participas en este círculo"}
            </MemberPill>
          ) : null}
        </p>
        <p className="mt-4 max-w-[62ch] text-[14px] leading-[1.8] text-dk-humo">{circulo.description}</p>
      </header>

      <dl className="mt-6 grid grid-cols-2 gap-3 text-[12.5px] text-dk-humo lg:grid-cols-4">
        <div className="rounded-[18px] border border-dk-linea bg-white/60 px-4 py-3">
          <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo/80">
            <Users size={12} aria-hidden="true" className="text-dk-oro/80" /> Facilitadora
          </dt>
          <dd className="mt-1 text-dk-cafe">{circulo.facilitatorName || "Por confirmar"}</dd>
        </div>
        <div className="rounded-[18px] border border-dk-linea bg-white/60 px-4 py-3">
          <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo/80">
            <MapPin size={12} aria-hidden="true" className="text-dk-oro/80" /> Zona
          </dt>
          <dd className="mt-1 text-dk-cafe">
            {circulo.city || "—"} · {circulo.timezone}
          </dd>
        </div>
        <div className="rounded-[18px] border border-dk-linea bg-white/60 px-4 py-3">
          <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo/80">
            <Clock size={12} aria-hidden="true" className="text-dk-oro/80" /> Modalidad
          </dt>
          <dd className="mt-1 text-dk-cafe">
            {circulo.mode} · {circulo.durationMinutes} min
          </dd>
        </div>
        <div className="rounded-[18px] border border-dk-linea bg-white/60 px-4 py-3">
          <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo/80">
            <CalendarDays size={12} aria-hidden="true" className="text-dk-oro/80" /> Cupo
          </dt>
          <dd className="mt-1 text-dk-cafe">
            {circulo.ocupantes} de {circulo.capacity} lugares
          </dd>
        </div>
      </dl>

      <div className="mt-3" role="img" aria-label={`${circulo.ocupantes} de ${circulo.capacity} lugares ocupados`}>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-dk-arena" aria-hidden="true">
          <div className="h-full rounded-full bg-dk-oro" style={{ width: `${porcentaje}%` }} />
        </div>
      </div>

      <div className="mt-5">
        <CircleJoinButton
          slug={circulo.slug}
          estado={circulo.estado}
          esMiembro={circulo.esMiembro}
          hasMembership={hasMembership}
        />
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <section aria-labelledby="dk-sesiones" className="rounded-[24px] border border-dk-linea bg-white/60 px-5 py-5">
          <h2 id="dk-sesiones" className="flex items-center gap-2 font-serif text-[1.25rem] text-dk-cafe">
            <CalendarDays size={16} aria-hidden="true" className="text-dk-oro-tinta" /> Sesiones próximas
          </h2>
          {circulo.sesiones.length === 0 ? (
            <p className="mt-3 text-[13px] leading-relaxed text-dk-humo">
              Todavía no hay sesiones programadas. La facilitadora publicará la próxima pronto.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {circulo.sesiones.map((sesion) => (
                <li key={sesion.id} className="rounded-[18px] border border-dk-linea/70 bg-white/70 px-4 py-3">
                  <p className="text-[13.5px] font-medium text-dk-cafe">{sesion.title || circulo.name}</p>
                  <p className="mt-0.5 text-[12px] text-dk-humo">
                    {etiquetaSesion(sesion.startsAt, circulo.timezone, now)}
                    {sesion.modality ? ` · ${sesion.modality}` : ` · ${circulo.mode}`}
                  </p>
                  {sesion.notes ? <p className="mt-1.5 text-[12.5px] leading-relaxed text-dk-humo">{sesion.notes}</p> : null}
                  {sesion.meetingUrl ? (
                    <a
                      href={sesion.meetingUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                    >
                      <ExternalLink size={12} aria-hidden="true" /> Entrar a la sesión
                    </a>
                  ) : circulo.esMiembro ? (
                    <p className="mt-2 text-[12px] text-dk-humo/80">El enlace se publica aquí el mismo día.</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="dk-consigna" className="rounded-[24px] border border-dk-linea bg-white/60 px-5 py-5">
          <h2 id="dk-consigna" className="flex items-center gap-2 font-serif text-[1.25rem] text-dk-cafe">
            <Sparkles size={16} aria-hidden="true" className="text-dk-oro-tinta" /> Consigna del día
          </h2>
          {circulo.promptDelDia ? (
            <>
              <blockquote className="mt-3 font-serif text-[1.2rem] leading-snug text-dk-cafe">
                «{circulo.promptDelDia.text}»
              </blockquote>
              <p className="mt-2 text-[12px] text-dk-humo">
                {circulo.promptDelDia.totalRespuestas}{" "}
                {circulo.promptDelDia.totalRespuestas === 1 ? "respuesta" : "respuestas"} en el círculo · se queda
                entre quienes participan.
              </p>

              {circulo.esMiembro ? (
                <>
                  <PromptResponder
                    slug={circulo.slug}
                    promptId={circulo.promptDelDia.id}
                    miRespuesta={circulo.promptDelDia.miRespuesta}
                  />
                  {circulo.promptDelDia.respuestas && circulo.promptDelDia.respuestas.length > 0 ? (
                    <div className="mt-5 border-t border-dk-linea pt-4">
                      <h3 className="text-[11px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">
                        Lo que compartió el círculo
                      </h3>
                      <ul className="mt-3 space-y-3">
                        {circulo.promptDelDia.respuestas.map((respuesta) => (
                          <li key={respuesta.id} className="text-[13px] leading-relaxed text-dk-humo">
                            <span className="font-semibold text-dk-cafe">{respuesta.esMia ? "Tú" : respuesta.nombre}</span>
                            {" — "}
                            {respuesta.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="mt-3 text-[12.5px] leading-relaxed text-dk-humo">
                  Únete al círculo para responder: tu respuesta solo la ve tu círculo, nunca el feed general.
                </p>
              )}
            </>
          ) : (
            <p className="mt-3 text-[13px] leading-relaxed text-dk-humo">
              La facilitadora compartirá la primera consigna pronto.
            </p>
          )}
        </section>
      </div>

      {circulo.participantes ? (
        <section aria-labelledby="dk-participantes" className="mt-5 rounded-[24px] border border-dk-linea bg-white/60 px-5 py-5">
          <h2 id="dk-participantes" className="flex items-center gap-2 font-serif text-[1.25rem] text-dk-cafe">
            <Users size={16} aria-hidden="true" className="text-dk-oro-tinta" /> En el círculo
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {circulo.participantes.map((participante, index) => (
              <li key={`${participante.nombre}-${index}`} className="rounded-full border border-dk-linea bg-white/80 px-3.5 py-1.5 text-[12px] text-dk-cafe">
                {participante.nombre}
                {participante.rol === "FACILITATOR" ? (
                  <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-[.12em] text-dk-oro-tinta">facilitadora</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {soyFacilitadora ? (
        <FacilitatorPanel
          slug={circulo.slug}
          timezone={circulo.timezone}
          hoyKey={dateKeyEnZona(now, circulo.timezone)}
          sesiones={circulo.sesiones.map((sesion) => ({
            id: sesion.id,
            titulo: sesion.title || circulo.name,
            etiqueta: etiquetaSesion(sesion.startsAt, circulo.timezone, now),
          }))}
        />
      ) : null}

      <MemberCard
        className="mt-5"
        eyebrow="Privacidad del círculo"
        title="Lo que se comparte aquí, se queda aquí"
        description="Las respuestas a las consignas y los enlaces de sesión solo los ven las participantes de este círculo. Nunca salen al feed general ni a Cozy."
      />
    </>
  );
}
