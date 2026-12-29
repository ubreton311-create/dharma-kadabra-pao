/**
 * `/conexiones` · alias corto de la landing de la red holística.
 *
 * El brief pedía «`/red-holistica` o `/conexiones`». Se publica la primera
 * (legible y con el nombre del producto) y esta segunda redirige ahí para que
 * un enlace corto no se rompa. Mismo flag: apagado, 404.
 */
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { featureEnabled } from "@/lib/features";
import { config } from "@/components/red-holistica/landing-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Conexiones conscientes · Dharma Kadabra",
  description: "La red social holística de Dharma Kadabra.",
  // El alias no compite en buscadores: la canónica es /red-holistica.
  alternates: { canonical: config.ruta },
  robots: { index: false, follow: true },
};

export default function ConexionesPage() {
  if (!featureEnabled("FEATURE_DK_HOLISTIC_LANDING")) notFound();
  redirect(config.ruta);
}
