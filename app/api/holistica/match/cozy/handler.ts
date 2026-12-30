/**
 * GET /api/holistica/match/cozy · contexto real para Cozy (PR 3).
 *
 * Consulta experiencias PUBLICADAS, casas ACTIVAS, círculos públicos y
 * CityHub de la ciudad. Si no hay coincidencia real responde la opción
 * honesta de lista de espera, sin inventar nombres, precios ni fechas.
 * No toca `/api/cozy` legacy ni cambia el proveedor (DeepSeek).
 */
import { gateHolistica, okApi } from "../../../../../lib/holistica/http";
import { cargarDbSugerencias } from "../../../../../lib/holistica/match-servidor";
import { bloqueContextoCozy, buscarSugerenciasReales } from "../../../../../lib/holistica/sugerencias";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const url = new URL(request.url);
  const carga = (url.searchParams.get("carga") ?? "").slice(0, 40);
  const ciudad = (url.searchParams.get("ciudad") ?? "").slice(0, 80);
  const resultado = await buscarSugerenciasReales(await cargarDbSugerencias(), { carga, ciudad });
  return okApi({
    ok: true,
    ...resultado,
    contexto: bloqueContextoCozy(resultado.sugerencias, resultado.ciudad),
    aviso: resultado.sinDatos
      ? "No hay una propuesta real para esta carga todavía: se ofrece la lista de espera."
      : "Sugerencias leídas de la base; los ejemplos se declaran como semilla.",
  });
}
