/**
 * Puerta de entrada al feed · Fase 2 Comunidad 2027.
 *
 * El feed NO es público. Para leer o escribir hace falta, en este orden:
 *
 * 1. El flag `FEATURE_DK_COMMUNITY` encendido (por defecto está apagado, así
 *    que en producción la comunidad responde «no existe» hasta que el
 *    Ingeniero lo active en Vercel).
 * 2. Sesión de clienta (`dk_customer_session` → `Customer`, no `User`).
 * 3. Membresía vigente con la capacidad `COMMUNITY_ACCESS` (Fase 1).
 *
 * Cada `handler.ts` llama a `communityGate()` antes de tocar datos; las
 * páginas usan `communityPageAccess()`, que distingue «flag apagado» de
 * «falta membresía» para poder redirigir o mostrar la invitación a /planes.
 */
import { canAccess, type EntitlementKey } from "../entitlements";
import { FEATURES } from "../features";
import { getCustomerPrincipal } from "../rbac";

export const COMMUNITY_ENTITLEMENT: EntitlementKey = "COMMUNITY_ACCESS";

export type CommunityDenialCode = "FEATURE_DISABLED" | "SESSION_REQUIRED" | "MEMBERSHIP_REQUIRED";

export type CommunityGate =
  | { ok: true; customerId: string }
  | { ok: false; status: 401 | 403; code: CommunityDenialCode; error: string };

export const COMMUNITY_DENIALS: Readonly<Record<CommunityDenialCode, { status: 401 | 403; error: string }>> = {
  FEATURE_DISABLED: { status: 403, error: "La comunidad está desactivada." },
  SESSION_REQUIRED: { status: 401, error: "Inicia sesión para entrar a la comunidad." },
  MEMBERSHIP_REQUIRED: {
    status: 403,
    error: "La comunidad es parte de la membresía anual. Actívala para entrar.",
  },
};

/**
 * `true` solo si el flag está encendido. Se acepta tanto la variable pública
 * (la que ve el cliente) como la privada (útil para activarlo solo en el
 * servidor durante una revisión).
 */
export function communityFeatureEnabled(
  env: Partial<NodeJS.ProcessEnv> = process.env,
  features: { FEATURE_DK_COMMUNITY: boolean } = FEATURES,
): boolean {
  return (
    features.FEATURE_DK_COMMUNITY ||
    env.FEATURE_DK_COMMUNITY === "1" ||
    env.NEXT_PUBLIC_FEATURE_DK_COMMUNITY === "1"
  );
}

export interface CommunityGateDeps {
  featureEnabled?: () => boolean;
  getPrincipal?: () => Promise<{ id: string } | null>;
  hasEntitlement?: (customerId: string, key: EntitlementKey) => Promise<boolean>;
}

/** Guardia de los `handler.ts`: devuelve 401/403 listos para responder. */
export async function communityGate(deps: CommunityGateDeps = {}): Promise<CommunityGate> {
  const featureEnabled = deps.featureEnabled ?? (() => communityFeatureEnabled());
  if (!featureEnabled()) {
    const denial = COMMUNITY_DENIALS.FEATURE_DISABLED;
    return { ok: false, ...denial, code: "FEATURE_DISABLED" };
  }

  const getPrincipal = deps.getPrincipal ?? getCustomerPrincipal;
  const customer = await getPrincipal().catch(() => null);
  if (!customer?.id) {
    const denial = COMMUNITY_DENIALS.SESSION_REQUIRED;
    return { ok: false, ...denial, code: "SESSION_REQUIRED" };
  }

  const hasEntitlement = deps.hasEntitlement ?? canAccess;
  const granted = await hasEntitlement(customer.id, COMMUNITY_ENTITLEMENT).catch(() => false);
  if (!granted) {
    const denial = COMMUNITY_DENIALS.MEMBERSHIP_REQUIRED;
    return { ok: false, ...denial, code: "MEMBERSHIP_REQUIRED" };
  }

  return { ok: true, customerId: customer.id };
}

export type CommunityPageAccess =
  | { kind: "feature-off" }
  | { kind: "anonymous" }
  | { kind: "no-membership" }
  | { kind: "ok"; customerId: string; displayName: string };

/** Guardia de las páginas de `/mi-cuenta/comunidad/*`. */
export async function communityPageAccess(deps: {
  featureEnabled?: () => boolean;
  getSession?: () => Promise<{ id: string; name: string } | null>;
  hasEntitlement?: (customerId: string, key: EntitlementKey) => Promise<boolean>;
} = {}): Promise<CommunityPageAccess> {
  const featureEnabled = deps.featureEnabled ?? (() => communityFeatureEnabled());
  if (!featureEnabled()) return { kind: "feature-off" };

  const getSession = deps.getSession ?? (async () => getCustomerPrincipal());
  const session = await getSession().catch(() => null);
  if (!session?.id) return { kind: "anonymous" };

  const hasEntitlement = deps.hasEntitlement ?? canAccess;
  const granted = await hasEntitlement(session.id, COMMUNITY_ENTITLEMENT).catch(() => false);
  if (!granted) return { kind: "no-membership" };

  return { kind: "ok", customerId: session.id, displayName: session.name ?? "" };
}
