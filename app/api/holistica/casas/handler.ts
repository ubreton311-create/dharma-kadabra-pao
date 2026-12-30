/**
 * GET /api/holistica/casas · catálogo público de casas ACTIVE.
 * Sin base (o antes de `db push`) responde `disponible: false` y `[]`: la UI
 * muestra las semillas etiquetadas «Ejemplo / Semilla», nunca datos fingidos.
 */
import { NextResponse } from "next/server";
import { leerCatalogoPublico } from "../../../../lib/holistica/ecosistema";
import { SIN_CACHE, gateHolistica } from "../../../../lib/holistica/http";
import { cargarDbEcosistema } from "../../../../lib/holistica/servidor";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const lectura = await leerCatalogoPublico(await cargarDbEcosistema());
  return NextResponse.json(
    { disponible: lectura.disponible, casas: lectura.casas, ...(lectura.motivo ? { motivo: lectura.motivo } : {}) },
    { headers: SIN_CACHE },
  );
}
