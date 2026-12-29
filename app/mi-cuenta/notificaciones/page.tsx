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
import { SiteHeader } from "@/components/dk/site-header";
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
  const loaded = enabled
    ? await loadNotifications(session.id)
    : { data: { notifications: [], unread: 0 }, failed: false };
  const { notifications, unread } = loaded.data;

  return (
    <DkToastProvider>
      <SiteHeader />
      <main className="min-h-screen bg-dk-crema text-dk-cafe">
        <MemberShell active="notificaciones" unread={unread}>
          <MemberPageHeader
            kicker="Avisos"
            title="Lo que pasó en tu"
            accent="círculo"
            intro="Respuestas a lo que escribiste, reacciones y avisos de moderación. Nada de esto se envía fuera de la plataforma."
            action={
              unread > 0 ? (
                <MemberPill tone="gold">{unread} sin leer</MemberPill>
              ) : (
                <MemberPill tone="neutral">Al día</MemberPill>
              )
            }
          />

          {!enabled ? (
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
          ) : notifications.length === 0 ? (
            <MemberEmpty
              icon={Bell}
              title="Nada nuevo por ahora"
              body="Cuando alguien responda a una publicación tuya o te invite a un grupo, aparecerá aquí. También puedes revisar el feed directamente."
              action={{ label: "Ir al feed", href: "/mi-cuenta/comunidad" }}
            />
          ) : (
            <>
              {unread > 0 ? (
                <div className="mb-3 flex justify-end">
                  <MarkAllRead />
                </div>
              ) : null}
              <ul className="space-y-2">
                {notifications.map((notification) => (
                  <li key={notification.id}>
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
                ))}
              </ul>
            </>
          )}
        </MemberShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
