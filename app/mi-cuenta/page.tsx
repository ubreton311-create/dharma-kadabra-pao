/**
 * Mi Cuenta · hub del espacio de miembro · Dharma Kadabra 2027
 *
 * El servidor comprueba la sesión firmada (`dk_customer_session`) y decide:
 * - Sin sesión → formulario de acceso/registro/recuperación (sin cambios).
 * - Con sesión → el hub: membresía, próximo círculo, Cozy, Academia, Bitácora
 *   y perfil, más las citas de siempre (que siguen cargándose aquí para que la
 *   primera pintura ya tenga datos).
 *
 * El hub no inventa progreso: lo que vive en el dispositivo (Academia y
 * Bitácora) se hidrata en tarjetas de cliente con esqueleto, y lo que viene de
 * la base de datos degrada a su estado vacío si la lectura falla.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Compass, Sparkles } from "lucide-react";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { AccountPanel } from "@/components/dk/account/account-panel";
import { CustomerAuth } from "@/components/dk/account/customer-auth";
import { DkToastProvider, Kicker, SectionTitle } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { HubAcademiaCard, HubJournalCard } from "@/components/dk/member/hub-cards";
import { SessionActions } from "@/components/dk/member/session-actions";
import { MemberCard, MemberLink, MemberPill } from "@/components/dk/member/parts";
import { getCustomerSession } from "@/lib/customer-auth";
import { FEATURES } from "@/lib/features";
import { leerMazoMatch } from "@/lib/holistica/match-servidor";
import { leerNoLeidasMiembro } from "@/lib/member/unread";
import {
  mostrarGuiaOnboarding,
  pasosOnboarding,
  type EstadoOnboarding,
} from "@/lib/member/onboarding";
import { nextCircleSession, formatSessionLabel, formatCircleDay } from "@/lib/member/circles";
import { parseReadingPaymentOption } from "@/lib/data/services";
import { paymentsReady } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import type { Appointment, Modality } from "@/types/api";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Mi Cuenta · Dharma Kadabra",
  description: "Tu membresía, tu círculo, tus prácticas y tus sesiones en un solo lugar.",
  path: "/mi-cuenta",
  image: "cuenta",
});

function safeCallback(raw: string | string[] | undefined) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : "/mi-cuenta";
}

/** Saludo por hora de Tijuana; se decide en el servidor y no cambia al hidratar. */
function greeting(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Tijuana",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

function firstName(name: string): string {
  const clean = name.trim();
  if (!clean) return "de nuevo";
  const first = clean.split(/\s+/)[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function longDate(iso: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "long",
    timeZone: "America/Tijuana",
  }).format(new Date(iso));
}

export default async function MiCuentaPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = searchParams ? await searchParams : {};
  const callbackUrl = safeCallback(params.callbackUrl);
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  const session = await getCustomerSession();

  if (!session) {
    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="bg-dk-crema text-dk-cafe">
          <section className="px-[clamp(20px,6vw,104px)] pb-6 pt-[118px]">
            <div className="mx-auto w-full max-w-[540px] text-center">
              <Kicker align="center">Tu espacio personal</Kicker>
              <SectionTitle as="h1" className="text-center">
                Vuelve a tu<em className="italic text-dk-oro-tinta"> centro.</em>
              </SectionTitle>
              <p className="mx-auto mt-4 max-w-[44ch] text-[15px] leading-[1.75] text-dk-humo">
                Entra para ver tus sesiones, reagendar o cancelar. Si es tu primera vez, crea tu
                cuenta en un minuto.
              </p>
            </div>
          </section>

          <section className="px-[clamp(20px,6vw,104px)] pb-[clamp(64px,9vw,120px)] pt-8">
            {token ? <ResetNotice /> : null}
            <CustomerAuth callbackUrl={callbackUrl} />
          </section>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const now = new Date();
  const [appointments, membershipUntil, unread, mazo, onboarding] = await Promise.all([
    loadAppointments(session.id, session.email),
    loadMembershipEnd(session.id),
    loadUnread(session.id),
    FEATURES.FEATURE_DK_HOLISTIC_LANDING
      ? leerMazoMatch({ customerId: session.id }).catch(() => null)
      : Promise.resolve(null),
    loadOnboarding(session.id),
  ]);
  // PR 6 · guía de primeros pasos con estado real del servidor (sin inventar
  // exploraciones): perfil holístico del mazo + perfil de miembro guardado.
  const estadoOnboarding: EstadoOnboarding = {
    perfilHolistico: Boolean(mazo?.perfilPropio),
    perfilMiembroCompleto: onboarding,
  };

  const upcoming = nextCircleSession(now);
  const membershipActive = Boolean(membershipUntil && Date.parse(membershipUntil) > now.getTime());
  const first = firstName(session.name);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell unread={unread}>
          <header className="mb-8">
            <p className="mb-2 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
              <span aria-hidden="true" className="h-px w-7 shrink-0 bg-dk-oro" />
              {greeting(now)} · tu espacio
            </p>
            <h1 className="font-serif text-[clamp(2rem,4vw,3.1rem)] font-normal leading-[1.08] tracking-tight text-dk-cafe">
              Hola, {first}
              <em className="not-italic text-dk-oro-tinta">.</em>
            </h1>
            <p className="mt-3 max-w-[56ch] text-[14px] leading-[1.75] text-dk-humo">
              {membershipActive
                ? "Tu membresía está al día. Aquí tienes el círculo, las prácticas y tus sesiones; si algo no está donde lo esperabas, escríbenos."
                : FEATURES.FEATURE_DK_OPEN_BETA
                  ? "Modo beta abierto activo: con tu sesión puedes entrar a la comunidad, los círculos, la Academia, la bitácora y Cozy. Aquí tienes el círculo, las prácticas y tus sesiones."
                  : "Tu cuenta está lista. La comunidad y la Academia se abren con la membresía; abajo puedes ver el estado y los siguientes pasos."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <MemberLink href={FEATURES.FEATURE_DK_COMMUNITY ? "/mi-cuenta/comunidad" : "/mi-cuenta/membresia"} variant="gold">
                {FEATURES.FEATURE_DK_COMMUNITY ? "Entrar a la comunidad" : "Ver mi membresía"}
              </MemberLink>
              <MemberLink href="/mi-cuenta/bitacora" variant="ghost">
                Escribir en la bitácora
              </MemberLink>
              {FEATURES.FEATURE_DK_HOLISTIC_LANDING ? (
                <MemberLink href="/red-holistica" variant="ghost">
                  Ver la Red Social Holística
                </MemberLink>
              ) : null}
            </div>
          </header>

          {mostrarGuiaOnboarding(estadoOnboarding) ? (
            <section
              aria-labelledby="onboarding-titulo"
              className="mb-8 rounded-[26px] border border-dk-linea bg-white/70 px-5 py-5 sm:px-7"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
                Primeros pasos
              </p>
              <h2 id="onboarding-titulo" className="mt-2 font-display text-2xl text-dk-cafe">
                Tu recorrido, paso a paso
              </h2>
              <p className="mt-2 max-w-[62ch] text-[13px] leading-6 text-dk-humo">
                {FEATURES.FEATURE_DK_OPEN_BETA
                  ? "La beta abierta está activa: con tu sesión puedes probar todo sin membresía de pago. Empieza por donde te llame; nada de esto es obligatorio."
                  : "Completa tu perfil y explora tu espacio a tu ritmo. La comunidad y la Academia se abren con la membresía o con un acceso manual."}
              </p>
              <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {pasosOnboarding(estadoOnboarding).map((paso, i) => (
                  <li
                    key={paso.id}
                    className="flex flex-col rounded-[18px] border border-dk-linea/70 bg-dk-crema/60 px-4 py-4"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-dk-oro-tinta">
                      Paso {i + 1}
                      {paso.completado ? " · Listo" : ""}
                    </p>
                    <h3 className="mt-1 text-[14px] font-semibold leading-snug text-dk-cafe">{paso.titulo}</h3>
                    <p className="mt-1 flex-1 text-[12px] leading-5 text-dk-humo">{paso.descripcion}</p>
                    <Link
                      href={paso.href}
                      className="mt-3 inline-block text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                    >
                      {paso.cta} →
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section aria-label="Resumen de tu espacio" className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
            <MemberCard
              tone="feature"
              eyebrow="Membresía"
              title={membershipActive ? "Activa y al día" : "Sin membresía activa"}
              description={
                membershipActive && membershipUntil
                  ? `Camino completo, vigente hasta el ${longDate(membershipUntil)}. Incluye comunidad, círculos y Academia.`
                  : "La membresía anual abre la comunidad privada, los círculos y la Academia. Puedes ver qué incluye antes de decidir."
              }
              footer={
                <div className="flex flex-wrap items-center gap-2">
                  <MemberPill tone={membershipActive ? "ok" : "warn"}>
                    {membershipActive ? "Al día" : "Pendiente"}
                  </MemberPill>
                  <Link
                    href="/mi-cuenta/membresia"
                    className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                  >
                    {membershipActive ? "Ver detalles" : "Ver opciones"} →
                  </Link>
                </div>
              }
            />

            <MemberCard
              eyebrow="Próximo encuentro"
              title={upcoming ? upcoming.name : "Círculos en preparación"}
              href="/mi-cuenta/comunidad/circulos"
              description={
                upcoming
                  ? `${formatSessionLabel(upcoming.nextSession, now)} · ${upcoming.durationMinutes} min · ${upcoming.mode}. Guía ${upcoming.guide}.`
                  : "Estamos cerrando el calendario del próximo ciclo. En cuanto esté, aparecerá aquí."
              }
              footer={
                <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">
                  <CalendarDays size={13} aria-hidden="true" />
                  {upcoming ? formatCircleDay(upcoming.nextSession, now) : "Ver calendario"}
                </span>
              }
            />

            <MemberCard
              eyebrow="Cozy"
              title="Conversar con Cozy"
              href="/mi-cuenta/cozy"
              description="Un espacio para ordenar una intención, encontrar una lección o preparar una pregunta para el círculo. Con fuentes citadas y memoria opcional."
              footer={
                <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">
                  <Sparkles size={13} aria-hidden="true" /> Abrir conversación
                </span>
              }
            />

            {FEATURES.FEATURE_DK_HOLISTIC_LANDING ? (
              <MemberCard
                tone="feature"
                eyebrow="Red Holística"
                title="Explora tu red consciente"
                href="/red-holistica"
                description="Mazo de perfiles por intención, compatibilidad, círculos pequeños y tu ciudad en formación. De América al mundo."
                footer={
                  <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">
                    <Compass size={13} aria-hidden="true" /> Entrar a la red →
                  </span>
                }
              />
            ) : null}

            {FEATURES.FEATURE_DK_HOLISTIC_LANDING ? (
              <MemberCard
                eyebrow="Match consciente"
                title="Conversaciones conscientes"
                href="/mi-cuenta/conversaciones"
                description="Tu bandeja privada de mensajes. Solo se abre cuando dos personas declaran la misma intención (Match MUTUAL); nunca se comparten correo ni teléfono."
                footer={
                  <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">
                    <Compass size={13} aria-hidden="true" /> Abrir bandeja →
                  </span>
                }
              />
            ) : null}

            {FEATURES.FEATURE_DK_HOLISTIC_LANDING ? (
              mazo?.perfilPropio ? (
                <MemberCard
                  eyebrow="Match holístico"
                  title="Tu perfil holístico"
                  href="/red-holistica#como-funciona"
                  description={
                    mazo?.mutuos?.length
                      ? `${mazo.mutuos.length} match(es) consciente(s): ambas personas declararon la misma intención. Solo se muestran cuando es recíproco.`
                      : "Tu perfil está en el mazo cuando activas la visibilidad; el interés solo se revela si es mutuo."
                  }
                  footer={
                    <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">
                      <Compass size={13} aria-hidden="true" /> Abrir el mazo →
                    </span>
                  }
                />
              ) : (
                <MemberCard
                  tone="feature"
                  eyebrow="Match holístico"
                  title="Completa tu perfil holístico"
                  href="/red-holistica#como-funciona"
                  description="Aún no tienes perfil holístico, así que no apareces en el mazo. Elige tus intenciones, prácticas y ciudad: tu perfil es privado hasta que actives la visibilidad (opt-in)."
                  footer={
                    <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">
                      <Compass size={13} aria-hidden="true" /> Completar perfil →
                    </span>
                  }
                />
              )
            ) : null}

            <HubAcademiaCard />
            <HubJournalCard />

            <MemberCard
              eyebrow="Perfil"
              title={session.name || "Tu perfil"}
              description={
                <>
                  {session.email}
                  <br />
                  Nombre visible, bio y privacidad.
                </>
              }
              footer={
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/mi-cuenta/perfil"
                    className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                  >
                    Editar perfil →
                  </Link>
                  <Link
                    href="/mi-cuenta/privacidad"
                    className="text-[12px] text-dk-humo underline underline-offset-4 hover:text-dk-oro-tinta"
                  >
                    Privacidad
                  </Link>
                </div>
              }
            />
          </section>

          {FEATURES.FEATURE_DK_HOLISTIC_LANDING ? (
            <nav aria-label="Atajos de Red Holística y comunidad" className="mt-6 rounded-[20px] border border-dk-linea bg-white/55 p-4 sm:p-5">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">
                Red Holística · secciones del hub
              </p>
              <ul className="flex flex-wrap gap-2">
                {[
                  ["Match", "/red-holistica#como-funciona"],
                  ["Mapa / Nodos", "/red-holistica#ciudades"],
                  ["Casas y Experiencias", "/red-holistica#casas"],
                  ["Constelación", "/red-holistica#constelacion"],
                  ["Profesionales / Casas", "/red-holistica#profesionales"],
                  ["Cozy en la red", "/red-holistica#cozy"],
                ].map(([label, href]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="inline-flex min-h-[36px] items-center rounded-full border border-dk-linea bg-white/80 px-3.5 text-[11px] font-semibold text-dk-cafe transition hover:border-dk-oro hover:text-dk-oro-tinta"
                    >
                      {label} →
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mb-3 mt-5 text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">
                Tu espacio privado
              </p>
              <ul className="flex flex-wrap gap-2">
                {[
                  ["Red Holística", "/red-holistica"],
                  ["Conversaciones conscientes", "/mi-cuenta/conversaciones"],
                  ["Comunidad", "/mi-cuenta/comunidad"],
                  ["Círculos", "/mi-cuenta/comunidad/circulos"],
                  ["Cozy", "/mi-cuenta/cozy"],
                  ["Academia", "/mi-cuenta/academia"],
                  ["Bitácora", "/mi-cuenta/bitacora"],
                  ["Notificaciones", "/mi-cuenta/notificaciones"],
                ].map(([label, href]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="inline-flex min-h-[36px] items-center rounded-full border border-dk-linea bg-white/80 px-3.5 text-[11px] font-semibold text-dk-cafe transition hover:border-dk-oro hover:text-dk-oro-tinta"
                    >
                      {label} →
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <section aria-labelledby="dk-sesiones" className="mt-10">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.26em] text-dk-oro-tinta">
                  <Compass size={13} aria-hidden="true" /> Acompañamiento
                </p>
                <h2 id="dk-sesiones" className="font-serif text-[clamp(1.5rem,2.6vw,2rem)] text-dk-cafe">
                  Tus sesiones
                </h2>
                <p className="mt-1 max-w-[46ch] text-[12px] leading-[1.7] text-dk-humo">
                  Puedes reagendar o cancelar desde aquí. Los cambios se confirman al momento.
                </p>
              </div>
              <SessionActions />
            </div>
            <AccountPanel
              customer={{ name: session.name, email: session.email }}
              initialAppointments={appointments}
              membershipUntil={membershipUntil}
              canPay={paymentsReady()}
              paidNotice={params.pago === "ok"}
              communityEnabled={FEATURES.FEATURE_DK_MEMBER_PROFILE}
              communityFeedEnabled={FEATURES.FEATURE_DK_COMMUNITY}
              showShortcuts={false}
              showHeader={false}
            />
          </section>
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}

/** Avisos sin leer (comunidad + Red Holística); si una lectura falla, el hub sigue igual. */
async function loadUnread(customerId: string): Promise<number> {
  try {
    return await leerNoLeidasMiembro(customerId);
  } catch {
    return 0;
  }
}

/** Lee las citas de la persona: mismo criterio que `GET /api/appointments`. */
async function loadAppointments(customerId: string, email: string): Promise<Appointment[]> {
  try {
    const rows = await prisma.appointment.findMany({
      where: {
        OR: [{ customerId }, { clientEmail: email.toLowerCase() }],
      },
      orderBy: { date: "desc" },
      include: { assignee: { select: { id: true, name: true } } },
      take: 60,
    });

    return rows.map(
      (row): Appointment => ({
        id: row.id,
        clientName: row.clientName,
        clientEmail: row.clientEmail,
        clientPhone: row.clientPhone,
        date: row.date.toISOString(),
        service: row.service,
        modality: row.modality as Modality,
        status: row.status as Appointment["status"],
        depositPaid: row.depositPaid,
        depositAmount: row.depositAmount,
        paymentOption: parseReadingPaymentOption(row.paymentOption),
        remainingAmount: row.remainingAmount ?? null,
        assigneeId: row.assignee?.id ?? null,
        assigneeName: row.assignee?.name ?? null,
      }),
    );
  } catch {
    // Sin base de datos la página sigue siendo usable: el panel reintenta.
    return [];
  }
}

/** Fin de la membresía vigente, o `null` si no tiene. */
async function loadMembershipEnd(customerId: string): Promise<string | null> {
  try {
    const active = await prisma.membership.findFirst({
      where: { customerId, status: "ACTIVE", endsAt: { gt: new Date() } },
      orderBy: { endsAt: "desc" },
      select: { endsAt: true },
    });
    return active?.endsAt?.toISOString() ?? null;
  } catch {
    return null;
  }
}

/** ¿La clienta ya guardó su perfil de miembro alguna vez? (onboarding PR 6). */
async function loadOnboarding(customerId: string): Promise<boolean> {
  try {
    const perfil = await prisma.memberProfile.findUnique({
      where: { customerId },
      select: { onboardingCompletedAt: true },
    });
    return Boolean(perfil?.onboardingCompletedAt);
  } catch {
    return false;
  }
}

/** Aviso cuando se llega desde el enlace del correo de recuperación. */
function ResetNotice() {
  return (
    <div className="mx-auto mb-5 w-full max-w-[440px] rounded-xl border border-dk-oro bg-dk-oro/12 px-4 py-3 text-center text-[12px] leading-relaxed text-dk-oro-tinta">
      Llegaste desde tu enlace de recuperación.{" "}
      <a href="/mi-cuenta/restablecer" className="font-semibold underline underline-offset-2">
        Crea tu nueva contraseña aquí
      </a>
      .
    </div>
  );
}
