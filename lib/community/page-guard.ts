/**
 * Guardia de las rutas de `/mi-cuenta/comunidad/*` · Fase 2.
 *
 * Traduce el resultado de `communityPageAccess()` a lo que hace cada página:
 * flag apagado → de vuelta a Mi Cuenta; sin sesión → acceso con `callbackUrl`;
 * sin membresía → la página pinta la invitación (no redirige, para que se
 * entienda qué falta).
 */
import { redirect } from "next/navigation";
import { communityPageAccess } from "./access";

export type CommunityPageGuard = { kind: "ok"; customerId: string; displayName: string } | { kind: "no-membership" };

export async function guardCommunityPage(callbackUrl: string): Promise<CommunityPageGuard> {
  const access = await communityPageAccess();

  if (access.kind === "feature-off") redirect("/mi-cuenta");
  if (access.kind === "anonymous") {
    redirect(`/mi-cuenta?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  if (access.kind === "no-membership") return { kind: "no-membership" };

  return { kind: "ok", customerId: access.customerId, displayName: access.displayName };
}
