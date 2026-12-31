/**
 * GET /api/cozy/recomendaciones · «Sugerencias para ti» de Cozy (PR 7C).
 *
 * Requiere sesión de Cozy. Devuelve como máximo tres tarjetas REALES de la red
 * con su «Por qué te lo sugiero», o la respuesta honesta de «sin coincidencia».
 * Sin memoria consentida ni perfil visible no se personaliza nada.
 */
import { NextResponse } from "next/server";
import { cozySessionGate } from "../../../../lib/cozy/access";
import { emparejar } from "../../../../lib/cozy/emparejamiento";
import { cargarPerfilPropio, cargarRedEmparejable } from "../../../../lib/cozy/emparejamiento-servidor";
import { failure, gateFailure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  try {
    const { perfil, visibleEnRed } = await cargarPerfilPropio(gate.customerId);
    const red = await cargarRedEmparejable();
    const resultado = emparejar(perfil, red, { limite: 3 });
    const personalizado = perfil.memoriaUsada || perfil.perfilUsado;
    return NextResponse.json({
      tarjetas: resultado.tarjetas,
      sinCoincidencia: resultado.sinCoincidencia,
      // Sin memoria ni perfil visible el mensaje explica cómo personalizar, sin acusar falta de actividades.
      mensaje: personalizado
        ? resultado.mensaje
        : "Para sugerirte algo a tu medida, activa la memoria consentida o haz visible tu perfil holístico.",
      personalizado,
      ciudad: perfil.ciudad,
      perfilVisible: visibleEnRed,
      memoriaUsada: perfil.memoriaUsada,
    });
  } catch (error) {
    console.error("[cozy/recomendaciones] Error al emparejar:", error);
    return failure({ status: 500, error: "No pudimos leer las sugerencias.", code: "MATCH_FAILED" });
  }
}

