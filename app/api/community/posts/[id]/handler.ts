/**
 * GET/PATCH/DELETE /api/community/posts/[id] · Fase 2 Comunidad 2027.
 *
 * - `GET` detalle (mismas reglas de visibilidad que el feed).
 * - `PATCH` edita texto/destino; solo la autora.
 * - `DELETE` retira la publicación (baja lógica `REMOVED`): conserva
 *   comentarios, reacciones y reportes ya registrados.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../../lib/community/access";
import { failure, firstIssue, gateFailure, readJson } from "../../../../../lib/community/http";
import { getPost, removePost, updatePost } from "../../../../../lib/community/posts";
import { updatePostSchema } from "../../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const result = await getPost(id, gate.customerId);
    if (!result.ok) return failure(result);
    return NextResponse.json({ post: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/posts/:id] No se pudo leer la publicación:", error);
    return failure({ status: 500, error: "No pudimos abrir la publicación.", code: "POST_UNAVAILABLE" });
  }
}

export async function PATCH(request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  const parsed = updatePostSchema.safeParse(await readJson(request));
  if (!parsed.success) return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });

  try {
    const result = await updatePost({
      postId: id,
      viewerId: gate.customerId,
      body: parsed.data.body,
      visibility: parsed.data.visibility,
      groupId: parsed.data.groupId,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json({ post: result.data });
  } catch (error) {
    console.error("[community/posts/:id] No se pudo editar:", error);
    return failure({ status: 500, error: "No pudimos guardar los cambios.", code: "UPDATE_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { id } = await context.params;
  try {
    const result = await removePost(id, gate.customerId);
    if (!result.ok) return failure(result);
    return NextResponse.json({ removed: true, id: result.data.id });
  } catch (error) {
    console.error("[community/posts/:id] No se pudo retirar:", error);
    return failure({ status: 500, error: "No pudimos retirar la publicación.", code: "REMOVE_FAILED" });
  }
}
