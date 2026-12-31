/**
 * Círculos · Dharma Kadabra 2027
 *
 * Ocho encuentros con día fijo y hora de Tijuana. La página calcula la próxima
 * sesión de cada círculo en el servidor (misma función pura que usan el hub y
 * los tests) y ofrece la consigna del día.
 *
 * Acceso: solo pide sesión de `Customer`. El contenido editorial se puede leer
 * sin membresía a propósito: es la mejor manera de entender qué se abre al
 * entrar. Las sesiones sí requieren `COMMUNITY_ACCESS`; el botón lo dice con
 * claridad en lugar de esconderlo.
 */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarDays, Clock, MapPin, Sparkles, Users } from "lucide-react";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import {
  MemberCard,
  MemberPageHeader,
  MemberPill,
  cx,
} from "@/components/dk/member/parts";
import { CircleInterest } from "@/components/dk/member/circle-interest";
import { CirculosListado } from "@/components/dk/member/circulos-listado";
import { getCustomerSession } from "@/lib/customer-auth";
import { circlesPageViewer } from "@/lib/circles/access";
import { communityPageAccess } from "@/lib/community/access";
import {
  circleSchedule,
  circleWeekdayLabel,
  daysUntil,
  formatCircleDay,
  formatCircleTime,
  formatSessionLabel,
  promptOfDay,
} from "@/lib/member/circles";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Círculos · Dharma Kadabra",
  description: "Los encuentros del círculo: día, hora y consigna del día.",
  path: "/mi-cuenta/comunidad/circulos",
  image: "cuenta",
});

export default async function CirculosPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fcomunidad%2Fcirculos");

  // Fase lógica PR B: con el flag encendido, el catálogo y el cupo son reales
  // (base de datos). Apagado, se conserva intacta la página editorial.
  const viewer = await circlesPageViewer();
  if (viewer.featureOn) {
    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="min-h-screen bg-dk-crema text-dk-cafe">
          <MemberShell active="circulos">
            <CirculosListado customerId={viewer.customerId} hasMembership={viewer.hasMembership} now={new Date()} />
          </MemberShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const now = new Date();
  const schedule = circleSchedule(now);
  const next = schedule[0] ?? null;
  const prompt = promptOfDay(now);
  const access = await communityPageAccess().catch(() => ({ kind: "no-membership" as const }));
  const hasAccess = access.kind === "ok";

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="circulos">
          <MemberPageHeader
            kicker="Comunidad · Círculos"
            title="Ocho círculos, un"
            accent="calendario"
            intro="Cada círculo tiene su día fijo y su propia manera de estar. Puedes entrar a escuchar sin hablar; nadie te va a pedir la cámara. Las horas son de Tijuana."
            action={
              <MemberPill tone={hasAccess ? "ok" : "gold"}>
                {hasAccess ? "Con acceso a las sesiones" : "Sesiones con membresía"}
              </MemberPill>
            }
          />

          <section aria-label="Próxima sesión y consigna" className="mb-9 grid gap-3 lg:grid-cols-[1.25fr_1fr]">
            <div className="relative overflow-hidden rounded-[26px] border border-dk-oro/45 bg-[linear-gradient(155deg,rgba(255,255,255,.95),rgba(248,244,238,.9))] px-6 py-7">
              <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.26em] text-dk-oro-tinta">
                <CalendarDays size={13} aria-hidden="true" /> Próxima sesión
              </p>
              {next ? (
                <>
                  <h2 className="mt-3 font-serif text-[clamp(1.5rem,3vw,2.2rem)] leading-tight text-dk-cafe">
                    {next.name}
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-[1.7] text-dk-humo">
                    {next.theme} · guía {next.guide}
                  </p>
                  <p className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-serif text-[1.45rem] text-dk-oro-tinta">
                      {formatCircleDay(next.nextSession, now)}
                    </span>
                    <span className="text-[14px] text-dk-cafe">{formatCircleTime(next.nextSession)}</span>
                    <span className="text-[12px] text-dk-humo">
                      {daysUntil(next.nextSession, now) === 0
                        ? "· hoy"
                        : `· en ${daysUntil(next.nextSession, now)} ${daysUntil(next.nextSession, now) === 1 ? "día" : "días"}`}
                    </span>
                  </p>
                  <p className="mt-4 max-w-[52ch] text-[13px] leading-[1.75] text-dk-humo">
                    {next.description}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <MemberPill tone="gold">{next.durationMinutes} minutos</MemberPill>
                    <MemberPill>{next.mode}</MemberPill>
                    <MemberPill>{next.seats}</MemberPill>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-[14px] text-dk-humo">
                  El calendario del próximo ciclo se está cerrando. Vuelve en unos días.
                </p>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-[26px] border border-dk-linea bg-white/60 px-6 py-7">
              <div>
                <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.26em] text-dk-oro-tinta">
                  <Sparkles size={13} aria-hidden="true" /> Consigna del día
                </p>
                <blockquote className="mt-4 font-serif text-[clamp(1.25rem,2.4vw,1.65rem)] leading-[1.35] text-dk-cafe">
                  «{prompt}»
                </blockquote>
                <p className="mt-3 text-[12px] leading-[1.7] text-dk-humo">
                  Cambia a medianoche. Se responde en tu bitácora, que se queda en tu dispositivo.
                </p>
              </div>
              <a
                href="/mi-cuenta/bitacora"
                className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-full border border-dk-oro bg-dk-oro px-5 text-[11px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105"
              >
                Escribir la respuesta
              </a>
            </div>
          </section>

          <section aria-labelledby="dk-circulos" className="mb-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="dk-circulos" className="font-serif text-[clamp(1.5rem,2.6vw,2rem)] text-dk-cafe">
                Todos los círculos
              </h2>
              <p className="text-[11px] uppercase tracking-[.16em] text-dk-humo/80">
                {schedule.length} encuentros · hora de Tijuana
              </p>
            </div>
          </section>

          <ul className="grid gap-3 md:grid-cols-2">
            {schedule.map((circle, index) => (
              <li key={circle.slug}>
                <article
                  className={cx(
                    "flex h-full flex-col rounded-[24px] border px-5 py-5 transition",
                    index === 0
                      ? "border-dk-oro/55 bg-white/80"
                      : "border-dk-linea bg-white/55 hover:border-dk-oro/60",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
                        {circle.theme}
                      </p>
                      <h3 className="mt-1 font-serif text-[1.2rem] leading-snug text-dk-cafe">
                        {circle.name}
                      </h3>
                    </div>
                    {index === 0 ? <MemberPill tone="gold">Siguiente</MemberPill> : null}
                  </div>

                  <p className="mt-2 text-[12.5px] leading-[1.7] text-dk-humo">{circle.description}</p>

                  <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-[11.5px] text-dk-humo">
                    <div className="flex items-center gap-1.5">
                      <Clock size={13} aria-hidden="true" className="text-dk-oro/80" />
                      <dt className="sr-only">Día y hora</dt>
                      <dd>{circleWeekdayLabel(circle)}</dd>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Users size={13} aria-hidden="true" className="text-dk-oro/80" />
                      <dt className="sr-only">Cupo</dt>
                      <dd>{circle.seats}</dd>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin size={13} aria-hidden="true" className="text-dk-oro/80" />
                      <dt className="sr-only">Modalidad</dt>
                      <dd>{circle.mode}</dd>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <CalendarDays size={13} aria-hidden="true" className="text-dk-oro/80" />
                      <dt className="sr-only">Próxima sesión</dt>
                      <dd>{formatSessionLabel(circle.nextSession, now)}</dd>
                    </div>
                  </dl>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                    <span className="text-[11px] uppercase tracking-[.14em] text-dk-humo/70">
                      Guía {circle.guide} · {circle.durationMinutes} min
                    </span>
                    <CircleInterest slug={circle.slug} />
                  </div>
                </article>
              </li>
            ))}
          </ul>

          <MemberCard
            className="mt-5"
            eyebrow="Cómo funciona"
            title="Entrar a una sesión"
            description={
              hasAccess
                ? "El enlace de cada sesión se publica en la comunidad el mismo día. Con tu membresía ya tienes lugar; no hace falta reservar."
                : "Las sesiones se abren con la membresía anual. Mientras tanto puedes guardar tus círculos y escribir la consigna del día: cuando entres, ya traes el hilo."
            }
            footer={
              <a
                href={hasAccess ? "/mi-cuenta/comunidad" : "/mi-cuenta/membresia"}
                className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
              >
                {hasAccess ? "Ver los enlaces en la comunidad →" : "Ver qué incluye la membresía →"}
              </a>
            }
          />
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
