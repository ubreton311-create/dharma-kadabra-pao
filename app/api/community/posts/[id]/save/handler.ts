/**
 * POST/DELETE /api/community/posts/[id]/save · Fase 2 Comunidad 2027.
 *
 * Guardar es privado: nadie más ve qué publicaciones guarda una persona.
 * Ambas operaciones son idempotentes.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../../../lib/community/access";
import { failure, gateFailure } from "../../../../../../lib/community/http";
import { savePost, unsavePost } from "../../../../../../lib/community/posts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const result = await savePost({ postId: id, customerId: gate.customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[community/save] No se pudo guardar:", error);
    return failure({ status: 500, error: "No pudimos guardar la publicación.", code: "SAVE_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const result = await unsavePost({ postId: id, customerId: gate.customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[community/save] No se pudo quitar el guardado:", error);
    return failure({ status: 500, error: "No pudimos quitar el guardado.", code: "SAVE_FAILED" });
  }
}
