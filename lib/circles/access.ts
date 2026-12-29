/**
 * Puertas de acceso a los círculos · Fase lógica PR B.
 *
 * Espejo de `lib/community/access.ts`, con una diferencia deliberada: el
 * catálogo de círculos públicos SÍ se puede leer sin membresía (es la
 * vitrina de los encuentros, igual que la página editorial lo era), pero
 * unirse, salir y responder consignas exigen sesión + `COMMUNITY_ACCESS`.
 * Escribir sesiones/consignas exige ser facilitadora del círculo o ADMIN
 * (eso se comprueba en cada handler, círculo en mano).
 *
 * Orden de chequeos, siempre del lado del servidor:
 * 1. Flag `FEATURE_DK_CIRCLES` (apagado ⇒ `FEATURE_DISABLED`).
 * 2. Sesión de clienta (401 `SESSION_REQUIRED` / `SESSION_EXPIRED`).
 * 3. Capacidad `COMMUNITY_ACCESS` (403 `MEMBERSHIP_REQUIRED`).
 */
import { canAccess, type EntitlementKey } from "../entitlements";
import { featureEnabled } from "../features";
import { getCustomerPrincipal } from "../rbac";
import { getCustomerSessionState, type CustomerSessionState } from "../customer-auth";

export const CIRCLES_ENTITLEMENT: EntitlementKey = "COMMUNITY_ACCESS";
export const CIRCLES_FEATURE = "FEATURE_DK_CIRCLES" as const;

export type CirclesDenialCode =
  | "FEATURE_DISABLED"
  | "SESSION_REQUIRED"
  | "SESSION_EXPIRED"
  | "MEMBERSHIP_REQUIRED";

export type CirclesGate =
  | { ok: true; customerId: string }
  | { ok: false; status: 401 | 403; code: CirclesDenialCode; error: string };

export const CIRCLES_DENIALS: Readonly<Record<CirclesDenialCode, { status: 401 | 403; error: string }>> = {
  FEATURE_DISABLED: { status: 403, error: "Los círculos están desactivados por ahora." },
  SESSION_REQUIRED: { status: 401, error: "Inicia sesión para entrar a un círculo." },
  SESSION_EXPIRED: { status: 401, error: "Tu sesión venció. Vuelve a iniciar sesión para continuar." },
  MEMBERSHIP_REQUIRED: {
    status: 403,
    error: "Los círculos son parte de la membresía anual. Actívala para unirte.",
  },
};

/** `true` solo con el flag encendido (parser estricto de `lib/features.ts`). */
export function circlesFeatureEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled(CIRCLES_FEATURE, env as Record<string, string | undefined>);
}

export interface CirclesGateDeps {
  featureEnabled?: () => boolean;
  getPrincipal?: () => Promise<{ id: string } | null>;
  getSessionState?: () => Promise<CustomerSessionState>;
  hasEntitlement?: (customerId: string, key: EntitlementKey) => Promise<boolean>;
}

function denial(code: CirclesDenialCode): CirclesGate {
  return { ok: false, ...CIRCLES_DENIALS[code], code };
}

/** Guardia de acciones de miembro: unirse, salir y responder consignas. */
export async function circlesMemberGate(deps: CirclesGateDeps = {}): Promise<CirclesGate> {
  const activo = deps.featureEnabled ?? (() => circlesFeatureEnabled());
  if (!activo()) return denial("FEATURE_DISABLED");

  const getPrincipal = deps.getPrincipal ?? getCustomerPrincipal;
  const customer = await getPrincipal().catch(() => null);
  if (!customer?.id) {
    const getSessionState = deps.getSessionState ?? getCustomerSessionState;
    const state = await getSessionState().catch((): CustomerSessionState => ({ status: "none" }));
    return denial(state.status === "expired" ? "SESSION_EXPIRED" : "SESSION_REQUIRED");
  }

  const hasEntitlement = deps.hasEntitlement ?? canAccess;
  const granted = await hasEntitlement(customer.id, CIRCLES_ENTITLEMENT).catch(() => false);
  if (!granted) return denial("MEMBERSHIP_REQUIRED");

  return { ok: true, customerId: customer.id };
}

/**
 * Guardia del catálogo (listar/ver detalle público): solo el flag. La
 * sesión, si existe, ubica a la persona (¿ya participa?); sin sesión o
 * vencida se lee como anónima, sin error.
 */
export async function circlesCatalogViewer(
  deps: Pick<CirclesGateDeps, "featureEnabled" | "getPrincipal"> = {},
): Promise<{ ok: true; customerId: string | null } | Extract<CirclesGate, { ok: false }>> {
  const activo = deps.featureEnabled ?? (() => circlesFeatureEnabled());
  if (!activo()) return denial("FEATURE_DISABLED");
  const getPrincipal = deps.getPrincipal ?? getCustomerPrincipal;
  const customer = await getPrincipal().catch(() => null);
  return { ok: true, customerId: customer?.id ?? null };
}

/** Vista para las páginas de `/mi-cuenta/comunidad/circulos*` (servidor). */
export async function circlesPageViewer(): Promise<{
  featureOn: boolean;
  customerId: string | null;
  hasMembership: boolean;
}> {
  if (!circlesFeatureEnabled()) return { featureOn: false, customerId: null, hasMembership: false };
  const customer = await getCustomerPrincipal().catch(() => null);
  const customerId = customer?.id ?? null;
  const hasMembership = customerId
    ? await canAccess(customerId, CIRCLES_ENTITLEMENT).catch(() => false)
    : false;
  return { featureOn: true, customerId, hasMembership };
}

/**
 * Solo sesión (sin exigir membresía vigente): salir de un círculo no debe
 * quedar atrapado porque la membresía venció. Unirse y responder sí exigen
 * la capacidad (`circlesMemberGate`).
 */
export async function circlesSessionGate(deps: CirclesGateDeps = {}): Promise<CirclesGate> {
  const activo = deps.featureEnabled ?? (() => circlesFeatureEnabled());
  if (!activo()) return denial("FEATURE_DISABLED");
  const getPrincipal = deps.getPrincipal ?? getCustomerPrincipal;
  const customer = await getPrincipal().catch(() => null);
  if (!customer?.id) {
    const getSessionState = deps.getSessionState ?? getCustomerSessionState;
    const state = await getSessionState().catch((): CustomerSessionState => ({ status: "none" }));
    return denial(state.status === "expired" ? "SESSION_EXPIRED" : "SESSION_REQUIRED");
  }
  return { ok: true, customerId: customer.id };
}
