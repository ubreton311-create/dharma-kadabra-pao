/**
 * POST /api/community/posts/[id]/appeal · Fase 2 Comunidad 2027.
 *
 * La autora apela la decisión de moderación sobre su publicación (o sobre un
 * comentario, indicando `targetType`). Solo dentro de la ventana de 15 días y
 * sin restaurar nada por sí sola: abre la revisión.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../../../lib/community/access";
import { failure, gateFailure, readJson } from "../../../../../../lib/community/http";
import { appealContent } from "../../../../../../lib/community/moderation";
import { appealSchema } from "../../../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  const parsed = appealSchema.safeParse((await readJson(request)) ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message ?? "Revisa los datos enviados.";
    return failure({ status: 400, error: issue, code: "INVALID" });
  }

  try {
    const result = await appealContent({
      targetType: "POST",
      targetId: id,
      customerId: gate.customerId,
      message: parsed.data.message,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json({ appeal: result.data }, { status: 201 });
  } catch (error) {
    console.error("[community/appeal] No se pudo registrar la apelación:", error);
    return failure({
      status: 500,
      error: "No pudimos registrar tu apelación.",
      code: "APPEAL_FAILED",
    });
  }
}
