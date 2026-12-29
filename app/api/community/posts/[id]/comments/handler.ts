/**
 * GET/POST /api/community/posts/[id]/comments · Fase 2 Comunidad 2027.
 *
 * Los comentarios heredan la visibilidad de su publicación: si el post no es
 * visible para quien pide, el listado responde 404 (no 403) para no revelar
 * que existe. Los comentarios de personas bloqueadas no se listan.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../../../lib/community/access";
import { failure, firstIssue, gateFailure, readJson } from "../../../../../../lib/community/http";
import { addComment, listComments } from "../../../../../../lib/community/posts";
import { commentSchema } from "../../../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const result = await listComments(id, gate.customerId);
    if (!result.ok) return failure(result);
    return NextResponse.json({ comments: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/comments] No se pudo listar:", error);
    return failure({ status: 500, error: "No pudimos cargar los comentarios.", code: "COMMENTS_UNAVAILABLE" });
  }
}

export async function POST(request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  const parsed = commentSchema.safeParse(await readJson(request));
  if (!parsed.success) return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });

  try {
    const result = await addComment({
      postId: id,
      authorId: gate.customerId,
      body: parsed.data.body,
      parentId: parsed.data.parentId ?? null,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json({ comment: result.data }, { status: 201 });
  } catch (error) {
    console.error("[community/comments] No se pudo comentar:", error);
    return failure({ status: 500, error: "No pudimos publicar tu comentario.", code: "COMMENT_FAILED" });
  }
}
