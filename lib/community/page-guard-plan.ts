/**
 * Decisión de la guardia de comunidad, sin Next ni base de datos.
 *
 * `page-guard.ts` traduce estas acciones a `redirect()` o a lo que devuelve
 * cada página; aquí solo se decide **qué** hacer, para poder probarlo con
 * `node --test` sin levantar el runtime de Next.
 */
import type { CommunityPageAccess } from "./access";

/** Qué hacer cuando `FEATURE_DK_COMMUNITY` está apagado. */
export type FeatureOffBehavior =
  /** Rutas internas (`grupos`, `publicaciones`, `entrar`): de vuelta al hub. */
  | "redirect-hub"
  /** Puerta del menú (`/mi-cuenta/comunidad`): tarjeta explicativa. */
  | "closed-card";

export type CommunityGuardAction =
  | { action: "sign-in"; callbackUrl: string }
  | { action: "redirect-hub" }
  | { action: "closed-card" }
  | { action: "no-membership" }
  | { action: "open"; customerId: string; displayName: string };

export function planCommunityGuard(
  access: CommunityPageAccess,
  { callbackUrl, onFeatureOff = "redirect-hub" }: { callbackUrl: string; onFeatureOff?: FeatureOffBehavior },
): CommunityGuardAction {
  switch (access.kind) {
    case "feature-off":
      return { action: onFeatureOff };
    case "anonymous":
      return { action: "sign-in", callbackUrl };
    case "no-membership":
      return { action: "no-membership" };
    case "ok":
      return { action: "open", customerId: access.customerId, displayName: access.displayName };
  }
}
