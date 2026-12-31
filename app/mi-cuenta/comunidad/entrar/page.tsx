/**
 * Entrada por invitación · Fase 2 Comunidad 2027 (Apéndice §3).
 *
 * Página de aterrizaje del enlace que se envía por correo: no exige membresía
 * (la invitación es para quien todavía no la tiene), pero sí sesión de clienta.
 * El canje real lo hace la API: aquí solo se muestra el estado.
 */
import type { Metadata } from "next";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { CommunityShell } from "@/components/dk/community/community-shell";
import { InviteRedeem } from "@/components/dk/community/invite-redeem";
import { DkToastProvider } from "@/components/dk/ui";
import { guardCommunitySession } from "@/lib/community/page-guard";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Tu invitación · Comunidad Dharma Kadabra",
  description: "Acepta la invitación de un solo uso a la comunidad privada de Dharma Kadabra.",
  path: "/mi-cuenta/comunidad/entrar",
  image: "cuenta",
});

export default async function EntrarPorInvitacionPage({
  searchParams,
}: {
  searchParams: Promise<{ invitacion?: string | string[] }>;
}) {
  await guardCommunitySession("/mi-cuenta/comunidad/entrar");
  const params = await searchParams;
  const raw = params.invitacion;
  const token = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <CommunityShell
          eyebrow="Comunidad privada"
          title={<>Tu <em className="italic text-dk-oro-tinta">invitación.</em></>}
          subtitle="Un lugar pequeño, con nombre y apellido. Entramos por invitación, no por registro abierto."
        >
          <div className="rounded-[26px] border border-dk-linea bg-white/70 p-6">
            <InviteRedeem token={token} />
          </div>
        </CommunityShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
