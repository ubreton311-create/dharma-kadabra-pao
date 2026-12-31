/**
 * Grupos de la comunidad · Fase 2 Comunidad 2027.
 *
 * Lista los grupos visibles (los `PRIVATE` solo si ya se pertenece), permite
 * unirse y crear uno nuevo. Quien crea un grupo queda como moderadora.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { CommunityDenied } from "@/components/dk/community/community-denied";
import { CommunityNotice, CommunityShell } from "@/components/dk/community/community-shell";
import { GroupCreateForm } from "@/components/dk/community/group-create-form";
import { GroupJoinButton } from "@/components/dk/community/group-join-button";
import { DkToastProvider } from "@/components/dk/ui";
import { GROUP_VISIBILITY_LABELS } from "@/lib/community/types";
import { guardCommunityPage } from "@/lib/community/page-guard";
import { loadGroups, loadNotifications } from "@/lib/community/page-data";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Grupos · Comunidad Dharma Kadabra",
  description: "Los grupos del círculo privado de Dharma Kadabra.",
  path: "/mi-cuenta/comunidad/grupos",
  image: "cuenta",
});

export default async function GruposPage() {
  const guard = await guardCommunityPage("/mi-cuenta/comunidad/grupos");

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

  const [groups, notifications] = await Promise.all([
    loadGroups(guard.customerId),
    loadNotifications(guard.customerId),
  ]);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <CommunityShell
          active="/mi-cuenta/comunidad/grupos"
          unread={notifications.data.unread}
          eyebrow="Comunidad privada"
          title={<>Los <em className="italic text-dk-oro-tinta">grupos.</em></>}
          subtitle="Círculos pequeños dentro de la comunidad: lunas, runas, lecturas compartidas. Entra al que te llame."
          action={<GroupCreateForm />}
        >
          {groups.failed ? (
            <CommunityNotice
              title="No pudimos cargar los grupos"
              body="Vuelve a intentarlo en un minuto; tus grupos siguen intactos."
            />
          ) : groups.data.length === 0 ? (
            <CommunityNotice
              title="Todavía no hay grupos"
              body="Crea el primero: ponle nombre, cuenta para qué se reúne y decide quién puede entrar."
            />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {groups.data.map((group) => (
                <li
                  key={group.id}
                  className="flex flex-col justify-between rounded-[26px] border border-dk-linea bg-white/70 p-5"
                >
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
                      {GROUP_VISIBILITY_LABELS[group.visibility]}
                    </p>
                    <h2 className="mt-1 font-serif text-xl text-dk-cafe">
                      <Link href={`/mi-cuenta/comunidad/grupos/${group.slug}`} className="underline-offset-4 hover:underline">
                        {group.name}
                      </Link>
                    </h2>
                    <p className="mt-2 text-[13px] leading-relaxed text-dk-humo">
                      {group.description || "Sin descripción todavía."}
                    </p>
                  </div>
                  <div className="mt-5 flex items-end justify-between gap-3">
                    <GroupJoinButton group={group} size="sm" />
                    <Link
                      href={`/mi-cuenta/comunidad/grupos/${group.slug}`}
                      className="text-[11px] font-semibold text-dk-oro-tinta underline underline-offset-4"
                    >
                      Abrir grupo →
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CommunityShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
