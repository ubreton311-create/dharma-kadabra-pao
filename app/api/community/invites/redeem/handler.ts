/**
 * POST /api/community/invites/redeem · Fase 2 Comunidad 2027.
 *
 * Canjea una invitación con la sesión de la clienta. El correo de la
 * invitación debe coincidir con el de la cuenta: el token no sirve para
 * «entrar como otra persona».
 */
import { NextResponse } from "next/server";
import { communityFeatureEnabled } from "../../../../../lib/community/access";
import { failure, firstIssue, readJson } from "../../../../../lib/community/http";
import { redeemInvite } from "../../../../../lib/community/invites";
import { inviteRedeemSchema } from "../../../../../lib/community/schemas";
import { getCustomerPrincipal } from "../../../../../lib/rbac";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  // La invitación es la puerta de entrada para quien aún no tiene membresía,
  // así que aquí NO se exige `COMMUNITY_ACCESS` (solo flag + sesión).
  if (!communityFeatureEnabled()) {
    return failure({
      status: 403,
      error: "La comunidad está desactivada.",
      code: "FEATURE_DISABLED",
    });
  }

  const principal = await getCustomerPrincipal();
  if (!principal) {
    return failure({
      status: 401,
      error: "Inicia sesión para canjear tu invitación.",
      code: "SESSION_REQUIRED",
    });
  }

  const parsed = inviteRedeemSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });
  }

  try {
    const result = await redeemInvite({ token: parsed.data.token, email: principal.email });
    if (!result.ok) return failure(result);
    return NextResponse.json({
      invite: result.data.invite,
      redeemed: true,
      message:
        "Tu invitación quedó registrada. Si tu membresía ya está activa, entra a la comunidad; si no, actívala en /planes.",
    });
  } catch (error) {
    console.error("[community/invites] No se pudo canjear la invitación:", error);
    return failure({
      status: 500,
      error: "No pudimos canjear la invitación.",
      code: "REDEEM_FAILED",
    });
  }
}
