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
import { featureEnabled } from "../features";
import { getCustomerPrincipal } from "../rbac";
import { getCustomerSessionState, type CustomerSessionState } from "../customer-auth";

export const COMMUNITY_ENTITLEMENT: EntitlementKey = "COMMUNITY_ACCESS";

export type CommunityDenialCode =
  | "FEATURE_DISABLED"
  | "SESSION_REQUIRED"
  | "SESSION_EXPIRED"
  | "MEMBERSHIP_REQUIRED";

export type CommunityGate =
  | { ok: true; customerId: string }
  | { ok: false; status: 401 | 403; code: CommunityDenialCode; error: string };

export const COMMUNITY_DENIALS: Readonly<Record<CommunityDenialCode, { status: 401 | 403; error: string }>> = {
  FEATURE_DISABLED: { status: 403, error: "La comunidad está desactivada." },
  SESSION_REQUIRED: { status: 401, error: "Inicia sesión para entrar a la comunidad." },
  SESSION_EXPIRED: {
    status: 401,
    error: "Tu sesión venció. Vuelve a iniciar sesión para continuar.",
  },
  MEMBERSHIP_REQUIRED: {
    status: 403,
    error: "La comunidad es parte de la membresía anual. Actívala para entrar.",
  },
};

/**
 * `true` solo si `FEATURE_DK_COMMUNITY` está encendido. Se lee **exclusivamente**
 * del servidor con el parser estricto de `lib/features.ts` (`true`/`false`);
 * ya no se aceptan `NEXT_PUBLIC_*` ni el valor `"1"`.
 */
export function communityFeatureEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled("FEATURE_DK_COMMUNITY", env as Record<string, string | undefined>);
}

export interface CommunityGateDeps {
  featureEnabled?: () => boolean;
  getPrincipal?: () => Promise<{ id: string } | null>;
  getSessionState?: () => Promise<CustomerSessionState>;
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
    // Distinguir «venció» de «no hay sesión» cambia la acción de la clienta:
    // en el primer caso basta volver a entrar, en el segundo hay que registrarse.
    const getSessionState = deps.getSessionState ?? getCustomerSessionState;
    const state = await getSessionState().catch((): CustomerSessionState => ({ status: "none" }));
    const code: CommunityDenialCode = state.status === "expired" ? "SESSION_EXPIRED" : "SESSION_REQUIRED";
    return { ok: false, ...COMMUNITY_DENIALS[code], code };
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
