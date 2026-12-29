/**
 * GET/POST /api/community/invites · Fase 2 Comunidad 2027 (Apéndice §3).
 *
 * Solo `ADMIN`. `POST` emite una invitación de un solo uso ligada a un correo
 * y devuelve el token **una única vez**. `GET` lista las emitidas (sin token:
 * en la base solo hay hash).
 */
import { NextResponse } from "next/server";
import { requireCommunityStaff } from "../../../../lib/community/authorization";
import { failure, firstIssue, readJson } from "../../../../lib/community/http";
import { createInvite, listInvites } from "../../../../lib/community/invites";
import { inviteSchema } from "../../../../lib/community/schemas";
import { markWaitlistInvited } from "../../../../lib/community/waitlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireCommunityStaff("GET");
  if (!auth.ok) return auth.response;

  try {
    const invites = await listInvites();
    return NextResponse.json({ invites }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/invites] No se pudieron leer las invitaciones:", error);
    return failure({
      status: 500,
      error: "No pudimos cargar las invitaciones.",
      code: "INVITES_UNAVAILABLE",
    });
  }
}

export async function POST(request: Request) {
  const auth = await requireCommunityStaff("POST");
  if (!auth.ok) return auth.response;

  const parsed = inviteSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID_EMAIL" });
  }

  try {
    const result = await createInvite({ email: parsed.data.email, createdBy: auth.actor.id });
    if (!result.ok) return failure(result);
    // Si el correo estaba en la lista de espera, se marca como invitado.
    await markWaitlistInvited({ email: parsed.data.email }).catch(() => null);
    return NextResponse.json(
      { invite: result.data.invite, token: result.data.token, path: result.data.path },
      { status: 201 },
    );
  } catch (error) {
    console.error("[community/invites] No se pudo crear la invitación:", error);
    return failure({
      status: 500,
      error: "No pudimos crear la invitación.",
      code: "INVITE_FAILED",
    });
  }
}
