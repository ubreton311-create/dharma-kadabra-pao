/**
 * POST/DELETE /api/community/posts/[id]/reactions · Fase 2 Comunidad 2027.
 *
 * Una reacción por persona y publicación: el `POST` alterna (crear, cambiar o
 * retirar) y el `DELETE` la quita sin fallar si no existía. Ambos devuelven el
 * contador actualizado para que la UI no tenga que recargar el feed.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../../../lib/community/access";
import { failure, firstIssue, gateFailure, readJson } from "../../../../../../lib/community/http";
import { clearReaction, toggleReaction } from "../../../../../../lib/community/posts";
import { reactionSchema } from "../../../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  const parsed = reactionSchema.safeParse((await readJson(request)) ?? {});
  if (!parsed.success) return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });

  try {
    const result = await toggleReaction({
      postId: id,
      customerId: gate.customerId,
      type: parsed.data.type,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json({ reaction: result.data });
  } catch (error) {
    console.error("[community/reactions] No se pudo reaccionar:", error);
    return failure({ status: 500, error: "No pudimos guardar tu reacción.", code: "REACTION_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const result = await clearReaction({ postId: id, customerId: gate.customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json({ reaction: result.data });
  } catch (error) {
    console.error("[community/reactions] No se pudo quitar la reacción:", error);
    return failure({ status: 500, error: "No pudimos quitar tu reacción.", code: "REACTION_FAILED" });
  }
}
