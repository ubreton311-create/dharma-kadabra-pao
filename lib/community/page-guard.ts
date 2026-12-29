/**
 * Guardia de las rutas de `/mi-cuenta/comunidad/*` · Fase 2.
 *
 * Traduce el resultado de `communityPageAccess()` a lo que hace cada página:
 * sin sesión → acceso con `callbackUrl`; sin membresía → la página pinta la
 * invitación (no redirige, para que se entienda qué falta).
 *
 * Con el flag apagado hay dos comportamientos a propósito:
 * - `guardCommunityPage()` manda al hub, como el resto de rutas internas
 *   (`grupos`, `publicaciones`, `entrar`): no tiene sentido enseñar una sección
 *   a la que todavía no se puede entrar.
 * - `guardCommunityFeed()` devuelve `feature-off` para que el feed pinte la
 *   tarjeta «La comunidad se abre con tu membresía». Es la puerta del menú, y
 *   un rebote al hub desde el propio menú se leía como un enlace roto.
 */
import { redirect } from "next/navigation";
import { communityPageAccess, communityFeatureEnabled } from "./access";
import { planCommunityGuard, type FeatureOffBehavior } from "./page-guard-plan";
import { getCustomerPrincipal } from "../rbac";

export type CommunityPageGuard =
  | { kind: "ok"; customerId: string; displayName: string }
  | { kind: "no-membership" }
  | { kind: "feature-off" };

/** Acceso ya resuelto, sin la rama `feature-off` (esas páginas redirigen). */
type CommunityPageGuardOpen = Exclude<CommunityPageGuard, { kind: "feature-off" }>;

/**
 * Resuelve el acceso y aplica el plan. `redirect()` no vuelve, así que lo que
 * quede después de la llamada ya es una página que se puede pintar.
 */
async function runGuard(callbackUrl: string, onFeatureOff: FeatureOffBehavior): Promise<CommunityPageGuard> {
  const plan = planCommunityGuard(await communityPageAccess(), { callbackUrl, onFeatureOff });

  switch (plan.action) {
    case "sign-in":
      redirect(`/mi-cuenta?callbackUrl=${encodeURIComponent(plan.callbackUrl)}`);
    case "redirect-hub":
      redirect("/mi-cuenta");
    case "closed-card":
      return { kind: "feature-off" };
    case "no-membership":
      return { kind: "no-membership" };
    case "open":
      return { kind: "ok", customerId: plan.customerId, displayName: plan.displayName };
  }
}

/** Guardia de las rutas internas: con el flag apagado, de vuelta a Mi Cuenta. */
export async function guardCommunityPage(callbackUrl: string): Promise<CommunityPageGuardOpen> {
  const guard = await runGuard(callbackUrl, "redirect-hub");
  // `redirect-hub` ya redirigió; el estrechamiento deja fuera `feature-off`.
  if (guard.kind === "feature-off") redirect("/mi-cuenta");
  return guard;
}

/**
 * Guardia del feed: igual que `guardCommunityPage()` pero **no** redirige con el
 * flag apagado; devuelve `feature-off` para que la página lo explique.
 */
export async function guardCommunityFeed(callbackUrl: string): Promise<CommunityPageGuard> {
  return runGuard(callbackUrl, "closed-card");
}

/**
 * Guardia para la página de canje de invitación (§3).
 *
 * A diferencia del feed, aquí **no** se exige `COMMUNITY_ACCESS`: la
 * invitación existe justamente para quien todavía no lo tiene. Solo pide el
 * flag encendido y una sesión de clienta.
 */
export async function guardCommunitySession(
  callbackUrl: string,
): Promise<{ customerId: string; displayName: string }> {
  if (!communityFeatureEnabled()) redirect("/mi-cuenta");

  const session = await getCustomerPrincipal().catch(() => null);
  if (!session?.id) {
    redirect(`/mi-cuenta?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  return { customerId: session.id, displayName: session.name ?? "" };
}
