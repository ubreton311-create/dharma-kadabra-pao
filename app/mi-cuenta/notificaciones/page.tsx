/**
 * Notificaciones · espacio de miembro · Dharma Kadabra 2027
 *
 * Solo pide sesión de `Customer`. Los avisos llegan del feed (respuestas,
 * reacciones, grupos y moderación) y viven tras los flags de comunidad; con
 * los flags apagados la página explica cuándo aparecerán en lugar de mostrar
 * una lista vacía sin sentido.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { DkToastProvider } from "@/components/dk/ui";
import { MemberShell } from "@/components/dk/member/member-shell";
import {
  MemberEmpty,
  MemberErrorNote,
  MemberPageHeader,
  MemberPill,
} from "@/components/dk/member/parts";
import { MarkAllRead } from "@/components/dk/member/mark-all-read";
import { getCustomerSession } from "@/lib/customer-auth";
import { FEATURES } from "@/lib/features";
import { loadNotifications } from "@/lib/community/page-data";
import type { CommunityNotificationDto } from "@/lib/community/types";
import { cargarDbNotificaciones } from "@/lib/holistica/mensajeria-servidor";
import { contarNoLeidasHolisticas, listarNotificacionesHolisticas } from "@/lib/holistica/notifications";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Notificaciones · Dharma Kadabra",
  description: "Respuestas, reacciones y avisos del círculo privado.",
  path: "/mi-cuenta/notificaciones",
  image: "cuenta",
});

const TYPE_LABEL: Record<CommunityNotificationDto["type"], string> = {
  COMMENT: "Respuesta",
  REACTION: "Reacción",
  GROUP_JOIN: "Grupo",
  MODERATION: "Moderación",
};

const DATE_FORMAT = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Tijuana",
});

export default async function NotificacionesPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fnotificaciones");

  const enabled = FEATURES.FEATURE_DK_COMMUNITY && FEATURES.FEATURE_DK_NOTIFICATIONS;
  const [loaded, dbHolistica] = await Promise.all([
    enabled
      ? loadNotifications(session.id)
      : Promise.resolve({ data: { notifications: [], unread: 0 }, failed: false }),
    FEATURES.FEATURE_DK_HOLISTIC_LANDING ? cargarDbNotificaciones() : Promise.resolve(null),
  ]);
  const { notifications, unread } = loaded.data;
  const avisosRed = FEATURES.FEATURE_DK_HOLISTIC_LANDING
    ? await listarNotificacionesHolisticas(dbHolistica, session.id)
    : [];
  const noLeidasRed = FEATURES.FEATURE_DK_HOLISTIC_LANDING
    ? await contarNoLeidasHolisticas(dbHolistica, session.id)
    : 0;
  const totalNoLeidas = unread + noLeidasRed;

  /** Línea de tiempo única: avisos del círculo + avisos de la Red Holística. */
  const elementos = [
    ...notifications.map((n) => ({ origen: "comunidad" as const, at: n.createdAt, dato: n })),
    ...avisosRed.map((n) => ({ origen: "red" as const, at: n.createdAt, dato: n })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="notificaciones" unread={totalNoLeidas}>
          <MemberPageHeader
            kicker="Avisos"
            title="Lo que pasó en tu"
            accent="círculo y red"
            intro="Respuestas a lo que escribiste, avisos de moderación y novedades de tu Red Holística (match, mensajes, reservas y solicitudes)."
            action={
              totalNoLeidas > 0 ? (
                <MemberPill tone="gold">{totalNoLeidas} sin leer</MemberPill>
              ) : (
                <MemberPill tone="neutral">Al día</MemberPill>
              )
            }
          />

          {!enabled && elementos.length === 0 ? (
            <MemberEmpty
              icon={Bell}
              title="Los avisos llegan con la comunidad"
              body="Cuando la comunidad privada se abra en tu cuenta, aquí verás quién respondió, quién reaccionó y cualquier aviso de moderación. Mientras tanto no hay nada pendiente."
              action={{ label: "Ver mi membresía", href: "/mi-cuenta/membresia" }}
            />
          ) : loaded.failed ? (
            <MemberErrorNote
              title="No pudimos leer tus avisos"
              body="La página sigue aquí; el servidor no pudo consultarlos en este momento. Vuelve en un minuto o entra directo a la comunidad."
            />
          ) : elementos.length === 0 ? (
            <MemberEmpty
              icon={Bell}
              title="Nada nuevo por ahora"
              body="Cuando alguien responda a una publicación tuya o tengas novedades en tu Red Holística, aparecerá aquí."
              action={{ label: "Ir a la Red Holística", href: "/red-holistica" }}
            />
          ) : (
            <>
              {totalNoLeidas > 0 ? (
                <div className="mb-3 flex justify-end">
                  <MarkAllRead holistic={FEATURES.FEATURE_DK_HOLISTIC_LANDING} />
                </div>
              ) : null}
              <ul className="space-y-2">
                {elementos.map((item) => {
                  if (item.origen === "red") {
                    const aviso = item.dato;
                    return (
                      <li key={`red-${aviso.id}`}>
                        <article className={`rounded-[20px] border px-5 py-4 ${aviso.readAt ? "border-dk-linea bg-white/50" : "border-dk-oro/50 bg-white/80"}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                              <span className="rounded-full bg-dk-oro/20 px-2.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                                {aviso.label}
                              </span>
                              {!aviso.readAt ? (
                                <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                                  <span aria-hidden="true" className="size-1.5 rounded-full bg-dk-oro" />
                                  Nuevo
                                </span>
                              ) : null}
                            </span>
                            <time dateTime={aviso.createdAt} className="text-[10.5px] tabular-nums text-dk-humo/80">
                              {DATE_FORMAT.format(new Date(aviso.createdAt))}
                            </time>
                          </div>
                          <p className="mt-2 text-[13px] font-semibold leading-[1.6] text-dk-cafe">{aviso.title}</p>
                          {aviso.body ? <p className="mt-1 text-[12.5px] leading-[1.7] text-dk-humo">{aviso.body}</p> : null}
                          {aviso.targetUrl ? (
                            <Link href={aviso.targetUrl} className="mt-2 inline-block text-[11.5px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline">
                              Abrir →
                            </Link>
                          ) : null}
                        </article>
                      </li>
                    );
                  }
                  const notification = item.dato;
                  return (
                    <li key={`comunidad-${notification.id}`}>
                      <article
                        className={[
                          "rounded-[20px] border px-5 py-4",
                          notification.read
                            ? "border-dk-linea bg-white/50"
                            : "border-dk-oro/50 bg-white/80",
                        ].join(" ")}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2">
                            <span className="rounded-full bg-dk-arena/80 px-2.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                              {TYPE_LABEL[notification.type]}
                            </span>
                            {!notification.read ? (
                              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                                <span aria-hidden="true" className="size-1.5 rounded-full bg-dk-oro" />
                                Nuevo
                              </span>
                            ) : null}
                          </span>
                          <time
                            dateTime={notification.createdAt}
                            className="text-[10.5px] tabular-nums text-dk-humo/80"
                          >
                            {DATE_FORMAT.format(new Date(notification.createdAt))}
                          </time>
                        </div>
                        <p className="mt-2 text-[13px] leading-[1.7] text-dk-cafe">
                          {notification.actor ? (
                            <span className="font-medium">{notification.actor.displayName} </span>
                          ) : null}
                          {notification.body}
                        </p>
                        {notification.postId ? (
                          <Link
                            href={`/mi-cuenta/comunidad/publicaciones/${notification.postId}`}
                            className="mt-2 inline-block text-[11.5px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
                          >
                            Ver la publicación →
                          </Link>
                        ) : null}
                      </article>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
