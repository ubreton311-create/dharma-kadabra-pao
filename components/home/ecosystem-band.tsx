/**
 * Banda editorial de ecosistema en Home Génesis (spec 2027 §3).
 *
 * Una sola banda, insertada en la pausa visual después de la franja lunar y
 * antes de los módulos de servicios. No sustituye el hero ni reordena secciones
 * Génesis: `app/page.tsx` solo la pinta con `FEATURE_DK_HOLISTIC_LANDING`
 * encendido; con el flag apagado, Home queda exactamente como estaba.
 *
 * Contenida frente al hero: fondo crema, filetes de oro a baja opacidad,
 * tarjetas sin sombra pesada, hover con elevación de 2–4 px y línea oro
 * (respetando `prefers-reduced-motion`). Destinos reales:
 *  - Red Holística → `/red-holistica`
 *  - Encuentros y Casas → `/red-holistica#casas` (la query `?tab=` del panel
 *    no aplica a la ruta pública, así que se usa el ancla real).
 *  - Mi espacio → `/mi-cuenta`
 */
import Link from "next/link";

const TARJETAS = [
  {
    eyebrow: "01 · Conexión",
    title: "Red Holística",
    descripcion: "Conecta con personas, prácticas y comunidades afines.",
    href: "/red-holistica",
    cta: "Explorar la red",
    icono: (
      <>
        <circle cx="9" cy="12" r="4.6" />
        <circle cx="15" cy="12" r="4.6" />
      </>
    ),
  },
  {
    eyebrow: "02 · Encuentros",
    title: "Encuentros y Casas",
    descripcion: "Descubre espacios, encuentros y experiencias conscientes.",
    href: "/red-holistica#casas",
    cta: "Descubrir experiencias",
    icono: (
      <>
        <path d="M4 11.5 12 4l8 7.5M6.5 10v9h4v-5h3v5h4v-9" />
      </>
    ),
  },
  {
    eyebrow: "03 · Tu espacio",
    title: "Mi espacio",
    descripcion: "Accede a tus conversaciones, círculos, bitácora y aprendizaje.",
    href: "/mi-cuenta",
    cta: "Entrar a mi espacio",
    icono: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
      </>
    ),
  },
] as const;

export function EcosystemBand() {
  return (
    <section
      aria-labelledby="dk-ecosistema-titulo"
      className="border-y border-dk-linea bg-dk-crema"
    >
      <div className="mx-auto w-full max-w-[1240px] px-[clamp(20px,6vw,104px)] py-[clamp(44px,6vw,72px)]">
        <div className="mx-auto max-w-[720px] text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
            Un universo para conectar
          </p>
          <h2
            id="dk-ecosistema-titulo"
            className="mt-3 font-serif text-[clamp(1.9rem,4vw,3rem)] font-normal leading-[1.1] text-dk-cafe"
          >
            Más formas de encontrarnos
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-dk-cafe/80">
            Prácticas, personas y espacios que se encuentran desde una intención compartida.
          </p>
        </div>

        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {TARJETAS.map((tarjeta) => (
            <article
              key={tarjeta.title}
              className="group flex min-h-[220px] flex-col rounded-[22px] border border-dk-oro/30 bg-white/40 p-[clamp(22px,3vw,34px)] transition motion-reduce:transition-none hover:-translate-y-[3px] hover:border-dk-oro motion-reduce:hover:translate-y-0"
            >
              <span
                aria-hidden="true"
                className="grid h-10 w-10 place-items-center rounded-full border border-dk-oro/60 text-dk-oro-tinta"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="19"
                  height="19"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {tarjeta.icono}
                </svg>
              </span>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">
                {tarjeta.eyebrow}
              </p>
              <h3 className="mt-1.5 font-serif text-[clamp(1.35rem,2vw,1.7rem)] font-normal leading-snug text-dk-cafe">
                {tarjeta.title}
              </h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-dk-cafe/80">
                {tarjeta.descripcion}
              </p>
              <Link
                href={tarjeta.href}
                className="mt-auto inline-flex items-center gap-2 pt-5 text-[12px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta underline decoration-dk-oro/60 decoration-1 underline-offset-4 transition-colors hover:text-dk-cafe hover:decoration-dk-oro-tinta"
              >
                {tarjeta.cta}
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                >
                  <path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5" />
                </svg>
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
