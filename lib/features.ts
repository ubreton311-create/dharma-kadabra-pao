/**
 * Feature flags del programa Comunidad 2027.
 *
 * Todos nacen apagados (sin la variable en el entorno): activar uno es una
 * decisión del Ingeniero en Vercel, nunca un cambio de código. Se leen con
 * `NEXT_PUBLIC_` para que el cliente y el servidor vean el mismo valor.
 *
 * - `COMMUNITY_ENABLED` (Fase 1): perfil extendido y accesos de /mi-cuenta.
 * - `FEATURE_DK_COMMUNITY` (Fase 2): feed privado, grupos, comentarios,
 *   reacciones y moderación. Es un interruptor aparte para poder publicar la
 *   Fase 1 sin abrir el feed.
 */
export const FEATURES = {
  COMMUNITY_ENABLED: process.env.NEXT_PUBLIC_COMMUNITY_ENABLED === "1",
  FEATURE_DK_COMMUNITY: process.env.NEXT_PUBLIC_FEATURE_DK_COMMUNITY === "1",
  ACADEMIA_ENABLED: process.env.NEXT_PUBLIC_ACADEMIA_ENABLED === "1",
  COZY_RAG_ENABLED: process.env.NEXT_PUBLIC_COZY_RAG_ENABLED === "1",
} as const;
