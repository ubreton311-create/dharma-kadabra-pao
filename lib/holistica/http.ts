/**
 * Utilidades HTTP compartidas de `/api/holistica/*` (PR 2).
 *
 * Errores uniformes `{ ok: false, error, code? }`, cabecera `no-store` y un
 * gate único para `FEATURE_DK_HOLISTIC_LANDING`. No lee la base de datos.
 */
import { NextResponse } from "next/server";
import { featureEnabled } from "../features";

export const SIN_CACHE = { "Cache-Control": "no-store" };

export type ErrorApi = { ok: false; error: string; code?: string };

export function errorApi(status: number, error: string, code?: string): NextResponse {
  const cuerpo: ErrorApi = code ? { ok: false, error, code } : { ok: false, error };
  return NextResponse.json(cuerpo, { status, headers: SIN_CACHE });
}

export function okApi(cuerpo: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(cuerpo, { status, headers: SIN_CACHE });
}

/** `null` = sigue; una respuesta = el flag está apagado. */
export function gateHolistica(): NextResponse | null {
  return featureEnabled("FEATURE_DK_HOLISTIC_LANDING")
    ? null
    : errorApi(404, "La red holística todavía no está disponible.", "FEATURE_DISABLED");
}

/** Lee JSON sin lanzar: `null` cuando el cuerpo no es válido. */
export async function leerCuerpo(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
