/**
 * «Herramientas gratuitas» dentro de Red Holística · PR 7B.
 *
 * Enlace discreto a las cuatro herramientas públicas. Sin cifras ni promesas:
 * solo describe qué hace cada una y enlaza a su página.
 */
import Link from "next/link";
import { HERRAMIENTAS } from "@/lib/herramientas/catalogo";

export function HerramientasRed() {
  return (
    <section id="herramientas" className="rh-sec rh-crema" aria-labelledby="rh-h-herramientas">
      <div className="rh-cont">
        <p className="rh-ceja">
          <i aria-hidden="true" />
          Herramientas gratuitas
        </p>
        <h2 id="rh-h-herramientas" className="rh-serif rh-h2">
          Empieza por dentro, sin registro
        </h2>
        <p className="rh-parrafo-c">
          Cuatro herramientas para nombrar lo que sientes, escribir y ver por dónde empezar. Son orientación, no
          diagnóstico.
        </p>
        <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {HERRAMIENTAS.map((h) => (
            <li key={h.slug}>
              <Link
                href={`/herramientas/${h.slug}`}
                className="block h-full rounded-[20px] border border-dk-linea bg-white/60 px-5 py-5 text-dk-cafe hover:border-dk-oro focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dk-oro"
              >
                <span className="font-serif text-[19px] leading-snug">{h.titulo}</span>
                <span className="mt-2 block text-[13px] leading-relaxed text-dk-humo">{h.promesa}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6">
          <Link href="/herramientas" className="rh-enlace">
            Ver todas las herramientas
          </Link>
        </p>
      </div>
    </section>
  );
}
