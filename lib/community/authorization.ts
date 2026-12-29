/**
 * Autorización del panel de comunidad · Fase 2 Comunidad 2027 (Apéndice §8).
 *
 * Dos puertas distintas, a propósito:
 *
 * - **Equipo**: `ADMIN` del dashboard, vía la matriz `API_PERMISSIONS`
 *   (recurso `community`). Puede emitir invitaciones, ver la lista de espera,
 *   conceder o revocar permisos de moderación y decidir contenido.
 * - **Moderadora de la comunidad**: una `Customer` con `CommunityModerator`
 *   vigente. Entra con su sesión de /mi-cuenta y **solo** puede ver la cola,
 *   ocultar/restaurar contenido y resolver apelaciones. No es un rol del
 *   equipo y no hereda ningún permiso del dashboard.
 */
import { NextResponse } from "next/server";
import { featureEnabled } from "../features";
import { authorize } from "../rbac";
import { communityGate } from "./access";
import { gateFailure } from "./http";
import { isCommunityModerator } from "./moderators";

export type CommunityActor =
  | { kind: "staff"; id: string; email?: string }
  | { kind: "moderator"; id: string };

export type ActorResult =
  | { ok: true; actor: CommunityActor }
  | { ok: false; response: NextResponse };

function denied(error: string, code: string, status = 403): NextResponse {
  return NextResponse.json({ error, code }, { status });
}

/** Solo `ADMIN` del panel (invitaciones, lista de espera, permisos). */
export async function requireCommunityStaff(action: "GET" | "POST" | "PATCH" | "DELETE" = "GET"): Promise<ActorResult> {
  const auth = await authorize("community", action);
  if (!auth.ok) return { ok: false, response: auth.response };
  return { ok: true, actor: { kind: "staff", id: auth.principal.id } };
}

/**
 * Moderación: acepta al equipo `ADMIN` o a una moderadora de la comunidad.
 * Cualquier otra sesión recibe 403 `MODERATOR_REQUIRED` (o la negativa de la
 * compuerta: flag apagado, sesión vencida, sin membresía).
 */
export async function requireModerator(): Promise<ActorResult> {
  // PR E: la moderación entera (cola, decisiones, apelaciones) vive tras
  // FEATURE_DK_MODERATION. Con el flag apagado, ni ADMIN ni moderadora pasan:
  // el filtro previo también está en pausa y la cola no se opera.
  if (!featureEnabled("FEATURE_DK_MODERATION")) {
    return {
      ok: false,
      response: denied("La moderación de la comunidad está desactivada.", "FEATURE_DISABLED"),
    };
  }

  const staff = await authorize("community", "POST");
  if (staff.ok) {
    return { ok: true, actor: { kind: "staff", id: staff.principal.id, email: staff.principal.email } };
  }

  const gate = await communityGate();
  if (!gate.ok) {
    // Si el equipo estaba autenticado pero sin rol, manda la negativa del rol.
    if (staff.status === 403) {
      return {
        ok: false,
        response: denied(
          "Tu rol no tiene permiso para moderar la comunidad.",
          "MODERATOR_REQUIRED",
        ),
      };
    }
    return { ok: false, response: gateFailure(gate) };
  }

  const allowed = await isCommunityModerator(gate.customerId).catch(() => false);
  if (!allowed) {
    return {
      ok: false,
      response: denied(
        "Solo las moderadoras de la comunidad pueden hacer esto.",
        "MODERATOR_REQUIRED",
      ),
    };
  }
  return { ok: true, actor: { kind: "moderator", id: gate.customerId } };
}
