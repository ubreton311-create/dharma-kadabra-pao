/**
 * GET /api/holistica/experiencias · solo experiencias PUBLISHED con cupo real.
 * `cupoRestante` se calcula con reservas PENDING/CONFIRMED; sin base, degradación
 * honesta (`disponible: false`, `[]`).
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
    {
      disponible: lectura.disponible,
      experiencias: lectura.experiencias,
      ...(lectura.motivo ? { motivo: lectura.motivo } : {}),
    },
    { headers: SIN_CACHE },
  );
}
