/**
 * Feature flags del programa Comunidad 2027 (Apéndice Operativo §6).
 *
 * Reglas de la casa:
 * 1. **Solo servidor.** Ningún flag de control de acceso usa `NEXT_PUBLIC_`:
 *    si el valor viajara al bundle, cualquiera podría leerlo y la UI dejaría
 *    de ser la única puerta. El cliente recibe el resultado ya decidido por
 *    un Server Component o por un handler de API.
 * 2. **Apagado por defecto, con dos excepciones de producto.** Sin la variable
 *    en el entorno, el flag es `false` — salvo `FEATURE_DK_HOLISTIC_LANDING`
 *    y `FEATURE_DK_OPEN_BETA`, que nacen encendidos (ver sus fichas abajo) y
 *    solo se apagan con `"false"` explícito. Activar una fase es una decisión
 *    del Ingeniero en Vercel, nunca un cambio de código.
 * 3. **Parser estricto.** Solo `true` y `false` (sin distinguir mayúsculas ni
 *    espacios alrededor) se aceptan. Cualquier otro valor (`1`, `si`, `TRUE!`,
 *    vacío) se trata como `false` y se avisa en el log del servidor: un typo no
 *    debe abrir la comunidad por accidente.
 *
 * Flags vigentes:
 * - `FEATURE_DK_MEMBER_PROFILE` (Fase 1): perfil extendido y accesos de
 *   /mi-cuenta. Sustituye a `COMMUNITY_ENABLED`.
 * - `FEATURE_DK_COMMUNITY` (Fase 2): feed privado, comentarios y reacciones.
 * - `FEATURE_DK_MODERATION` (Fase 2): filtro previo, cola de moderación,
 *   reportes y apelaciones. Apagado deja todo el contenido en `PUBLISHED`.
 * - `FEATURE_DK_GROUPS` (Fase 2): grupos de feed (`CommunityGroup`).
 * - `FEATURE_DK_NOTIFICATIONS` (Fase 2): avisos en la plataforma y correos
 *   agrupados una vez al día.
 * - `FEATURE_DK_MEDIA` (Fase 2): subida de imágenes a Vercel Blob.
 * - `FEATURE_DK_ACADEMIA` (Fase 3): cursos y lecciones.
 * - `FEATURE_DK_COZY_RAG` (Fase 3): recuperación sobre conocimiento (PR D la
 *   deja preparada con un stub: sin pgvector verificado no hay búsqueda real).
 * - `FEATURE_DK_COZY_V2` (Fase lógica PR D): Cozy de miembro con
 *   conversaciones persistidas en BD (`/api/cozy/conversations/*`). No toca
 *   el endpoint legacy de tienda `/api/cozy`.
 * - `FEATURE_DK_COZY_MEMORY` (Fase lógica PR D): memoria consentida de Cozy
 *   (activar/listar/crear/editar/borrar/revocar). Apagada por defecto: sin
 *   consentimiento explícito de la clienta no se guarda ni se inyecta nada.
 * - `FEATURE_DK_JOURNAL` (Fase lógica PR C): bitácora privada persistida en
 *   BD (`JournalEntry`) en `/mi-cuenta/bitacora` y `/api/journal/*`. Apagado,
 *   la bitácora sigue en el dispositivo como en la fase visual.
 * - `FEATURE_DK_CIRCLES` (Fase lógica PR B): círculos con datos reales de BD
 *   (`Circle` y familia) en `/mi-cuenta/comunidad/circulos` y `/api/circles/*`.
 *   Apagado, la página muestra el catálogo editorial de la fase visual y las
 *   APIs responden «desactivado».
 * - `FEATURE_DK_HOLISTIC_LANDING` (producto): landing pública de la red social
 *   holística en `/red-holistica` (alias `/conexiones`) y su lista de espera
 *   (`POST /api/waitlist`). **Encendida por defecto**: sin variable responde
 *   200 (así no depende de que la env var exista en cada entorno de Vercel);
 *   solo `"false"` explícito la apaga (404 y sin banda en Home).
 * - `FEATURE_DK_OPEN_BETA` (modo beta): encendido, `canAccess()` concede
 *   `COMMUNITY_ACCESS`, `ACADEMIA_ACCESS`, `COZY_MEMORY` y `JOURNAL_PRIVATE`
 *   a cualquier `Customer` con sesión válida, sin membresía ni grant manual.
 *   No toca Stripe, RBAC ni la moderación de staff. **Activa por defecto**
 *   (postura beta de prueba sin pagos): solo `"false"` explícito la apaga y
 *   vuelve al régimen de membresía/grants. Ojo: concede capacidades, pero
 *   cada superficie sigue pidiendo su propio flag (`FEATURE_DK_COMMUNITY`,
 *   `FEATURE_DK_CIRCLES`, `FEATURE_DK_ACADEMIA`, `FEATURE_DK_JOURNAL`,
 *   `FEATURE_DK_COZY_V2`/`FEATURE_DK_COZY_MEMORY`).
 *
 * Nombres retirados: `NEXT_PUBLIC_COMMUNITY_ENABLED`,
 * `NEXT_PUBLIC_FEATURE_DK_COMMUNITY`, `NEXT_PUBLIC_ACADEMIA_ENABLED` y
 * `NEXT_PUBLIC_COZY_RAG_ENABLED`. Se siguen leyendo como *alias de
 * compatibilidad* (ver `LEGACY_FLAGS`) para no apagar la Fase 1 ya desplegada
 * durante el cambio, y se eliminarán cuando Vercel use los nombres nuevos.
 */

export type FeatureKey =
  | "FEATURE_DK_MEMBER_PROFILE"
  | "FEATURE_DK_COMMUNITY"
  | "FEATURE_DK_MODERATION"
  | "FEATURE_DK_GROUPS"
  | "FEATURE_DK_NOTIFICATIONS"
  | "FEATURE_DK_MEDIA"
  | "FEATURE_DK_ACADEMIA"
  | "FEATURE_DK_COZY_RAG"
  | "FEATURE_DK_COZY_V2"
  | "FEATURE_DK_COZY_MEMORY"
  | "FEATURE_DK_CIRCLES"
  | "FEATURE_DK_JOURNAL"
  | "FEATURE_DK_HOLISTIC_LANDING"
  | "FEATURE_DK_OPEN_BETA";

/** Todos los flags conocidos, en el orden en que se documentan. */
export const FEATURE_KEYS: readonly FeatureKey[] = [
  "FEATURE_DK_MEMBER_PROFILE",
  "FEATURE_DK_COMMUNITY",
  "FEATURE_DK_MODERATION",
  "FEATURE_DK_GROUPS",
  "FEATURE_DK_NOTIFICATIONS",
  "FEATURE_DK_MEDIA",
  "FEATURE_DK_ACADEMIA",
  "FEATURE_DK_COZY_RAG",
  "FEATURE_DK_COZY_V2",
  "FEATURE_DK_COZY_MEMORY",
  "FEATURE_DK_CIRCLES",
  "FEATURE_DK_JOURNAL",
  "FEATURE_DK_HOLISTIC_LANDING",
  "FEATURE_DK_OPEN_BETA",
] as const;

/**
 * Valor por defecto de cada flag: apagado, EXCEPTO la landing holística y la
 * beta abierta, que nacen encendidas por decisión de producto (reunión/demo
 * sin depender de que la env var exista en Production). Ambas se apagan solo
 * con `"false"` explícito; un valor inválido cae a este default.
 */
const DEFAULT_ON: ReadonlySet<FeatureKey> = new Set(["FEATURE_DK_HOLISTIC_LANDING", "FEATURE_DK_OPEN_BETA"]);

export const FEATURE_DEFAULTS: Readonly<Record<FeatureKey, boolean>> = Object.freeze(
  Object.fromEntries(FEATURE_KEYS.map((key) => [key, DEFAULT_ON.has(key)])) as Record<FeatureKey, boolean>,
);

/**
 * Alias heredados. `true` significa «esta variable antigua enciende el flag».
 * Solo cuentan si la variable nueva no existe, y se leen una sola vez al
 * arrancar el proceso: no se consultan desde el navegador.
 */
const LEGACY_FLAGS: Readonly<Partial<Record<FeatureKey, readonly string[]>>> = Object.freeze({
  FEATURE_DK_MEMBER_PROFILE: ["NEXT_PUBLIC_COMMUNITY_ENABLED"],
  FEATURE_DK_COMMUNITY: ["NEXT_PUBLIC_FEATURE_DK_COMMUNITY"],
  FEATURE_DK_ACADEMIA: ["NEXT_PUBLIC_ACADEMIA_ENABLED"],
  FEATURE_DK_COZY_RAG: ["NEXT_PUBLIC_COZY_RAG_ENABLED"],
});

export type FeatureEnv = Record<string, string | undefined>;

const warned = new Set<string>();

/**
 * Parser estricto: `true`/`false` (recortando espacios, sin importar
 * mayúsculas). Cualquier otra cosa es `false` y deja un aviso en el log.
 */
export function parseFeatureFlag(raw: string | null | undefined, name = "flag"): boolean {
  if (raw === undefined || raw === null) return false;
  const value = String(raw).trim().toLowerCase();
  if (value === "true") return true;
  if (value === "false") return false;
  if (value !== "" && !warned.has(`${name}=${value}`)) {
    warned.add(`${name}=${value}`);
    console.warn(
      `[features] Valor inválido para ${name}: "${raw}". Solo se aceptan "true" o "false"; se asume false.`,
    );
  }
  return false;
}

/** `true` si el proceso corre en el navegador (donde ya no se leen flags). */
function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/**
 * Lee un flag del entorno del servidor. En el navegador siempre devuelve
 * `false`: un flag de acceso no debe poder resolverse desde el cliente, y la
 * UI ya recibe el valor calculado en el servidor.
 */
export function readFeatureFlag(
  key: FeatureKey,
  env: FeatureEnv = process.env as FeatureEnv,
): boolean {
  if (isBrowser()) return false;

  const own = env[key];
  if (own !== undefined && own.trim() !== "") {
    const normalized = own.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
    // Valor inválido: avisa (parseFeatureFlag) y cae al default del flag
    // (true para la landing holística y la beta abierta; false para el resto).
    parseFeatureFlag(own, key);
    return FEATURE_DEFAULTS[key] ?? false;
  }

  for (const legacy of LEGACY_FLAGS[key] ?? []) {
    const raw = env[legacy];
    if (raw !== undefined && raw.trim() !== "") {
      // Los alias antiguos usaban "1"/"0"; se aceptan ambos formatos aquí para
      // no apagar lo que ya está en producción.
      const normalized = raw.trim().toLowerCase();
      return normalized === "1" || normalized === "true";
    }
  }

  return FEATURE_DEFAULTS[key] ?? false;
}

/** Lectura dinámica por nombre, útil para paneles y pruebas. */
export function featureEnabled(
  key: FeatureKey,
  env: FeatureEnv = process.env as FeatureEnv,
): boolean {
  return readFeatureFlag(key, env);
}

/** Mapa completo resuelto para el entorno actual. */
function resolveFeatures(env: FeatureEnv): Readonly<Record<FeatureKey, boolean>> {
  return Object.freeze(
    Object.fromEntries(FEATURE_KEYS.map((key) => [key, readFeatureFlag(key, env)])) as Record<
      FeatureKey,
      boolean
    >,
  );
}

/**
 * Valor efectivo de cada flag en el servidor. Se calcula al cargar el módulo:
 * cambiar una variable exige reiniciar el proceso (Vercel lo hace en cada
 * despliegue). Incluye alias heredados solo para no romper la Fase 1.
 */
export const FEATURES = resolveFeatures(process.env as FeatureEnv);

/** Nombres de los flags encendidos (para el panel de diagnóstico). */
export function enabledFeatureKeys(env: FeatureEnv = process.env as FeatureEnv): FeatureKey[] {
  return FEATURE_KEYS.filter((key) => readFeatureFlag(key, env));
}

/** ¿Hay algún flag de comunidad encendido? */
export function anyCommunityFeatureEnabled(env: FeatureEnv = process.env as FeatureEnv): boolean {
  return (
    featureEnabled("FEATURE_DK_MEMBER_PROFILE", env) || featureEnabled("FEATURE_DK_COMMUNITY", env)
  );
}
