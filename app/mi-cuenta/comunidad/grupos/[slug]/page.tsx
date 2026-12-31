/**
 * Un grupo · Fase 2 Comunidad 2027.
 *
 * Los grupos `MEMBERS` muestran la invitación a unirse antes del feed; los
 * `PUBLIC` se leen sin unirse. La caja de publicación solo aparece si ya es
 * miembro (el servidor también lo exige al publicar).
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { CommunityDenied } from "@/components/dk/community/community-denied";
import { CommunityNotice, CommunityShell } from "@/components/dk/community/community-shell";
import { FeedView } from "@/components/dk/community/feed-view";
import { GroupJoinButton } from "@/components/dk/community/group-join-button";
import { DkToastProvider } from "@/components/dk/ui";
import { GROUP_VISIBILITY_LABELS } from "@/lib/community/types";
import { guardCommunityPage } from "@/lib/community/page-guard";
import { loadFeed, loadGroup, loadGroups, loadNotifications } from "@/lib/community/page-data";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return pageMetadata({
    title: "Grupo · Comunidad Dharma Kadabra",
    description: `Grupo ${slug} de la comunidad privada de Dharma Kadabra.`,
    path: `/mi-cuenta/comunidad/grupos/${slug}`,
    image: "cuenta",
  });
}

export default async function GrupoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const callbackUrl = `/mi-cuenta/comunidad/grupos/${slug}`;
  const guard = await guardCommunityPage(callbackUrl);

  if (guard.kind === "no-membership") {
    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="bg-dk-crema text-dk-cafe">
          <CommunityShell title={<>Los <em className="italic text-dk-oro-tinta">grupos.</em></>}>
            <CommunityDenied />
          </CommunityShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const [group, notifications] = await Promise.all([
    loadGroup(slug, guard.customerId),
    loadNotifications(guard.customerId),
  ]);
  if (!group.data) notFound();

  const canRead = group.data.visibility === "PUBLIC" || group.data.isMember;
  const [feed, myGroups] = await Promise.all([
    canRead ? loadFeed(guard.customerId, { groupId: group.data.id }) : Promise.resolve(null),
    loadGroups(guard.customerId),
  ]);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <CommunityShell
          active="/mi-cuenta/comunidad/grupos"
          unread={notifications.data.unread}
          eyebrow={GROUP_VISIBILITY_LABELS[group.data.visibility]}
          title={group.data.name}
          subtitle={group.data.description || "Un círculo dentro de la comunidad."}
          action={<GroupJoinButton group={group.data} />}
        >
          {!canRead ? (
            <CommunityNotice
              title="Este grupo es para sus miembros"
              body="Únete para leer y participar en las conversaciones de este grupo."
            />
          ) : feed === null || feed.failed ? (
            <CommunityNotice
              title="No pudimos cargar el grupo"
              body="Vuelve a intentarlo en un minuto."
            />
          ) : (
            <FeedView
              initialPosts={feed.data.posts}
              initialCursor={feed.data.nextCursor}
              groups={myGroups.data.filter((item) => item.isMember)}
              fixedGroupId={group.data.id}
              showComposer={group.data.isMember}
              emptyTitle="Este grupo aún no tiene publicaciones."
              emptyBody="Abre la conversación contando por qué estás aquí."
            />
          )}
        </CommunityShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
