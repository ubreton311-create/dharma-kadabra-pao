/**
 * GET|PUT /api/holistica/match/perfil · perfil propio (PR 3).
 *
 * Opt-in: `isDiscoverable` nace en false. Solo la clienta autenticada puede
 * leer y editar SU perfil; `isDemo` jamás se acepta desde el cliente.
 */
import { errorApi, gateHolistica, leerCuerpo, okApi } from "../../../../../lib/holistica/http";
import { SIN_SESION, sesionMatch } from "../../../../../lib/holistica/match-http";
import { guardarMiPerfil, perfilPropio, cargarDbMatch } from "../../../../../lib/holistica/match-servidor";
import { primeraIncidenciaMatch, perfilHolisticoSchema } from "../../../../../lib/holistica/match";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const perfil = await perfilPropio(await cargarDbMatch(), customerId);
  return okApi({ ok: true, perfil });
}

export async function PUT(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const datos = perfilHolisticoSchema.safeParse(await leerCuerpo(request));
  if (!datos.success) return errorApi(400, primeraIncidenciaMatch(datos.error), "VALIDACION");
  const resultado = await guardarMiPerfil(customerId, datos.data);
  if (!resultado.ok) return errorApi(503, resultado.error, resultado.code);
  return okApi({
    ok: true,
    perfil: resultado.perfil,
    creado: resultado.creado,
    mensaje: datos.data.isDiscoverable
      ? "Perfil guardado y visible en el mazo. Puedes apagar la visibilidad cuando quieras."
      : "Perfil guardado en privado. No apareces en el mazo hasta que actives la visibilidad.",
  }, resultado.creado ? 201 : 200);
}
