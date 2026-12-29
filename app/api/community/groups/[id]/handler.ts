/**
 * GET /api/community/groups/[id] · Fase 2 Comunidad 2027.
 *
 * Acepta el `id` o el `slug` del grupo. Un grupo `PRIVATE` sin membresía
 * responde 404, igual que uno inexistente.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../../lib/community/access";
import { failure, gateFailure } from "../../../../../lib/community/http";
import { getGroupByKey } from "../../../../../lib/community/groups";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const result = await getGroupByKey(id, gate.customerId);
    if (!result.ok) return failure(result);
    return NextResponse.json({ group: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/groups/:id] No se pudo leer el grupo:", error);
    return failure({ status: 500, error: "No pudimos abrir el grupo.", code: "GROUP_UNAVAILABLE" });
  }
}
