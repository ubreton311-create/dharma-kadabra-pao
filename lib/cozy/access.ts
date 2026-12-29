/**
 * Puertas del Cozy de miembro · Fase lógica PR D.
 *
 * - Conversaciones: flag `FEATURE_DK_COZY_V2` + sesión de clienta.
 * - Memoria: además `FEATURE_DK_COZY_MEMORY` + capacidad `COZY_MEMORY`, y
 *   el consentimiento explícito vive en el servicio (`CozyMemoryConsent`):
 *   sin consentimiento activo no se guarda ni se inyecta memoria alguna.
 * - RAG: `FEATURE_DK_COZY_RAG` queda preparado (stub) hasta verificar
 *   pgvector en Supabase.
 *
 * El endpoint legacy `/api/cozy` (tienda) no pasa por aquí: no se toca.
 */
import { canAccess, type EntitlementKey } from "../entitlements";
import { featureEnabled } from "../features";
import { getCustomerPrincipal } from "../rbac";
import { getCustomerSessionState, type CustomerSessionState } from "../customer-auth";

export const COZY_MEMORY_ENTITLEMENT: EntitlementKey = "COZY_MEMORY";

export type CozyDenialCode =
  | "FEATURE_DISABLED"
  | "SESSION_REQUIRED"
  | "SESSION_EXPIRED"
  | "MEMBERSHIP_REQUIRED";

export type CozyGate =
  | { ok: true; customerId: string }
  | { ok: false; status: 401 | 403; code: CozyDenialCode; error: string };

const DENIALS: Readonly<Record<CozyDenialCode, { status: 401 | 403; error: string }>> = {
  FEATURE_DISABLED: { status: 403, error: "Cozy de miembro está en vista previa todavía." },
  SESSION_REQUIRED: { status: 401, error: "Inicia sesión para conversar con Cozy." },
  SESSION_EXPIRED: { status: 401, error: "Tu sesión venció. Vuelve a iniciar sesión para continuar." },
  MEMBERSHIP_REQUIRED: {
    status: 403,
    error: "La memoria de Cozy es parte de tu membresía. Actívala para usarla.",
  },
};

function denial(code: CozyDenialCode): CozyGate {
  return { ok: false, ...DENIALS[code], code };
}

export function cozyV2Enabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled("FEATURE_DK_COZY_V2", env as Record<string, string | undefined>);
}

export function cozyMemoryEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled("FEATURE_DK_COZY_MEMORY", env as Record<string, string | undefined>);
}

export function cozyRagEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled("FEATURE_DK_COZY_RAG", env as Record<string, string | undefined>);
}

export interface CozyGateDeps {
  v2Enabled?: () => boolean;
  memoryEnabled?: () => boolean;
  getPrincipal?: () => Promise<{ id: string } | null>;
  getSessionState?: () => Promise<CustomerSessionState>;
  hasEntitlement?: (customerId: string, key: EntitlementKey) => Promise<boolean>;
}

async function sesionCozy(deps: CozyGateDeps): Promise<CozyGate> {
  const getPrincipal = deps.getPrincipal ?? getCustomerPrincipal;
  const customer = await getPrincipal().catch(() => null);
  if (customer?.id) return { ok: true, customerId: customer.id };
  const getSessionState = deps.getSessionState ?? getCustomerSessionState;
  const state = await getSessionState().catch((): CustomerSessionState => ({ status: "none" }));
  return denial(state.status === "expired" ? "SESSION_EXPIRED" : "SESSION_REQUIRED");
}

/** Conversaciones del Cozy de miembro: flag V2 + sesión. */
export async function cozySessionGate(deps: CozyGateDeps = {}): Promise<CozyGate> {
  const activo = deps.v2Enabled ?? (() => cozyV2Enabled());
  if (!activo()) return denial("FEATURE_DISABLED");
  return sesionCozy(deps);
}

/** Memoria consentida: flag MEMORY + sesión + capacidad COZY_MEMORY. */
export async function cozyMemoryGate(deps: CozyGateDeps = {}): Promise<CozyGate> {
  const activo = deps.memoryEnabled ?? (() => cozyMemoryEnabled());
  if (!activo()) return denial("FEATURE_DISABLED");
  const sesion = await sesionCozy(deps);
  if (!sesion.ok) return sesion;
  const hasEntitlement = deps.hasEntitlement ?? canAccess;
  const granted = await hasEntitlement(sesion.customerId, COZY_MEMORY_ENTITLEMENT).catch(() => false);
  if (!granted) return denial("MEMBERSHIP_REQUIRED");
  return { ok: true, customerId: sesion.customerId };
}

/** Vista para la página `/mi-cuenta/cozy` (servidor). */
export async function cozyPageViewer(): Promise<{
  v2On: boolean;
  memoryOn: boolean;
  ragOn: boolean;
  customerId: string | null;
  hasMemoryEntitlement: boolean;
}> {
  const v2On = cozyV2Enabled();
  const memoryOn = cozyMemoryEnabled();
  // La sesión se resuelve siempre: con V2 apagado la página conserva la
  // vista previa local, pero igualmente exige iniciar sesión.
  const customer = await getCustomerPrincipal().catch(() => null);
  const customerId = customer?.id ?? null;
  const hasMemoryEntitlement =
    v2On && customerId
      ? await canAccess(customerId, COZY_MEMORY_ENTITLEMENT).catch(() => false)
      : false;
  return { v2On, memoryOn, ragOn: cozyRagEnabled(), customerId, hasMemoryEntitlement };
}
