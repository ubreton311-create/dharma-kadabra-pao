/**
 * Sala de comunidad · PR 6.
 *
 * Primera pintura en el servidor: vista pública de la sala y primera página
 * de mensajes visibles. Si la sala no existe, está archivada o es privada sin
 * pertenencia, se muestra un aviso honesto con vuelta al listado (nunca el
 * contenido). El chat (`SalaChat`) envía y pagina por API.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { CommunityDenied } from "@/components/dk/community/community-denied";
import {
  CommunityNotice,
  CommunityShell,
} from "@/components/dk/community/community-shell";
import { SalaChat } from "@/components/dk/community/sala-chat";
import { DkToastProvider } from "@/components/dk/ui";
import { guardCommunityPage } from "@/lib/community/page-guard";
import { loadNotifications } from "@/lib/community/page-data";
import { SALA_KIND_LABEL } from "@/lib/holistica/salas";
import { cargarDetalleSala } from "@/lib/holistica/salas-servidor";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return pageMetadata({
    title: `Sala ${slug} · Comunidad Dharma Kadabra`,
    description: "Sala de chat de la comunidad privada de Dharma Kadabra.",
    path: `/mi-cuenta/comunidad/salas/${slug}`,
    image: "cuenta",
  });
}

export default async function SalaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guard = await guardCommunityPage(`/mi-cuenta/comunidad/salas/${slug}`);

  if (guard.kind === "no-membership") {
    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="bg-dk-crema text-dk-cafe">
          <CommunityShell title={<>La <em className="italic text-dk-oro-tinta">sala.</em></>}>
            <CommunityDenied />
          </CommunityShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const [detalle, notifications] = await Promise.all([
    cargarDetalleSala(guard.customerId, slug),
    loadNotifications(guard.customerId),
  ]);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <CommunityShell
          active="/mi-cuenta/comunidad/salas"
          unread={notifications.data.unread}
          title={<>La <em className="italic text-dk-oro-tinta">sala.</em></>}
          subtitle={
            detalle.ok
              ? `${detalle.sala.name} · ${SALA_KIND_LABEL[detalle.sala.kind]}${detalle.sala.isPrivate ? " · Privada" : ""}${detalle.sala.ciudad ? ` · ${detalle.sala.ciudad}` : ""}. Lo que se comparte aquí queda entre las compañeras de la sala.`
              : "Conversación de la comunidad privada."
          }
        >
          <p className="mb-4 text-[12px]">
            <Link href="/mi-cuenta/comunidad/salas" className="font-semibold text-dk-oro-tinta underline underline-offset-4">
              ← Todas las salas
            </Link>
          </p>
          {!detalle.ok ? (
            <CommunityNotice
              title={detalle.code === "SIN_ACCESO" ? "Esta sala es privada" : "Sala no disponible"}
              body={
                detalle.code === "SIN_ACCESO"
                  ? "Solo entra quien pertenece a esta sala (participa en su círculo o comparte su ciudad). Si crees que es un error, escríbenos."
                  : detalle.error
              }
              action={
                <Link href="/mi-cuenta/comunidad/salas" className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4">
                  Volver a las salas →
                </Link>
              }
            />
          ) : (
            <SalaChat
              slug={detalle.sala.slug}
              zona={detalle.sala.zona}
              initialMensajes={detalle.mensajes}
              initialCursor={detalle.nextCursor}
            />
          )}
        </CommunityShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
