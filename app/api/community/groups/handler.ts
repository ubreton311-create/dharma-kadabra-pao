/**
 * GET/POST /api/community/groups · Fase 2 Comunidad 2027.
 *
 * Lista los grupos visibles para la clienta y permite crear uno nuevo (quien
 * lo crea queda como moderadora). Los grupos `PRIVATE` de los que no es
 * miembro no aparecen: la lista no revela su existencia.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../lib/community/access";
import { failure, firstIssue, gateFailure, readJson } from "../../../../lib/community/http";
import { groupSchema } from "../../../../lib/community/schemas";
import { createGroup, listGroups } from "../../../../lib/community/groups";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  try {
    const groups = await listGroups(gate.customerId);
    return NextResponse.json({ groups }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/groups] No se pudieron listar:", error);
    return failure({ status: 500, error: "No pudimos cargar los grupos.", code: "GROUPS_UNAVAILABLE" });
  }
}

export async function POST(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const parsed = groupSchema.safeParse(await readJson(request));
  if (!parsed.success) return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });

  try {
    const result = await createGroup({
      creatorId: gate.customerId,
      name: parsed.data.name,
      description: parsed.data.description,
      visibility: parsed.data.visibility,
      slug: parsed.data.slug,
      coverUrl: parsed.data.coverUrl ?? null,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json({ group: result.data }, { status: 201 });
  } catch (error) {
    console.error("[community/groups] No se pudo crear:", error);
    return failure({ status: 500, error: "No pudimos crear el grupo.", code: "GROUP_FAILED" });
  }
}
