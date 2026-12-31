/**
 * Navegación del espacio de miembro · Dharma Kadabra 2027.
 *
 * Una sola lista para el `MemberShell` de `/mi-cuenta` y para el hub. Este
 * módulo es **puro** (sin React, sin `next/navigation`) para poder probarlo
 * con `node --test` y para que el servidor y el cliente decidan lo mismo.
 *
 * Reglas de la casa:
 * - La navegación es de presentación. Ningún enlace de aquí autoriza nada:
 *   cada página vuelve a comprobar la sesión de `Customer` en el servidor.
 * - El orden es el del recorrido de una persona al entrar: primero su casa,
 *   luego el círculo, después las prácticas y al final lo privado.
 * - `Círculos` vive dentro de la comunidad (`/mi-cuenta/comunidad/circulos`)
 *   porque en Fase 3 los círculos serán grupos del feed. La sección activa se
 *   resuelve por **prefijo más largo**, así que Círculos gana sobre Comunidad.
 */

export type MemberSectionId =
  | "inicio"
  | "red-holistica"
  | "conversaciones"
  | "comunidad"
  | "circulos"
  | "cozy"
  | "academia"
  | "bitacora"
  | "notificaciones"
  | "privacidad";

/** Nombre del icono lucide que usa el shell (se resuelve en el cliente). */
export type MemberNavIcon =
  | "home"
  | "compass"
  | "messages"
  | "users"
  | "moon"
  | "sparkles"
  | "book"
  | "pen"
  | "bell"
  | "shield";

export interface MemberNavItem {
  id: MemberSectionId;
  label: string;
  href: string;
  /** Frase corta: se usa como `title`, en el hub y en el `aria-label`. */
  description: string;
  icon: MemberNavIcon;
  /** El aviso sin leer se pinta junto a la etiqueta. */
  badge?: "notifications";
}

export const MEMBER_HOME_PATH = "/mi-cuenta";

/**
 * Las ocho puertas del espacio de miembro. El orden importa: define el menú
 * lateral en escritorio y el carril desplazable en móvil.
 */
export const MEMBER_NAV: readonly MemberNavItem[] = [
  {
    id: "inicio",
    label: "Inicio",
    href: MEMBER_HOME_PATH,
    description: "Tu resumen: membresía, próxima sesión y accesos.",
    icon: "home",
  },
  {
    id: "red-holistica",
    label: "Red Holística",
    href: "/red-holistica",
    description: "Conexiones conscientes, casas y experiencias por intención.",
    icon: "compass",
  },
  {
    id: "conversaciones",
    label: "Conversaciones conscientes",
    href: "/mi-cuenta/conversaciones",
    description: "Tu bandeja y chat privado tras un Match consciente.",
    icon: "messages",
  },
  {
    id: "comunidad",
    label: "Comunidad",
    href: "/mi-cuenta/comunidad",
    description: "El feed privado, los grupos y las conversaciones.",
    icon: "users",
  },
  {
    id: "circulos",
    label: "Círculos",
    href: "/mi-cuenta/comunidad/circulos",
    description: "Encuentros por tema, con su próxima sesión.",
    icon: "moon",
  },
  {
    id: "cozy",
    label: "Cozy",
    href: "/mi-cuenta/cozy",
    description: "Conversar con Cozy y decidir qué recuerda.",
    icon: "sparkles",
  },
  {
    id: "academia",
    label: "Academia",
    href: "/mi-cuenta/academia",
    description: "Cursos cortos, lecciones y tu avance.",
    icon: "book",
  },
  {
    id: "bitacora",
    label: "Bitácora",
    href: "/mi-cuenta/bitacora",
    description: "Tu cuaderno de prácticas e intenciones.",
    icon: "pen",
  },
  {
    id: "notificaciones",
    label: "Notificaciones",
    href: "/mi-cuenta/notificaciones",
    description: "Respuestas, menciones y avisos del círculo.",
    icon: "bell",
    badge: "notifications",
  },
  {
    id: "privacidad",
    label: "Privacidad",
    href: "/mi-cuenta/privacidad",
    description: "Qué compartes, qué guarda Cozy y cómo lo borras.",
    icon: "shield",
  },
] as const;

const MEMBER_NAV_BY_ID = new Map<MemberSectionId, MemberNavItem>(
  MEMBER_NAV.map((item) => [item.id, item]),
);

export function memberNavItem(id: MemberSectionId): MemberNavItem {
  const item = MEMBER_NAV_BY_ID.get(id);
  if (!item) throw new Error(`[member] Sección desconocida: ${id}`);
  return item;
}

/** Normaliza una ruta: sin query, sin hash y sin barra final (salvo la raíz). */
function normalizePath(pathname: string): string {
  const clean = (pathname || "").split("?")[0].split("#")[0];
  if (!clean) return "/";
  if (clean.length > 1 && clean.endsWith("/")) return clean.replace(/\/+$/, "");
  return clean;
}

/** ¿La ruta cae dentro de la sección? (prefijo con frontera de segmento) */
export function pathMatchesSection(pathname: string, href: string): boolean {
  const path = normalizePath(pathname);
  const base = normalizePath(href);
  if (base === "/") return path === "/";
  return path === base || path.startsWith(`${base}/`);
}

/**
 * Sección activa para una ruta. Empate imposible por diseño, pero se resuelve
 * con el prefijo más largo para que `/mi-cuenta/comunidad/circulos` no se
 * quede en `comunidad`.
 */
export function memberSectionFor(pathname: string): MemberSectionId {
  const path = normalizePath(pathname);
  let best: MemberNavItem | null = null;
  for (const item of MEMBER_NAV) {
    if (!pathMatchesSection(path, item.href)) continue;
    if (!best || item.href.length > best.href.length) best = item;
  }
  return best?.id ?? "inicio";
}

/** ¿Debe pintarse esta entrada como la actual? */
export function isMemberSectionActive(pathname: string, id: MemberSectionId): boolean {
  return memberSectionFor(pathname) === id;
}

/**
 * Migas del espacio de miembro: "Inicio → Sección". En la propia portada solo
 * queda "Inicio" para no repetir el título de la página.
 */
export function memberBreadcrumb(pathname: string): MemberNavItem[] {
  const section = memberSectionFor(pathname);
  if (section === "inicio") return [memberNavItem("inicio")];
  return [memberNavItem("inicio"), memberNavItem(section)];
}
