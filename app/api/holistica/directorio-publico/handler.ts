/**
 * GET /api/holistica/directorio-publico · directorio público de solo lectura · PR 6.
 *
 * Pensado para futuras integraciones con asistentes de IA: publica casas
 * ACTIVE, experiencias PUBLISHED, círculos públicos y el catálogo de
 * prácticas/necesidades. Filtros opcionales `?ciudad=` y `?q=` sin acentos.
 * Nunca expone contactos, correos, teléfonos ni datos de clientas.
 */
import { gateHolistica, okApi } from "../../../../lib/holistica/http";
import { construirDirectorioPublico, type DirectorioDb } from "../../../../lib/holistica/directorio-publico";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function cargarDbDirectorio(): Promise<DirectorioDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../../../../lib/prisma");
    return prisma as unknown as DirectorioDb;
  } catch (error) {
    console.warn("[holistica/directorio-publico] Prisma no disponible:", error);
    return null;
  }
}

export async function GET(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const url = new URL(request.url);
  const ciudad = (url.searchParams.get("ciudad") ?? "").slice(0, 80);
  const q = (url.searchParams.get("q") ?? "").slice(0, 80);
  const directorio = await construirDirectorioPublico(await cargarDbDirectorio(), { ciudad, q });
  return okApi({
    ok: true,
    generadoEn: new Date().toISOString(),
    fuente: "dharma-kadabra/red-holistica",
    aviso: "Directorio público de solo lectura: sin datos de contacto ni de clientas.",
    ...directorio,
  });
}
