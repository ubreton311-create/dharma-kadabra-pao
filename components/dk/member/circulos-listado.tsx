/**
 * Listado real de círculos · Fase lógica PR B (componente de servidor).
 *
 * Lee el catálogo desde la base (`listarCirculos`): cupo real «X de Y»,
 * estado efectivo y próxima sesión en la zona de cada círculo. Sin lectura
 * posible muestra un aviso honesto; jamás cifras de relleno.
 */

import Link from "next/link";
import { CalendarDays, Clock, MapPin, Users } from "lucide-react";
import { MemberCard, MemberPageHeader, MemberPill, cx } from "./parts";
import { CircleJoinButton } from "./circulos-acciones";
import { listarCirculos, ESTADO_ETIQUETA, type EstadoCirculo } from "@/lib/circles/service";
import { etiquetaSesion } from "@/lib/circles/time";
import { prisma } from "@/lib/prisma";

const tonoEstado: Record<EstadoCirculo, "neutral" | "ok" | "warn"> = {
  FORMANDO: "neutral",
  ACTIVO: "ok",
  COMPLETO: "warn",
  CERRADO: "neutral",
};

export async function CirculosListado({
  customerId,
  hasMembership,
  now,
}: {
  customerId: string | null;
  hasMembership: boolean;
  now: Date;
}) {
  let circulos: Awaited<ReturnType<typeof listarCirculos>> = [];
  let falloLectura = false;
  try {
    circulos = await listarCirculos(customerId, now, prisma as never);
  } catch (error) {
    console.error("[circulos] No se pudo leer el catálogo real:", error);
    falloLectura = true;
  }

  const siguiente = circulos.find((c) => c.proximaSesion) ?? null;

  return (
    <>
      <MemberPageHeader
        kicker="Comunidad · Círculos"
        title="Ocho círculos, un"
        accent="calendario"
        intro="Cada círculo tiene su cupo, su facilitadora y su propia manera de estar. Puedes entrar a escuchar sin hablar; nadie te va a pedir la cámara. Las horas se muestran en la zona de cada círculo."
        action={
          <MemberPill tone={hasMembership ? "ok" : "gold"}>
            {hasMembership ? "Con acceso a las sesiones" : "Sesiones con membresía"}
          </MemberPill>
        }
      />

      {falloLectura ? (
        <MemberCard
          eyebrow="Círculos"
          title="Aún no podemos leer el calendario"
          description="La base de datos no respondió. Vuelve en unos minutos: los cupos que veas aquí serán siempre los reales."
        />
      ) : circulos.length === 0 ? (
        <MemberCard
          eyebrow="Círculos"
          title="Los círculos se están sembrando"
          description="Todavía no hay encuentros en el calendario. Cuando el equipo los publique, aparecerán aquí con su cupo real."
        />
      ) : (
        <>
          {siguiente?.proximaSesion ? (
            <section aria-label="Próxima sesión" className="mb-9">
              <div className="relative overflow-hidden rounded-[26px] border border-dk-oro/45 bg-[linear-gradient(155deg,rgba(255,255,255,.95),rgba(248,244,238,.9))] px-6 py-7">
                <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.26em] text-dk-oro-tinta">
                  <CalendarDays size={13} aria-hidden="true" /> Próxima sesión
                </p>
                <h2 className="mt-3 font-serif text-[clamp(1.5rem,3vw,2.2rem)] leading-tight text-dk-cafe">
                  {siguiente.name}
                </h2>
                <p className="mt-1.5 text-[13px] leading-[1.7] text-dk-humo">
                  {siguiente.theme} · guía {siguiente.facilitatorName || "por confirmar"}
                </p>
                <p className="mt-5">
                  <span className="font-serif text-[1.45rem] text-dk-oro-tinta">
                    {etiquetaSesion(siguiente.proximaSesion.startsAt, siguiente.timezone, now)}
                  </span>
                  <span className="ml-3 text-[12px] text-dk-humo">({siguiente.timezone})</span>
                </p>
                <p className="mt-4 max-w-[52ch] text-[13px] leading-[1.75] text-dk-humo">{siguiente.description}</p>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <MemberPill tone="gold">{siguiente.durationMinutes} minutos</MemberPill>
                  <MemberPill>{siguiente.mode}</MemberPill>
                  <MemberPill>
                    {siguiente.ocupantes} de {siguiente.capacity} lugares
                  </MemberPill>
                </div>
              </div>
            </section>
          ) : null}

          <section aria-labelledby="dk-circulos" className="mb-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="dk-circulos" className="font-serif text-[clamp(1.5rem,2.6vw,2rem)] text-dk-cafe">
                Todos los círculos
              </h2>
              <p className="text-[11px] uppercase tracking-[.16em] text-dk-humo/80">
                {circulos.length} encuentros · cupo en vivo
              </p>
            </div>
          </section>

          <ul className="grid gap-3 md:grid-cols-2">
            {circulos.map((circulo, index) => {
              const porcentaje = circulo.capacity > 0 ? Math.min(100, Math.round((circulo.ocupantes / circulo.capacity) * 100)) : 0;
              return (
                <li key={circulo.slug}>
                  <article
                    className={cx(
                      "flex h-full flex-col rounded-[24px] border px-5 py-5 transition",
                      index === 0 ? "border-dk-oro/55 bg-white/80" : "border-dk-linea bg-white/55 hover:border-dk-oro/60",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
                          {circulo.theme || "Encuentro"}
                        </p>
                        <h3 className="mt-1 font-serif text-[1.2rem] leading-snug text-dk-cafe">{circulo.name}</h3>
                      </div>
                      <MemberPill tone={tonoEstado[circulo.estado]}>{ESTADO_ETIQUETA[circulo.estado]}</MemberPill>
                    </div>

                    <p className="mt-2 text-[12.5px] leading-[1.7] text-dk-humo">{circulo.description}</p>

                    <div className="mt-3">
                      <p className="text-[11px] text-dk-humo">
                        <span className="font-semibold text-dk-cafe">
                          {circulo.ocupantes} de {circulo.capacity}
                        </span>{" "}
                        lugares ocupados
                      </p>
                      <div
                        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-dk-arena"
                        role="img"
                        aria-label={`${circulo.ocupantes} de ${circulo.capacity} lugares ocupados`}
                      >
                        <div
                          className="h-full rounded-full bg-dk-oro"
                          style={{ width: `${porcentaje}%` }}
                        />
                      </div>
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-[11.5px] text-dk-humo">
                      <div className="flex items-center gap-1.5">
                        <CalendarDays size={13} aria-hidden="true" className="text-dk-oro/80" />
                        <dt className="sr-only">Próxima sesión</dt>
                        <dd>
                          {circulo.proximaSesion
                            ? etiquetaSesion(circulo.proximaSesion.startsAt, circulo.timezone, now)
                            : "Por programar"}
                        </dd>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin size={13} aria-hidden="true" className="text-dk-oro/80" />
                        <dt className="sr-only">Ciudad y zona</dt>
                        <dd>
                          {circulo.city || "Por confirmar"} · {circulo.timezone}
                        </dd>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock size={13} aria-hidden="true" className="text-dk-oro/80" />
                        <dt className="sr-only">Modalidad y duración</dt>
                        <dd>
                          {circulo.mode} · {circulo.durationMinutes} min
                        </dd>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users size={13} aria-hidden="true" className="text-dk-oro/80" />
                        <dt className="sr-only">Guía</dt>
                        <dd>Guía {circulo.facilitatorName || "por confirmar"}</dd>
                      </div>
                    </dl>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                      <CircleJoinButton
                        slug={circulo.slug}
                        estado={circulo.estado}
                        esMiembro={circulo.esMiembro}
                        hasMembership={hasMembership}
                      />
                      <Link
                        href={`/mi-cuenta/comunidad/circulos/${circulo.slug}`}
                        className="text-[11px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                      >
                        Ver círculo →
                      </Link>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <MemberCard
        className="mt-5"
        eyebrow="Cómo funciona"
        title="Entrar a una sesión"
        description={
          hasMembership
            ? "El enlace de cada sesión se publica dentro de tu círculo el mismo día. Con tu membresía ya tienes lugar; el cupo se ocupa al unirte."
            : "Las sesiones se abren con la membresía anual. Mientras tanto puedes recorrer los círculos y guardar tus favoritos: cuando entres, ya traes el hilo."
        }
        footer={
          <a
            href={hasMembership ? "/mi-cuenta/comunidad" : "/mi-cuenta/membresia"}
            className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
          >
            {hasMembership ? "Ver la comunidad →" : "Ver qué incluye la membresía →"}
          </a>
        }
      />
    </>
  );
}
