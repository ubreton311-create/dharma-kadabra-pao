/**
 * Feed de la comunidad · Fase 2 Comunidad 2027.
 *
 * Ruta privada: detrás de `FEATURE_DK_COMMUNITY`, sesión de clienta y
 * `COMMUNITY_ACCESS` (ver `lib/community/access.ts`). No hay versión pública:
 * con el flag apagado se explica que el círculo abre con la membresía, en vez
 * de devolver al hub (desde el menú eso parecía un enlace roto).
 *
 * La primera página se pinta en el servidor; `FeedView` se encarga de publicar,
 * reaccionar y pedir «Ver más» sin recargar.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/dk/site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { CommunityClosed } from "@/components/dk/community/community-closed";
import { CommunityDenied } from "@/components/dk/community/community-denied";
import {
  CommunityNotice,
  CommunityShell,
} from "@/components/dk/community/community-shell";
import { FeedView } from "@/components/dk/community/feed-view";
import { DkToastProvider } from "@/components/dk/ui";
import { guardCommunityFeed } from "@/lib/community/page-guard";
import {
  loadFeed,
  loadGroups,
  loadNotifications,
} from "@/lib/community/page-data";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Comunidad · Dharma Kadabra",
  description: "El círculo privado de clientas de Dharma Kadabra.",
  path: "/mi-cuenta/comunidad",
  image: "cuenta",
});

export default async function ComunidadPage() {
  const guard = await guardCommunityFeed("/mi-cuenta/comunidad");

  if (guard.kind === "feature-off") {
    return (
      <DkToastProvider>
        <SiteHeader />
        <main className="bg-dk-crema text-dk-cafe">
          <CommunityShell
            tabs={false}
            title={
              <>
                El círculo{" "}
                <em className="italic text-dk-oro-tinta">privado.</em>
              </>
            }
          >
            <CommunityClosed />
          </CommunityShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  if (guard.kind === "no-membership") {
    return (
      <DkToastProvider>
        <SiteHeader />
        <main className="bg-dk-crema text-dk-cafe">
          <CommunityShell
            title={
              <>
                El círculo{" "}
                <em className="italic text-dk-oro-tinta">privado.</em>
              </>
            }
          >
            <CommunityDenied />
          </CommunityShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const [feed, groups, notifications] = await Promise.all([
    loadFeed(guard.customerId),
    loadGroups(guard.customerId),
    loadNotifications(guard.customerId),
  ]);

  const myGroups = groups.data.filter((group) => group.isMember);

  return (
    <DkToastProvider>
      <SiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <CommunityShell
          active="/mi-cuenta/comunidad"
          unread={notifications.data.unread}
          title={
            <>
              Tu <em className="italic text-dk-oro-tinta">círculo.</em>
            </>
          }
          subtitle="Lo que comparten las clientas de la comunidad. Todo queda entre nosotras: nada de esto se publica fuera de tu cuenta."
        >
          {feed.failed ? (
            <CommunityNotice
              title="No pudimos cargar el feed"
              body="La comunidad sigue aquí; el servidor no pudo leer las publicaciones en este momento. Inténtalo de nuevo en un minuto."
            />
          ) : (
            <>
              {myGroups.length > 0 ? (
                <section aria-label="Tus grupos" className="mb-6">
                  <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">
                    Tus grupos
                  </h2>
                  <ul className="flex gap-2 overflow-x-auto pb-2">
                    {myGroups.map((group) => (
                      <li key={group.id}>
                        <Link
                          href={`/mi-cuenta/comunidad/grupos/${group.slug}`}
                          className="inline-flex min-h-[38px] items-center rounded-full border border-dk-linea bg-white/70 px-4 text-[12px] font-semibold text-dk-cafe transition hover:border-dk-oro"
                        >
                          {group.name}
                          <span className="ml-2 text-[11px] text-dk-humo/80">
                            {group.memberCount}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <FeedView
                initialPosts={feed.data.posts}
                initialCursor={feed.data.nextCursor}
                groups={myGroups}
              />
            </>
          )}
        </CommunityShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
