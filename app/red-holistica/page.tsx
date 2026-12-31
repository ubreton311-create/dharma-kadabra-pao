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
 * PR 2: la página lee el hub completo desde Postgres (`leerDatosHub`):
 * casas ACTIVE, experiencias PUBLICadas con cupo real, CityHub combinados y
 * conteos de `CommunityWaitlist`. Sin `DATABASE_URL` o antes de `db push` no se
 * publica ninguna cifra ni evento falso: las tarjetas quedan «En formación» y
 * las secciones muestran semillas «Ejemplo / Semilla».
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RedHolistica from "@/components/red-holistica/red-holistica";
import { ciudadesBase } from "@/components/red-holistica/landing-data";
import { featureEnabled } from "@/lib/features";
import { leerDatosHub } from "@/lib/holistica/servidor";
import { leerMazoMatch } from "@/lib/holistica/match-servidor";
import { cargarProfesionalesAprobados } from "@/lib/holistica/directorio";
import { getCustomerPrincipal } from "@/lib/rbac";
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

  const sesion = await getCustomerPrincipal().catch(() => null);
  const [datos, mazo, profesionales] = await Promise.all([
    leerDatosHub(),
    leerMazoMatch({ intencion: "amor", customerId: sesion?.kind === "customer" ? sesion.id : null }),
    cargarProfesionalesAprobados(),
  ]);

  return (
    <RedHolistica
      ciudades={datos.ciudades}
      conteos={datos.conteos}
      casas={datos.casas}
      experiencias={datos.experiencias}
      datosReales={datos.disponible}
      mazoInicial={mazo}
      profesionales={profesionales}
    />
  );

}
