/**
 * Banda de Home que invita a la red holística.
 *
 * Home Génesis no se reescribe: la banda se inserta entre el hero y la franja
 * lunar, y `app/page.tsx` solo la pinta con `FEATURE_DK_HOLISTIC_LANDING`
 * encendido. Si el flag está apagado, Home queda exactamente como estaba.
 *
 * Estética tomada de los tokens dk-* (crema, oro, café), sin imágenes nuevas.
 */
import Link from "next/link";

export function HolisticInvite() {
  return (
    <section
      aria-labelledby="dk-invita-red"
      className="border-y border-dk-linea bg-dk-arena/60"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-[clamp(20px,6vw,104px)] py-7 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-dk-oro/70 text-dk-oro-tinta"
          >
            <svg
              viewBox="0 0 24 24"
              width="19"
              height="19"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            >
              <circle cx="9" cy="12" r="4.6" />
              <circle cx="15" cy="12" r="4.6" />
            </svg>
          </span>
          <div>
            <p className="text-[10px] uppercase tracking-[.24em] text-dk-oro-tinta">
              Nuevo · Red social holística
            </p>
            <p
              id="dk-invita-red"
              className="mt-1 max-w-[46ch] font-serif text-lg leading-snug text-dk-cafe"
            >
              Conexiones conscientes por intención y compatibilidad real, no por una foto.
            </p>
          </div>
        </div>

        <Link
          href="/red-holistica"
          className="group inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-dk-oro-tinta/40 px-5 py-3 text-[11px] font-semibold uppercase tracking-[.16em] text-dk-oro-tinta transition-colors hover:border-dk-oro-tinta hover:bg-dk-oro-tinta hover:text-dk-crema sm:self-auto"
        >
          Red Holística · Descubrir
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="transition-transform group-hover:translate-x-0.5"
          >
            <path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5" />
          </svg>
        </Link>
      </div>
    </section>
  );
}
