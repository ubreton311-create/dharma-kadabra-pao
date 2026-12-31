/**
 * Una publicación · Fase 2 Comunidad 2027.
 *
 * Mismas reglas de visibilidad que el feed: si la publicación no existe o no
 * puede verla (grupo ajeno, bloqueo, retirada), la ruta responde 404 sin
 * revelar el motivo.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { CommunityDenied } from "@/components/dk/community/community-denied";
import { CommunityShell } from "@/components/dk/community/community-shell";
import { PostDetail } from "@/components/dk/community/post-detail";
import { DkToastProvider } from "@/components/dk/ui";
import { guardCommunityPage } from "@/lib/community/page-guard";
import { loadComments, loadNotifications, loadPost } from "@/lib/community/page-data";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Publicación · Comunidad Dharma Kadabra",
  description: "Una conversación del círculo privado de Dharma Kadabra.",
  path: "/mi-cuenta/comunidad",
  image: "cuenta",
});

export default async function PublicacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await guardCommunityPage(`/mi-cuenta/comunidad/publicaciones/${id}`);

  if (guard.kind === "no-membership") {
    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="bg-dk-crema text-dk-cafe">
          <CommunityShell title={<>La <em className="italic text-dk-oro-tinta">conversación.</em></>}>
            <CommunityDenied />
          </CommunityShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const [post, notifications] = await Promise.all([
    loadPost(id, guard.customerId),
    loadNotifications(guard.customerId),
  ]);
  if (!post.data) notFound();

  const comments = await loadComments(id, guard.customerId);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <CommunityShell
          active="/mi-cuenta/comunidad"
          unread={notifications.data.unread}
          eyebrow="Comunidad privada"
          title={<>Una <em className="italic text-dk-oro-tinta">conversación.</em></>}
          action={
            <Link
              href="/mi-cuenta/comunidad"
              className="inline-flex min-h-[42px] items-center rounded-full border border-dk-linea bg-white/60 px-5 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
            >
              Volver al feed
            </Link>
          }
        >
          <PostDetail post={post.data} comments={comments.data} />
        </CommunityShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
