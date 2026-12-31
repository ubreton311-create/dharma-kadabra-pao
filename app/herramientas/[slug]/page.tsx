/**
 * /herramientas/[slug] · una herramienta gratuita (PR 7B).
 *
 * Los cuatro slugs se generan en build (SSG). Cualquier otro slug responde 404.
 * El contenido interactivo vive en componentes cliente; el texto, los títulos
 * y los enlaces salen en el HTML del servidor.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { RuedaEmociones } from "@/components/herramientas/rueda-emociones";
import { QuizIntencion } from "@/components/herramientas/quiz-intencion";
import { IdeasBitacora } from "@/components/herramientas/ideas-bitacora";
import { TestPracticas } from "@/components/herramientas/test-practicas";
import { HERRAMIENTAS, HERRAMIENTA_SLUGS, herramientaPorSlug } from "@/lib/herramientas/catalogo";
import { pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

type Params = { slug: string };

export function generateStaticParams() {
  return HERRAMIENTA_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const herramienta = herramientaPorSlug(slug);
  if (!herramienta) return {};
  return pageMetadata({
    title: `${herramienta.titulo} · Dharma Kadabra`,
    description: herramienta.descripcion,
    path: `/herramientas/${herramienta.slug}`,
    image: "inicio",
  });
}

function Contenido({ slug }: { slug: string }) {
  switch (slug) {
    case "rueda-emociones":
      return <RuedaEmociones />;
    case "quiz-intencion":
      return <QuizIntencion />;
    case "ideas-bitacora":
      return <IdeasBitacora />;
    case "test-practicas":
      return <TestPracticas />;
    default:
      return null;
  }
}

export default async function HerramientaPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const herramienta = herramientaPorSlug(slug);
  if (!herramienta) notFound();
  const otras = HERRAMIENTAS.filter((h) => h.slug !== herramienta.slug);

  return (
    <>
      <AutoSiteHeader />
      <main className="bg-dk-crema pt-[92px] text-dk-cafe md:pt-[86px]">
        <article className="mx-auto max-w-[1080px] px-5 pb-12 pt-10 sm:px-8 md:pt-14">
          <nav aria-label="Migas de pan" className="text-[12px] text-dk-humo">
            <Link href="/herramientas" className="underline underline-offset-4 hover:text-dk-oro-tinta">
              Herramientas
            </Link>{" "}
            / <span aria-current="page">{herramienta.titulo}</span>
          </nav>
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">{herramienta.ceja}</p>
          <h1 className="mt-2 font-serif text-[32px] leading-tight sm:text-[42px]">{herramienta.titulo}</h1>
          <p className="mt-4 max-w-[680px] text-[15px] leading-relaxed text-dk-humo">{herramienta.descripcion}</p>
          <p className="mt-2 text-[12px] text-dk-humo">
            {herramienta.duracion} · Gratis y sin registro. Las herramientas orientan; no diagnostican.
          </p>

          <div className="mt-10">
            <Contenido slug={herramienta.slug} />
          </div>

          <section aria-labelledby="otras-herramientas" className="mt-14 border-t border-dk-linea pt-8">
            <h2 id="otras-herramientas" className="font-serif text-[20px]">
              Otras herramientas
            </h2>
            <ul className="mt-4 flex flex-wrap gap-3">
              {otras.map((h) => (
                <li key={h.slug}>
                  <Link
                    href={`/herramientas/${h.slug}`}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-dk-linea px-4 text-[13px] text-dk-cafe hover:border-dk-oro"
                  >
                    {h.titulo}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
