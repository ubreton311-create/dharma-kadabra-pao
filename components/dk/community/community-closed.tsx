/**
 * Aviso de «comunidad aún cerrada» · espacio de miembro.
 *
 * Se pinta en `/mi-cuenta/comunidad` cuando `FEATURE_DK_COMMUNITY` está
 * apagado. Antes esa ruta redirigía al hub, y desde el menú parecía un enlace
 * roto; ahora se explica qué falta sin prometer fechas ni datos que no existen.
 *
 * No muestra publicaciones, cifras ni contenido de ejemplo: solo el estado y
 * dos salidas (ver la membresía o volver al inicio del espacio).
 */
import Link from "next/link";

export function CommunityClosed() {
  return (
    <div className="rounded-[26px] border border-dk-linea bg-white/70 px-6 py-12 text-center">
      <p className="font-serif text-[clamp(1.6rem,3vw,2.2rem)] leading-tight text-dk-cafe">
        La comunidad se abre con tu <em className="italic text-dk-oro-tinta">membresía.</em>
      </p>
      <p className="mx-auto mt-4 max-w-[52ch] text-[14px] leading-[1.75] text-dk-humo">
        El círculo privado se está afinando por dentro: publicaciones, grupos y conversaciones entre
        clientas. Mientras tanto puedes usar tu espacio, los Círculos y la Academia. Si ya tienes
        membresía, entra con tu misma cuenta en cuanto abramos.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/planes/membresia"
          className="inline-flex min-h-[44px] items-center rounded-full border border-dk-oro bg-dk-oro px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dk-oro-tinta"
        >
          Ver la membresía
        </Link>
        <Link
          href="/mi-cuenta"
          className="inline-flex min-h-[44px] items-center rounded-full border border-dk-linea bg-white/60 px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dk-oro-tinta"
        >
          Volver a Mi Cuenta
        </Link>
      </div>
    </div>
  );
}
