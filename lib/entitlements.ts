/**
 * Entitlements · Fase 1 del programa Comunidad 2027.
 *
 * Una capacidad (`Entitlement.key`) se concede por plan: la tabla
 * `PlanEntitlement` mapea `Membership.plan` → claves. La regla es estricta:
 *
 * - Sin membresía, o con la membresía `PENDING`/`CANCELED`, no hay nada.
 * - Una membresía `ACTIVE` cuyo `endsAt` ya pasó está vencida («EXPIRED» es
 *   un estado calculado, no se guarda — ver `membershipState`), y tampoco
 *   concede nada.
 * - Solo una membresía vigente (`membershipState(...) === "ACTIVE"`) abre
 *   las claves mapeadas para su plan.
 * - Fase lógica PR A: además, una `EntitlementGrant` manual vigente (alta
 *   del dashboard, sin Stripe) abre su clave aunque no haya membresía.
 * - Modo beta abierta (`FEATURE_DK_OPEN_BETA`): encendido, TODAS las claves
 *   del catálogo se conceden a cualquier `Customer` con sesión válida (las
 *   puertas validan la sesión antes de llamar aquí), sin membresía ni grant.
 *   Es un interruptor de entorno, no una fila: al apagarlo se vuelve al
 *   comportamiento anterior sin tocar datos. Nunca aplica a roles de staff:
 *   la moderación (`ADMIN`/moderadora) vive en RBAC, no en este catálogo.
 *
 * Este módulo es una utilidad de servidor: se llama desde route handlers y
 * server components. No reemplaza el middleware ni el RBAC existentes.
 * Ante un fallo de base de datos se cierra en falso (sin capacidades),
 * igual que la página de cuenta trata la membresía ilegible.
 */
import { MEMBERSHIP, membershipState } from "./data/membership";
import { featureEnabled } from "./features";
import { prisma } from "./prisma";

/** Claves iniciales del catálogo. Sin free tier por ahora: eso es fase 2. */
export const ENTITLEMENT_KEYS = [
  "COMMUNITY_ACCESS",
  "ACADEMIA_ACCESS",
  "COZY_MEMORY",
  "JOURNAL_PRIVATE",
] as const;

export type EntitlementKey = (typeof ENTITLEMENT_KEYS)[number];

/** Etiquetas legibles para el dashboard (los formularios no muestran claves crudas). */
export const ENTITLEMENT_LABELS: Record<EntitlementKey, string> = {
  COMMUNITY_ACCESS: "Comunidad",
  ACADEMIA_ACCESS: "Academia",
  COZY_MEMORY: "Memoria de Cozy",
  JOURNAL_PRIVATE: "Bitácora privada",
};

const ENTITLEMENT_KEY_SET: ReadonlySet<string> = new Set(ENTITLEMENT_KEYS);

/** Flag server-side del modo beta abierta (default false; parser estricto). */
export const OPEN_BETA_FEATURE = "FEATURE_DK_OPEN_BETA" as const;

/** `true` solo si `FEATURE_DK_OPEN_BETA=true` en el entorno del servidor. */
export function openBetaEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return featureEnabled(OPEN_BETA_FEATURE, env as Record<string, string | undefined>);
}

/** Catálogo que siembra `seedEntitlementCatalog` (tabla `Entitlement`). */
export const ENTITLEMENT_CATALOG: ReadonlyArray<{ key: EntitlementKey; description: string }> = [
  { key: "COMMUNITY_ACCESS", description: "Acceso a la comunidad privada de Dharma Kadabra" },
  { key: "ACADEMIA_ACCESS", description: "Acceso a la Academia: cursos y lecciones" },
  { key: "COZY_MEMORY", description: "Memoria extendida de Cozy entre conversaciones" },
  { key: "JOURNAL_PRIVATE", description: "Diario privado de la clienta" },
];

/**
 * Mapeo plan → capacidades que debe contener `PlanEntitlement` al sembrar.
 *
 * Hoy el plan guardado en `Membership.plan` es `MEMBERSHIP.id`
 * ("camino-completo"); el blueprint nombra el plan anual como "TITAN_ANUAL".
 * Se siembran ambos para que los dos nombres abran lo mismo y un renombre
 * futuro no deje a las clientas sin acceso. La lectura nunca usa esta
 * constante: manda la tabla `PlanEntitlement` en la base.
 */
export const PLAN_ENTITLEMENT_SEED: Readonly<Record<string, ReadonlyArray<EntitlementKey>>> = {
  [MEMBERSHIP.id]: ENTITLEMENT_KEYS,
  TITAN_ANUAL: ENTITLEMENT_KEYS,
};

/**
 * Siembra idempotente del catálogo (`Entitlement`) y del mapeo por plan
 * (`PlanEntitlement`). La corre el operador tras `npm run db:push` con
 * `npm run seed:entitlements`; nunca se ejecuta sola en una petición.
 */
export async function seedEntitlementCatalog(db = prisma) {
  for (const item of ENTITLEMENT_CATALOG) {
    await db.entitlement.upsert({
      where: { key: item.key },
      create: { key: item.key, description: item.description },
      update: { description: item.description },
    });
  }
  for (const [planKey, keys] of Object.entries(PLAN_ENTITLEMENT_SEED)) {
    for (const entitlementKey of keys) {
      await db.planEntitlement.upsert({
        where: { planKey_entitlementKey: { planKey, entitlementKey } },
        create: { planKey, entitlementKey },
        update: {},
      });
    }
  }
}

/**
 * Capacidades vigentes de una clienta (`Customer.id`, la misma identidad
 * que usa `Membership`), en el orden del catálogo. Devuelve `[]` si no
 * tiene membresía vigente o si su plan no mapea ninguna clave.
 */
/** Grant manual mínimo que necesita el cálculo de vigencia. */
export type GrantVigencia = {
  entitlementKey: string;
  startsAt: Date;
  endsAt: Date | null;
  revokedAt: Date | null;
};

/** Un grant cuenta si no está revocado y estamos dentro de su ventana. */
export function grantVigente(grant: GrantVigencia, now: Date = new Date()): boolean {
  if (grant.revokedAt) return false;
  if (grant.startsAt > now) return false;
  if (grant.endsAt && grant.endsAt <= now) return false;
  return ENTITLEMENT_KEY_SET.has(grant.entitlementKey as EntitlementKey);
}

/**
 * Capacidades vigentes desde tres fuentes ya leídas: planes activos de la
 * membresía, el mapeo plan→claves, y los grants manuales. Función pura (sin
 * BD) para poder probar la unión plan ∪ grants sin base de datos.
 */
export function clavesVigentes(
  entrada: {
    planesActivos: readonly string[];
    clavesPorPlan: Readonly<Record<string, readonly string[]>>;
    grants: readonly GrantVigencia[];
  },
  now: Date = new Date(),
): EntitlementKey[] {
  const granted = new Set<string>();
  for (const plan of entrada.planesActivos) {
    for (const clave of entrada.clavesPorPlan[plan] ?? []) granted.add(clave);
  }
  for (const grant of entrada.grants) {
    if (grantVigente(grant, now)) granted.add(grant.entitlementKey);
  }
  return ENTITLEMENT_KEYS.filter((key) => granted.has(key));
}

export async function listEntitlements(
  customerId: string,
  now: Date = new Date(),
): Promise<EntitlementKey[]> {
  if (!customerId) return [];

  // Beta abierta: quien llega aquí trae sesión de Customer ya validada por la
  // puerta (comunidad/academia/bitácora/Cozy resuelven la sesión antes). Sin
  // membresía ni grants, el catálogo completo se concede mientras dure el
  // flag; con el flag apagado esta rama no existe y manda la lectura real.
  if (openBetaEnabled()) return [...ENTITLEMENT_KEYS];

  let granted: string[];
  try {
    const memberships = await prisma.membership.findMany({
      where: { customerId, status: "ACTIVE" },
      select: { plan: true, status: true, endsAt: true },
    });
    const activePlans = [
      ...new Set(
        memberships
          .filter((membership) => membershipState(membership, now) === "ACTIVE")
          .map((membership) => membership.plan),
      ),
    ];

    const rows =
      activePlans.length > 0
        ? await prisma.planEntitlement.findMany({
            where: { planKey: { in: activePlans } },
            select: { planKey: true, entitlementKey: true },
          })
        : [];
    const clavesPorPlan: Record<string, string[]> = {};
    for (const row of rows) {
      (clavesPorPlan[row.planKey] ??= []).push(row.entitlementKey);
    }

    // Grants manuales (PR A). Si la tabla aún no existe (despliegue antes que
    // `db push`), se ignora esta fuente sin tumbar lo que da el plan.
    let grants: GrantVigencia[] = [];
    try {
      grants = await prisma.entitlementGrant.findMany({
        where: { customerId, revokedAt: null },
        select: { entitlementKey: true, startsAt: true, endsAt: true, revokedAt: true },
      });
    } catch (errorGrants) {
      console.warn("[entitlements] Grants manuales no legibles (¿falta db push?):", errorGrants);
    }

    granted = clavesVigentes({ planesActivos: activePlans, clavesPorPlan, grants }, now);
  } catch (error) {
    console.error("[entitlements] No se pudieron leer las capacidades:", error);
    return [];
  }

  const grantedSet = new Set(granted);
  return ENTITLEMENT_KEYS.filter((key) => grantedSet.has(key));
}

/** `true` solo si la clienta tiene membresía vigente con la clave mapeada. */
export async function canAccess(
  customerId: string,
  entitlementKey: EntitlementKey,
  now: Date = new Date(),
): Promise<boolean> {
  if (!customerId || !ENTITLEMENT_KEY_SET.has(entitlementKey)) return false;
  return (await listEntitlements(customerId, now)).includes(entitlementKey);
}
