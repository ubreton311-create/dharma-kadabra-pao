/**
 * Puertas de acceso a la Academia · Fase lógica PR C.
 *
 * Espejo de `lib/circles/access.ts`: el catálogo (`PUBLISHED`) se puede
 * mirar con el flag encendido (la muestra gratuita existe justo para eso),
 * pero inscribirse y guardar avance exigen sesión. La capacidad
 * `ACADEMIA_ACCESS` solo se pide para cursos de pago: el handler la
 * comprueba después de cargar el curso (un curso gratuito no la necesita).
 */
import { canAccess, type EntitlementKey } from "../entitlements";
import { featureEnabled } from "../features";
import { getCustomerPrincipal } from "../rbac";
import { getCustomerSessionState, type CustomerSessionState } from "../customer-auth";

export const ACADEMIA_ENTITLEMENT: EntitlementKey = "ACADEMIA_ACCESS";
export const ACADEMIA_FEATURE = "FEATURE_DK_ACADEMIA" as const;

export type AcademiaDenialCode =
  | "FEATURE_DISABLED"
  | "SESSION_REQUIRED"
  | "SESSION_EXPIRED"
  | "MEMBERSHIP_REQUIRED";

export type AcademiaGate =
  | { ok: true; customerId: string }
  | { ok: false; status: 401 | 403; code: AcademiaDenialCode; error: string };

export const ACADEMIA_DENIALS: Readonly<Record<AcademiaDenialCode, { status: 401 | 403; error: string }>> = {
  FEATURE_DISABLED: { status: 403, error: "La Academia está desactivada por ahora." },
  SESSION_REQUIRED: { status: 401, error: "Inicia sesión para entrar a la Academia." },
  SESSION_EXPIRED: { status: 401, error: "Tu sesión venció. Vuelve a iniciar sesión para continuar." },
  MEMBERSHIP_REQUIRED: {
    status: 403,
    error: "Este curso es parte de la membresía anual. Actívala para inscribirte.",
  },
};

/** `true` solo con el flag encendido (parser estricto; sin alias `NEXT_PUBLIC_*` nuevos). */
export function academiaFeatureEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled(ACADEMIA_FEATURE, env as Record<string, string | undefined>);
}

function denial(code: AcademiaDenialCode): AcademiaGate {
  return { ok: false, ...ACADEMIA_DENIALS[code], code };
}

export interface AcademiaGateDeps {
  featureEnabled?: () => boolean;
  getPrincipal?: () => Promise<{ id: string } | null>;
  getSessionState?: () => Promise<CustomerSessionState>;
  hasEntitlement?: (customerId: string, key: EntitlementKey) => Promise<boolean>;
}

/** Sesión de alumna (inscripción y avance). El entitlement va por curso. */
export async function academiaSessionGate(deps: AcademiaGateDeps = {}): Promise<AcademiaGate> {
  const activo = deps.featureEnabled ?? (() => academiaFeatureEnabled());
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

/** Vista del catálogo: flag + sesión opcional (para «ya inscrita» y avance). */
export async function academiaCatalogViewer(
  deps: Pick<AcademiaGateDeps, "featureEnabled" | "getPrincipal"> = {},
): Promise<{ ok: true; customerId: string | null } | Extract<AcademiaGate, { ok: false }>> {
  const activo = deps.featureEnabled ?? (() => academiaFeatureEnabled());
  if (!activo()) return denial("FEATURE_DISABLED");
  const getPrincipal = deps.getPrincipal ?? getCustomerPrincipal;
  const customer = await getPrincipal().catch(() => null);
  return { ok: true, customerId: customer?.id ?? null };
}

/** ¿Tiene la capacidad de Academia (membresía vigente o grant manual)? */
export async function tieneAccesoAcademia(customerId: string | null): Promise<boolean> {
  if (!customerId) return false;
  return canAccess(customerId, ACADEMIA_ENTITLEMENT).catch(() => false);
}

/** Vista para la página `/mi-cuenta/academia` (servidor). */
export async function academiaPageViewer(): Promise<{
  featureOn: boolean;
  customerId: string | null;
  hasAcademiaAccess: boolean;
}> {
  if (!academiaFeatureEnabled()) return { featureOn: false, customerId: null, hasAcademiaAccess: false };
  const customer = await getCustomerPrincipal().catch(() => null);
  const customerId = customer?.id ?? null;
  return {
    featureOn: true,
    customerId,
    hasAcademiaAccess: await tieneAccesoAcademia(customerId),
  };
}
