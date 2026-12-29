/**
 * POST /api/community/moderation/decision · Fase 2 Comunidad 2027.
 *
 * Aplica una decisión humana sobre un post o comentario: publicar, mandar a
 * revisión, ocultar o retirar. Registra quién, cuándo y por qué, cierra los
 * reportes abiertos y avisa a la autora por correo (transaccional).
 */
import { NextResponse } from "next/server";
import { registrarAuditoria } from "../../../../../lib/audit";
import { requireModerator } from "../../../../../lib/community/authorization";
import { notifyModeration } from "../../../../../lib/community/email";
import { failure, firstIssue, readJson } from "../../../../../lib/community/http";
import { decideContent } from "../../../../../lib/community/moderation";
import { moderationDecisionSchema } from "../../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await requireModerator();
  if (!auth.ok) return auth.response;

  const parsed = moderationDecisionSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });
  }

  try {
    const result = await decideContent({
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
      decidedBy: auth.actor.id,
      resolutionNote: parsed.data.resolutionNote,
    });
    if (!result.ok) return failure(result);

    const content = await findAuthor(parsed.data.targetType, parsed.data.targetId);

    // Auditoría (PR E): quién decidió qué sobre qué y por qué. Best-effort:
    // si `AuditLog` aún no existe, la decisión ya aplicada no se revierte.
    await registrarAuditoria({
      actorKind: auth.actor.kind,
      actorId: auth.actor.id,
      actorEmail: auth.actor.kind === "staff" ? (auth.actor.email ?? null) : null,
      action: "MODERATION_DECISION",
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      customerId: content?.authorId ?? null,
      reason: parsed.data.reason,
      metadata: { decision: parsed.data.decision },
    });

    if (content) {
      await notifyModeration({
        customerId: content.authorId,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        decision: parsed.data.decision,
        reason: parsed.data.reason,
        excerpt: content.body,
        postId: parsed.data.targetType === "POST" ? parsed.data.targetId : undefined,
      }).catch((error) => console.error("[community/moderation] Aviso:", error));
    }

    return NextResponse.json({ decision: result.data });
  } catch (error) {
    console.error("[community/moderation] No se pudo aplicar la decisión:", error);
    return failure({
      status: 500,
      error: "No pudimos aplicar la decisión.",
      code: "DECISION_FAILED",
    });
  }
}

/** Autora y texto del contenido decidido, para el aviso (sin datos de terceros). */
async function findAuthor(
  targetType: "POST" | "COMMENT",
  targetId: string,
): Promise<{ authorId: string; body: string } | null> {
  const { prisma } = await import("../../../../../lib/prisma");
  if (targetType === "POST") {
    const row = await prisma.post.findUnique({
      where: { id: targetId },
      select: { authorId: true, body: true },
    });
    return row ?? null;
  }
  const row = await prisma.comment.findUnique({
    where: { id: targetId },
    select: { authorId: true, body: true },
  });
  return row ?? null;
}
