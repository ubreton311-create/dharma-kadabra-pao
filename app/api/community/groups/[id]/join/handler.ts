/**
 * POST/DELETE /api/community/groups/[id]/join · Fase 2 Comunidad 2027.
 *
 * Unirse es idempotente y queda registrado como aviso para quien creó el
 * grupo. Los grupos `PRIVATE` se rechazan con 403 `GROUP_PRIVATE`; quien creó
 * el grupo no puede salir (409) porque alguien tiene que moderarlo.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../../../lib/community/access";
import { failure, gateFailure } from "../../../../../../lib/community/http";
import { getGroupByKey, joinGroup, leaveGroup } from "../../../../../../lib/community/groups";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const group = await getGroupByKey(id, gate.customerId);
    if (!group.ok) return failure(group);

    const result = await joinGroup({ groupId: group.data.id, customerId: gate.customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[community/groups/:id/join] No se pudo unir:", error);
    return failure({ status: 500, error: "No pudimos unirte al grupo.", code: "JOIN_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const group = await getGroupByKey(id, gate.customerId);
    if (!group.ok) return failure(group);

    const result = await leaveGroup({ groupId: group.data.id, customerId: gate.customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[community/groups/:id/join] No se pudo salir:", error);
    return failure({ status: 500, error: "No pudimos sacarte del grupo.", code: "LEAVE_FAILED" });
  }
}
