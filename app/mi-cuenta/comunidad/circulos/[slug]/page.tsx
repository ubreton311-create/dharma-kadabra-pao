/**
 * Detalle de un círculo · Fase lógica PR B.
 *
 * Solo existe con datos reales: si el flag está apagado o el círculo no es
 * visible para ti (privado y ajeno), responde 404 — el mismo que para un
 * slug inexistente. Las sesiones, el enlace y las respuestas de la consigna
 * solo viajan hacia adentro del círculo.
 */

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import { CirculoDetalle } from "@/components/dk/member/circulos-detalle";
import { getCustomerSession } from "@/lib/customer-auth";
import { circlesPageViewer } from "@/lib/circles/access";
import { obtenerCirculo } from "@/lib/circles/service";
import { prisma } from "@/lib/prisma";
import { getStaffPrincipal } from "@/lib/rbac";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return pageMetadata({
    title: `Círculo ${slug} · Dharma Kadabra`,
    description: "Detalle del círculo: sesiones, consigna del día y cupo en vivo.",
    path: `/mi-cuenta/comunidad/circulos/${slug}`,
    image: "cuenta",
  });
}

export default async function CirculoDetallePage({ params }: Params) {
  const { slug } = await params;
  const session = await getCustomerSession();
  if (!session) {
    redirect(`/mi-cuenta?callbackUrl=${encodeURIComponent(`/mi-cuenta/comunidad/circulos/${slug}`)}`);
  }

  const viewer = await circlesPageViewer();
  if (!viewer.featureOn) notFound();

  const now = new Date();
  const staff = await getStaffPrincipal().catch(() => null);
  const resultado = await obtenerCirculo(
    { slug, viewerId: viewer.customerId, esStaff: staff?.role === "ADMIN" },
    now,
    prisma as never,
  ).catch(() => null);
  if (!resultado?.ok) notFound();

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="circulos">
          <CirculoDetalle circulo={resultado.data} hasMembership={viewer.hasMembership} now={now} />
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
