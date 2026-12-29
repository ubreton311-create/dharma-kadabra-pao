/**
 * GET/POST/DELETE /api/community/moderators · Fase 2 Comunidad 2027.
 *
 * Permisos de moderación acotados (Apéndice §3): solo `ADMIN` del panel los
 * concede o revoca. Una moderadora no puede otorgárselos a otra persona ni a
 * sí misma, y su permiso no la hace parte del equipo.
 */
import { NextResponse } from "next/server";
import { requireCommunityStaff } from "../../../../lib/community/authorization";
import { failure, firstIssue, readJson } from "../../../../lib/community/http";
import {
  grantModerator,
  listModerators,
  MODERATOR_FORBIDDEN,
  MODERATOR_PERMISSIONS,
  revokeModerator,
} from "../../../../lib/community/moderators";
import { moderatorGrantSchema } from "../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireCommunityStaff("GET");
  if (!auth.ok) return auth.response;

  try {
    const moderators = await listModerators({ includeRevoked: true });
    return NextResponse.json(
      { moderators, permissions: MODERATOR_PERMISSIONS, forbidden: MODERATOR_FORBIDDEN },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[community/moderators] No se pudo leer la lista:", error);
    return failure({
      status: 500,
      error: "No pudimos cargar las moderadoras.",
      code: "MODERATORS_UNAVAILABLE",
    });
  }
}

export async function POST(request: Request) {
  const auth = await requireCommunityStaff("POST");
  if (!auth.ok) return auth.response;

  const parsed = moderatorGrantSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });
  }

  try {
    const result = await grantModerator({
      customerId: parsed.data.customerId,
      grantedBy: auth.actor.id,
      reason: parsed.data.reason,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data, { status: result.data.reactivated ? 200 : 201 });
  } catch (error) {
    console.error("[community/moderators] No se pudo conceder el permiso:", error);
    return failure({
      status: 500,
      error: "No pudimos conceder el permiso.",
      code: "GRANT_FAILED",
    });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireCommunityStaff("DELETE");
  if (!auth.ok) return auth.response;

  const customerId = new URL(request.url).searchParams.get("customerId") ?? "";
  if (!customerId) {
    return failure({ status: 400, error: "Falta la persona.", code: "INVALID" });
  }

  try {
    const result = await revokeModerator({ customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[community/moderators] No se pudo revocar el permiso:", error);
    return failure({
      status: 500,
      error: "No pudimos revocar el permiso.",
      code: "REVOKE_FAILED",
    });
  }
}
