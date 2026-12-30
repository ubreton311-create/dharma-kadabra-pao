/**
 * GET|PATCH /api/holistica/match/admin · panel «Match / Perfiles» (PR 3).
 * Guardia ADMIN/ENGINEER por `holisticaAdmin`; sin DELETE. Devuelve perfiles
 * sin datos de contacto y métricas agregadas de MUTUAL por intención/ciudad.
 */
import { errorApi, gateHolistica, leerCuerpo, okApi } from "../../../../../lib/holistica/http";
import { authorize } from "../../../../../lib/rbac";
import { ejecutarAccionMatch, leerPanelMatch } from "../../../../../lib/holistica/match-servidor";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const auth = await authorize("holisticaAdmin", "GET");
  if (!auth.ok) return auth.response;
  return okApi({ ok: true, ...(await leerPanelMatch()) });
}

export async function PATCH(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const auth = await authorize("holisticaAdmin", "PATCH");
  if (!auth.ok) return auth.response;
  const cuerpo = (await leerCuerpo(request)) as Record<string, unknown> | null;
  const accion = typeof cuerpo?.accion === "string" ? cuerpo.accion : "";
  const perfilId = typeof cuerpo?.perfilId === "string" ? cuerpo.perfilId : "";
  if (!perfilId) return errorApi(400, "Falta el perfil.", "VALIDACION");
  const resultado = await ejecutarAccionMatch(accion, perfilId);
  if (!resultado.ok) return errorApi(resultado.code === "NO_ENCONTRADA" ? 404 : resultado.code === "SIN_BASE" ? 503 : resultado.code === "VALIDACION" ? 400 : 500, resultado.error, resultado.code);
  return okApi({ ok: true, mensaje: resultado.mensaje });
}
