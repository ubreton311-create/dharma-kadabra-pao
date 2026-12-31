/**
 * Membresía · Fase 1 Comunidad 2027.
 *
 * Estado de la membresía anual de la clienta y capacidades que esta le
 * concede hoy (ver `lib/entitlements.ts`). La contratación sigue en
 * `/planes/membresia`; aquí solo se consulta.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider, Kicker, SectionTitle } from "@/components/dk/ui";
import { getCustomerSession } from "@/lib/customer-auth";
import { membershipState, type MembershipState } from "@/lib/data/membership";
import { listEntitlements, type EntitlementKey } from "@/lib/entitlements";
import { prisma } from "@/lib/prisma";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Tu membresía · Dharma Kadabra",
  description: "Estado de tu membresía anual y los accesos que incluye.",
  path: "/mi-cuenta/membresia",
  image: "cuenta",
});

const STATE_LABEL: Record<MembershipState, string> = {
  ACTIVE: "Activa",
  EXPIRED: "Vencida",
  PENDING: "Pendiente de pago",
  CANCELED: "Cancelada",
};

const ENTITLEMENT_LABEL: Record<EntitlementKey, string> = {
  COMMUNITY_ACCESS: "Comunidad privada",
  ACADEMIA_ACCESS: "Academia",
  COZY_MEMORY: "Memoria extendida de Cozy",
  JOURNAL_PRIVATE: "Diario privado",
};

function formatDate(value: Date | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeZone: "America/Tijuana" }).format(value);
}

export default async function MiCuentaMembresiaPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=/mi-cuenta/membresia");

  const [membership, entitlements] = await Promise.all([
    loadLatestMembership(session.id),
    listEntitlements(session.id),
  ]);
  const state = membership ? membershipState(membership) : null;
  const endsLabel = formatDate(membership?.endsAt ?? null);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <section className="px-[clamp(20px,6vw,104px)] pb-[clamp(64px,9vw,120px)] pt-[118px]">
          <div className="mx-auto w-full max-w-[1000px]">
            <Link
              href="/mi-cuenta"
              className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4"
            >
              ← Volver a Mi Cuenta
            </Link>
            <div className="mb-10 mt-6">
              <Kicker align="left">Tu espacio personal</Kicker>
              <SectionTitle as="h1">
                Tu <em className="italic text-dk-oro-tinta">membresía.</em>
              </SectionTitle>
            </div>

            <div className="rounded-[22px] border border-dk-linea bg-white/60 px-6 py-8">
              {membership && state ? (
                <>
                  <p className="text-[10px] uppercase tracking-[.2em] text-dk-humo">Estado</p>
                  <p className="mt-1 font-serif text-2xl text-dk-cafe">{STATE_LABEL[state]}</p>
                  {state === "ACTIVE" && endsLabel ? (
                    <p className="mt-2 text-[13px] text-dk-humo">Vigente hasta el {endsLabel}.</p>
                  ) : null}
                  {state === "EXPIRED" && endsLabel ? (
                    <p className="mt-2 text-[13px] text-dk-humo">Venció el {endsLabel}.</p>
                  ) : null}
                </>
              ) : (
                <>
                  <p className="font-serif text-2xl text-dk-cafe">Todavía no tienes membresía</p>
                  <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-dk-humo">
                    La membresía anual abre la comunidad privada y los demás accesos del
                    Camino completo.
                  </p>
                  <Link
                    href="/planes/membresia"
                    className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-full border border-dk-oro bg-dk-oro px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-cafe"
                  >
                    Conoce la membresía anual
                  </Link>
                </>
              )}

              {entitlements.length > 0 ? (
                <div className="mt-8 border-t border-dk-linea pt-6">
                  <h2 className="font-serif text-xl text-dk-cafe">Tus accesos</h2>
                  <ul className="mt-3 space-y-2">
                    {entitlements.map((key) => (
                      <li key={key} className="text-[13px] text-dk-cafe">
                        <span aria-hidden="true" className="mr-2 text-dk-oro-tinta">✦</span>
                        {ENTITLEMENT_LABEL[key]}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}

async function loadLatestMembership(customerId: string) {
  try {
    return await prisma.membership.findFirst({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      select: { plan: true, status: true, endsAt: true },
    });
  } catch {
    return null;
  }
}
