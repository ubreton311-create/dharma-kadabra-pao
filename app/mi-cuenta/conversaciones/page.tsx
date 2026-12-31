/** Conversaciones conscientes · espacio de miembro · PR 4. */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { MemberPageHeader, MemberPill } from "@/components/dk/member/parts";
import { ConversacionesConscientes } from "@/components/dk/member/conversaciones";
import { getCustomerSession } from "@/lib/customer-auth";
import { leerNoLeidasMiembro } from "@/lib/member/unread";
import { FEATURES } from "@/lib/features";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Conversaciones conscientes · Dharma Kadabra",
  description: "Mensajes privados tras un Match consciente recíproco.",
  path: "/mi-cuenta/conversaciones",
  image: "cuenta",
});

export default async function ConversacionesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fconversaciones");
  if (!FEATURES.FEATURE_DK_HOLISTIC_LANDING) redirect("/mi-cuenta");
  const { c } = await searchParams;
  /* Campana combinada (comunidad + red): el MemberNav enlaza a /mi-cuenta/notificaciones. */
  const unread = await leerNoLeidasMiembro(session.id).catch(() => 0);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="conversaciones" pathname="/mi-cuenta/conversaciones" unread={unread}>
          <MemberPageHeader
            kicker="Red Holística"
            title="Conversaciones"
            accent="conscientes"
            intro="Un espacio privado que solo se abre tras un Match MUTUAL: ambas personas declararon la misma intención. Sin correos, teléfonos ni perfiles públicos ajenos."
            action={<MemberPill tone="gold">Solo MUTUAL</MemberPill>}
          />
          <ConversacionesConscientes initialId={typeof c === "string" ? c : ""} />
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
