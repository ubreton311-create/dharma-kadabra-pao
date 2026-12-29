/**
 * Red holística · landing pública (feature flag).
 *
 * `/red-holistica` es una pieza nueva e independiente de Home Génesis: no toca
 * el layout global, no reutiliza el header del sitio (la landing trae el suyo)
 * y no pide sesión. Con el flag apagado responde 404 y Home no muestra la banda
 * que enlaza aquí (`app/page.tsx`).
 *
 * `force-dynamic` es deliberado: el flag se evalúa en cada petición (y no queda
 * congelado en el HTML de un build anterior). La pieza es estática por dentro,
 * así que el costo es una resolución de ruta, no una consulta a la base.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RedHolistica from "@/components/red-holistica/red-holistica";
import { featureEnabled } from "@/lib/features";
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

export default function RedHolisticaPage() {
  if (!featureEnabled("FEATURE_DK_HOLISTIC_LANDING")) notFound();
  return <RedHolistica />;
}
