/**
 * Red holística · landing pública (feature flag).
 *
 * `/red-holistica` es una pieza nueva e independiente de Home Génesis: no toca
 * el layout global, no reutiliza el header del sitio (la landing trae el suyo)
 * y no pide sesión. Con el flag apagado responde 404 y Home no muestra la banda
 * que enlaza aquí (`app/page.tsx`).
 *
 * `force-dynamic` es deliberado: el flag se evalúa en cada petición (y no queda
 * congelado en el HTML de un build anterior).
 *
 * Fase lógica PR A: la página lee el conteo real de interesadas por ciudad
 * (`contarInteresadasPorCiudad`) y lo pasa a las tarjetas. Sin `DATABASE_URL`
 * o sin lectura posible (p. ej. antes de `prisma db push`) no se publica
 * ninguna cifra: las tarjetas quedan «En formación» como en la fase visual.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RedHolistica from "@/components/red-holistica/red-holistica";
import { ciudadesBase } from "@/components/red-holistica/landing-data";
import { featureEnabled } from "@/lib/features";
import {
  contarInteresadasPorCiudad,
  conteoParaCiudad,
  type ListaEsperaDb,
} from "@/lib/holistica/waitlist";
import { pageMetadata } from "@/lib/seo";
import "@/components/red-holistica/red-holistica.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Red holística · Dharma Kadabra",
  description:
    "Una red social holística para el amor, la amistad, el propósito y la práctica. Conexiones por intención y compatibilidad real. De América al mundo.",
  path: "/red-holistica",
  // Se reutiliza la imagen institucional hasta tener una propia de la red.
  image: "inicio",
});

export default async function RedHolisticaPage() {
  if (!featureEnabled("FEATURE_DK_HOLISTIC_LANDING")) notFound();

  let conteos: Awaited<ReturnType<typeof contarInteresadasPorCiudad>> = null;
  if (process.env.DATABASE_URL) {
    try {
      const { prisma } = await import("@/lib/prisma");
      conteos = await contarInteresadasPorCiudad(prisma as unknown as ListaEsperaDb);
    } catch {
      conteos = null;
    }
  }

  const ciudades = ciudadesBase.map((ciudad) => {
    const total = conteoParaCiudad(conteos, ciudad.nombre, ciudad.pais);
    return total && total > 0 ? { ...ciudad, espera: total } : ciudad;
  });

  return (
    <RedHolistica
      ciudades={ciudades}
      conteos={conteos ? Object.fromEntries(conteos.map((c) => [c.ciudadNorm, c.total])) : undefined}
    />
  );
}
