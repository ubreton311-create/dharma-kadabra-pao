/**
 * /herramientas · índice de herramientas gratuitas (PR 7B).
 *
 * Pública, sin registro y renderizada en servidor (SEO). Cada tarjeta enlaza a
 * su herramienta; ninguna muestra cifras ni testimonios.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { HERRAMIENTAS } from "@/lib/herramientas/catalogo";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Herramientas gratuitas · Dharma Kadabra",
  description:
    "Rueda de las emociones, quiz de intención holística, ideas para tu bitácora y test de prácticas. Gratis, sin registro y en privado.",
  path: "/herramientas",
  image: "inicio",
});

export default function HerramientasPage() {
  return (
    <>
      <AutoSiteHeader />
      <main className="bg-dk-crema pt-[92px] text-dk-cafe md:pt-[86px]">
        <section className="mx-auto max-w-[1080px] px-5 pb-10 pt-12 sm:px-8 md:pt-16">
          <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">Herramientas gratuitas</p>
          <h1 className="mt-3 font-serif text-[34px] leading-tight sm:text-[44px]">Pequeños espacios para mirarte con calma</h1>
          <p className="mt-4 max-w-[640px] text-[15px] leading-relaxed text-dk-humo">
            Cuatro herramientas para nombrar lo que sientes, escribir y descubrir por dónde empezar en la red. No necesitas
            cuenta, no diagnosticamos y no guardamos tus respuestas sin que lo decidas.
          </p>

          <ul className="mt-10 grid gap-5 md:grid-cols-2">
            {HERRAMIENTAS.map((h) => (
              <li key={h.slug}>
                <Link
                  href={`/herramientas/${h.slug}`}
                  className="group block h-full rounded-[24px] border border-dk-linea bg-white/60 px-6 py-6 transition-colors motion-reduce:transition-none hover:border-dk-oro focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dk-oro"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">{h.ceja}</p>
                  <h2 className="mt-2 font-serif text-[24px] leading-tight text-dk-cafe group-hover:text-dk-oro-tinta">{h.titulo}</h2>
                  <p className="mt-3 text-[14px] leading-relaxed text-dk-humo">{h.descripcion}</p>
                  <p className="mt-4 text-[12px] text-dk-humo">
                    {h.duracion} · {h.promesa}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-10 text-[12.5px] leading-relaxed text-dk-humo">
            Las herramientas orientan, no diagnostican. Si algo te pesa mucho o hay riesgo, habla con una persona
            profesional o llama al 911 o a la Línea de la Vida 800-911-2000.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
