/**
 * Salas de comunidad · PR 6.
 *
 * Chat por ciudad, por casa, por círculo y por tema dentro del círculo
 * privado. La puerta es la de la comunidad (`guardCommunityPage`): con la
 * beta abierta, cualquier `Customer` con sesión entra sin membresía de pago.
 * Las salas privadas solo aparecen para quien pertenece a ellas (participa
 * en el círculo o su ciudad coincide); las archivadas no se listan.
 *
 * Estado vacío honesto: si la base aún no tiene salas (o no está aplicada),
 * se dice tal cual y se enlaza a los círculos del hub. Nunca se inventan
 * salas ni mensajes.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { CommunityDenied } from "@/components/dk/community/community-denied";
import { CommunityNotice, CommunityShell } from "@/components/dk/community/community-shell";
import { DkToastProvider } from "@/components/dk/ui";
import { guardCommunityPage } from "@/lib/community/page-guard";
import { loadNotifications } from "@/lib/community/page-data";
import { cargarSalasComunidad } from "@/lib/holistica/salas-servidor";
import { agruparSalasPorKind, SALA_KIND_LABEL, type SalaKind, type SalaVista } from "@/lib/holistica/salas";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Salas · Comunidad Dharma Kadabra",
  description: "Salas de chat por ciudad, casa, círculo y tema en la comunidad privada.",
  path: "/mi-cuenta/comunidad/salas",
  image: "cuenta",
});

const ORDEN: Array<{ kind: SalaKind; titulo: string; vacio: string }> = [
  { kind: "CIUDAD", titulo: "Por ciudad", vacio: "Todavía no hay una sala de tu ciudad. Cuando abra un nodo, su sala aparecerá aquí." },
  { kind: "CASA", titulo: "Por casa", vacio: "Las casas holísticas publicarán su sala cuando abran su espacio." },
  { kind: "CIRCULO", titulo: "Por círculo", vacio: "Cada círculo puede abrir su sala cuando su facilitadora la cree." },
  { kind: "TEMA", titulo: "Por tema", vacio: "Todavía no hay salas por tema. Los círculos y salas de práctica llegarán por aquí." },
];

function horaLocal(iso: string | null, zona: string): string {
  if (!iso) return "Sin mensajes todavía";
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
      timeZone: zona || undefined,
    }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  }
}

function TarjetaSala({ sala }: { sala: SalaVista }) {
  const lugar = sala.ciudad || sala.casaNombre || sala.circuloNombre || "";
  return (
    <li className="flex flex-col justify-between rounded-[26px] border border-dk-linea bg-white/70 p-5">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
          {SALA_KIND_LABEL[sala.kind]}
          {sala.isPrivate ? " · Privada" : ""}
        </p>
        <h3 className="mt-1 font-serif text-xl text-dk-cafe">
          <Link href={`/mi-cuenta/comunidad/salas/${sala.slug}`} className="underline-offset-4 hover:underline">
            {sala.name}
          </Link>
        </h3>
        {lugar ? <p className="mt-1 text-[12px] text-dk-humo">{lugar}</p> : null}
        <p className="mt-2 text-[12px] leading-relaxed text-dk-humo">
          {sala.ultimoMensajeAt
            ? `Último mensaje: ${horaLocal(sala.ultimoMensajeAt, sala.zona)}${sala.zona ? " (hora local)" : ""}.`
            : "Sala vacía por ahora: sé la primera en saludar."}
        </p>
      </div>
      <Link
        href={`/mi-cuenta/comunidad/salas/${sala.slug}`}
        className="mt-4 inline-flex min-h-[38px] items-center self-start rounded-full bg-dk-oro px-4 text-[12px] font-semibold text-dk-cafe transition hover:bg-dk-oro-tinta hover:text-white"
      >
        Entrar a la sala
      </Link>
    </li>
  );
}

export default async function SalasPage() {
  const guard = await guardCommunityPage("/mi-cuenta/comunidad/salas");

  if (guard.kind === "no-membership") {
    return (
      <DkToastProvider>
        <AutoSiteHeader />
        <main className="bg-dk-crema text-dk-cafe">
          <CommunityShell title={<>Las <em className="italic text-dk-oro-tinta">salas.</em></>}>
            <CommunityDenied />
          </CommunityShell>
        </main>
        <SiteFooter />
      </DkToastProvider>
    );
  }

  const [info, notifications] = await Promise.all([
    cargarSalasComunidad(guard.customerId),
    loadNotifications(guard.customerId),
  ]);
  const grupos = agruparSalasPorKind(info.salas);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <CommunityShell
          active="/mi-cuenta/comunidad/salas"
          unread={notifications.data.unread}
          title={<>Las <em className="italic text-dk-oro-tinta">salas.</em></>}
          subtitle="Conversaciones por ciudad, casa, círculo y tema. Todo queda entre nosotras: cuida tus datos, el filtro previo oculta correos, teléfonos y amenazas."
        >
          {!info.disponible ? (
            <CommunityNotice
              title="Las salas aún no están disponibles"
              body="Estamos aplicando la base de las salas. Mientras tanto, los círculos y el feed siguen como siempre."
              action={
                <Link href="/mi-cuenta/comunidad/circulos" className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4">
                  Ver círculos →
                </Link>
              }
            />
          ) : info.salas.length === 0 ? (
            <CommunityNotice
              title="Todavía no hay salas para ti"
              body="Cuando se creen salas de tu ciudad, de tus círculos o de las casas que sigues, aparecerán aquí. Sin mensajes inventados: la primera palabra la pones tú."
              action={
                <Link href="/mi-cuenta/comunidad/circulos" className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4">
                  Explorar círculos →
                </Link>
              }
            />
          ) : (
            <div className="space-y-10">
              {ORDEN.map(({ kind, titulo, vacio }) => (
                <section key={kind} aria-label={titulo}>
                  <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">
                    {titulo}
                  </h2>
                  {grupos[kind].length === 0 ? (
                    <p className="rounded-[20px] border border-dk-linea/70 bg-white/50 px-5 py-4 text-[13px] leading-relaxed text-dk-humo" role="status">
                      {vacio}
                    </p>
                  ) : (
                    <ul className="grid gap-4 sm:grid-cols-2">
                      {grupos[kind].map((sala) => (
                        <TarjetaSala key={sala.id} sala={sala} />
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
        </CommunityShell>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}
