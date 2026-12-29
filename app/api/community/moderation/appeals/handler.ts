/**
 * POST /api/community/moderation/appeals · Fase 2 Comunidad 2027.
 *
 * Resuelve una apelación: `UPHELD` confirma la decisión, `OVERTURNED` devuelve
 * el contenido a `PUBLISHED`. Solo moderadoras y ADMIN.
 */
import { NextResponse } from "next/server";
import { registrarAuditoria } from "../../../../../lib/audit";
import { requireModerator } from "../../../../../lib/community/authorization";
import { notifyModeration } from "../../../../../lib/community/email";
import { failure, firstIssue, readJson } from "../../../../../lib/community/http";
import { resolveAppeal } from "../../../../../lib/community/moderation";
import { appealResolutionSchema } from "../../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await requireModerator();
  if (!auth.ok) return auth.response;

  const parsed = appealResolutionSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });
  }

  try {
    const result = await resolveAppeal({
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      outcome: parsed.data.outcome,
      decidedBy: auth.actor.id,
      reason: parsed.data.reason,
    });
    if (!result.ok) return failure(result);

    const { prisma } = await import("../../../../../lib/prisma");
    const author =
      parsed.data.targetType === "POST"
        ? await prisma.post.findUnique({
            where: { id: parsed.data.targetId },
            select: { authorId: true, body: true },
          })
        : await prisma.comment.findUnique({
            where: { id: parsed.data.targetId },
            select: { authorId: true, body: true },
          });

    // Auditoría (PR E): la resolución de la apelación queda en `AuditLog`.
    await registrarAuditoria({
      actorKind: auth.actor.kind,
      actorId: auth.actor.id,
      actorEmail: auth.actor.kind === "staff" ? (auth.actor.email ?? null) : null,
      action: "MODERATION_APPEAL_RESOLVED",
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      customerId: author?.authorId ?? null,
      reason: parsed.data.reason,
      metadata: { outcome: parsed.data.outcome, status: result.data.status },
    });

    if (author) {
      await notifyModeration({
        customerId: author.authorId,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        decision: result.data.status,
        reason: parsed.data.reason,
        excerpt: author.body,
        postId: parsed.data.targetType === "POST" ? parsed.data.targetId : undefined,
      }).catch((error) => console.error("[community/appeals] Aviso:", error));
    }

    return NextResponse.json({ appeal: result.data });
  } catch (error) {
    console.error("[community/appeals] No se pudo resolver la apelación:", error);
    return failure({
      status: 500,
      error: "No pudimos resolver la apelación.",
      code: "APPEAL_FAILED",
    });
  }
}
