/**
 * Vista de «falta membresía» · Fase 2 Comunidad 2027.
 *
 * No redirige: explica qué es la comunidad y lleva a la membresía. Se usa en
 * las cuatro rutas cuando la clienta tiene sesión pero su plan no incluye
 * `COMMUNITY_ACCESS` (o su membresía venció).
 */
import Link from "next/link";

export function CommunityDenied({ displayName }: { displayName?: string }) {
  return (
    <div className="rounded-[26px] border border-dk-linea bg-white/70 px-6 py-12 text-center">
      <p className="font-serif text-[clamp(1.6rem,3vw,2.2rem)] leading-tight text-dk-cafe">
        {displayName ? `${displayName.split(" ")[0]}, este` : "Este"} círculo abre con la membresía.
      </p>
      <p className="mx-auto mt-4 max-w-[48ch] text-[14px] leading-[1.75] text-dk-humo">
        La comunidad forma parte del plan Camino completo: publicaciones, grupos y conversaciones
        entre clientas. Si tu membresía venció, puedes renovarla y vuelves a entrar con tu misma cuenta.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/planes/membresia"
          className="inline-flex min-h-[44px] items-center rounded-full border border-dk-oro bg-dk-oro px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105"
        >
          Ver la membresía
        </Link>
        <Link
          href="/mi-cuenta"
          className="inline-flex min-h-[44px] items-center rounded-full border border-dk-linea bg-white/60 px-6 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
        >
          Volver a Mi Cuenta
        </Link>
      </div>
    </div>
  );
}
