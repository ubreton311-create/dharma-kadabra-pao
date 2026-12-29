/**
 * Puerta de la bitácora · Fase lógica PR C.
 *
 * La bitácora es privada por definición: flag `FEATURE_DK_JOURNAL` +
 * sesión de clienta + capacidad `JOURNAL_PRIVATE` (la membresía anual la
 * incluye; también puede entregarla un grant manual del PR A). Sin esas
 * tres cosas no hay lectura ni escritura — y el contenido jamás aparece
 * en notificaciones, analítica ni en el panel de moderación.
 */
import { canAccess, type EntitlementKey } from "../entitlements";
import { featureEnabled } from "../features";
import { getCustomerPrincipal } from "../rbac";
import { getCustomerSessionState, type CustomerSessionState } from "../customer-auth";

export const JOURNAL_ENTITLEMENT: EntitlementKey = "JOURNAL_PRIVATE";
export const JOURNAL_FEATURE = "FEATURE_DK_JOURNAL" as const;

export type JournalDenialCode =
  | "FEATURE_DISABLED"
  | "SESSION_REQUIRED"
  | "SESSION_EXPIRED"
  | "MEMBERSHIP_REQUIRED";

export type JournalGate =
  | { ok: true; customerId: string }
  | { ok: false; status: 401 | 403; code: JournalDenialCode; error: string };

export const JOURNAL_DENIALS: Readonly<Record<JournalDenialCode, { status: 401 | 403; error: string }>> = {
  FEATURE_DISABLED: { status: 403, error: "La bitácora está desactivada por ahora." },
  SESSION_REQUIRED: { status: 401, error: "Inicia sesión para abrir tu bitácora." },
  SESSION_EXPIRED: { status: 401, error: "Tu sesión venció. Vuelve a iniciar sesión para continuar." },
  MEMBERSHIP_REQUIRED: {
    status: 403,
    error: "La bitácora privada es parte de la membresía anual. Actívala para escribir.",
  },
};

/** `true` solo con el flag encendido (parser estricto de `lib/features.ts`). */
export function journalFeatureEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled(JOURNAL_FEATURE, env as Record<string, string | undefined>);
}

function denial(code: JournalDenialCode): JournalGate {
  return { ok: false, ...JOURNAL_DENIALS[code], code };
}

export interface JournalGateDeps {
  featureEnabled?: () => boolean;
  getPrincipal?: () => Promise<{ id: string } | null>;
  getSessionState?: () => Promise<CustomerSessionState>;
  hasEntitlement?: (customerId: string, key: EntitlementKey) => Promise<boolean>;
}

/** Guardia única de la bitácora (leer, escribir, exportar, borrar). */
export async function journalGate(deps: JournalGateDeps = {}): Promise<JournalGate> {
  const activo = deps.featureEnabled ?? (() => journalFeatureEnabled());
  if (!activo()) return denial("FEATURE_DISABLED");

  const getPrincipal = deps.getPrincipal ?? getCustomerPrincipal;
  const customer = await getPrincipal().catch(() => null);
  if (!customer?.id) {
    const getSessionState = deps.getSessionState ?? getCustomerSessionState;
    const state = await getSessionState().catch((): CustomerSessionState => ({ status: "none" }));
    return denial(state.status === "expired" ? "SESSION_EXPIRED" : "SESSION_REQUIRED");
  }

  const hasEntitlement = deps.hasEntitlement ?? canAccess;
  const granted = await hasEntitlement(customer.id, JOURNAL_ENTITLEMENT).catch(() => false);
  if (!granted) return denial("MEMBERSHIP_REQUIRED");

  return { ok: true, customerId: customer.id };
}

/** Vista para la página `/mi-cuenta/bitacora` (servidor). */
export async function journalPageViewer(): Promise<{
  featureOn: boolean;
  customerId: string | null;
  hasAccess: boolean;
}> {
  if (!journalFeatureEnabled()) return { featureOn: false, customerId: null, hasAccess: false };
  const customer = await getCustomerPrincipal().catch(() => null);
  const customerId = customer?.id ?? null;
  const hasAccess = customerId
    ? await canAccess(customerId, JOURNAL_ENTITLEMENT).catch(() => false)
    : false;
  return { featureOn: true, customerId, hasAccess };
}
