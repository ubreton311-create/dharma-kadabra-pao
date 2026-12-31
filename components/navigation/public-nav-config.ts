/**
 * Configuración única de la navegación pública · especificación 2027 §2/§6.1.
 *
 * Módulo **puro** (sin React, sin router): la única fuente de verdad del orden
 * y los destinos de la barra pública. `components/dk/site-header.tsx` la
 * consume para el escritorio y la barra inferior móvil, y un futuro rediseño
 * (GPT/CLAUDE) puede enchufarse aquí sin buscar a ciegas.
 *
 * Reglas de la casa:
 * - «Red Holística» va **inmediatamente después de «Inicio»** (spec §2.2).
 *   Su visibilidad la decide el flag `FEATURE_DK_HOLISTIC_LANDING`
 *   (encendido por defecto), evaluado SOLO en servidor:
 *   `components/dk/auto-site-header.tsx` pasa la prop ya decidida.
 * - Los destinos existentes no cambian. Runas solo apunta a rutas autorizadas
 *   (spec §2.5): jamás crear rutas rúnicas bajo `/registros-akashicos`.
 * - Ocultar enlaces no es seguridad: el backend valida cada ruta y acción.
 */

/** Nombres de icono que dibuja `DkIcon` (en `site-header.tsx`). */
export type DkIconName =
  | "cart"
  | "user"
  | "search"
  | "menu"
  | "home"
  | "calendar"
  | "spark"
  | "akashicos"
  | "runas"
  | "equipo"
  | "panel"
  | "tienda"
  | "red";

export type PublicNavItem = {
  href: string;
  label: string;
  /** Etiqueta compacta para la barra inferior en móvil/tablet. */
  short: string;
  icon: DkIconName;
  /** Solo visible con sesión de equipo (staff). */
  staff?: boolean;
  /** Desactiva el prefetch del router para no servir caché vieja al navegar. */
  prefetch?: boolean;
  /** Solo visible cuando `FEATURE_DK_HOLISTIC_LANDING` está encendido. */
  holistic?: boolean;
  /** Activo solo con coincidencia exacta (Inicio). */
  exact?: boolean;
};

/** Destinos autorizados para enlaces «Runas» (spec §2.5). */
export const allowedRunesPaths = ["/lecturas/runas", "/servicios/runas"] as const;

/**
 * Orden obligatorio de la barra pública (spec §2.2):
 * Logo | Inicio | Red Holística | Registros Akáshicos | Runas | Planes |
 * Agenda | Equipo | (Panel, solo equipo) | Tienda | Bolsa | Mi Cuenta.
 */
export const publicNavItems: readonly PublicNavItem[] = [
  { href: "/", label: "Inicio", short: "Inicio", icon: "home", exact: true },
  { href: "/red-holistica", label: "Red Holística", short: "Red Holística", icon: "red", holistic: true },
  {
    href: "/lecturas/akashicos",
    label: "REGISTROS AKÁSHICOS",
    short: "REGISTROS AKÁSHICOS",
    icon: "akashicos",
    // El router del cliente debe pedir la landing al servidor; si la prefetcha,
    // al navegar desde Home sirve la versión anterior (Router Cache).
    prefetch: false,
  },
  { href: "/lecturas/runas", label: "Runas", short: "Runas", icon: "runas" },
  { href: "/planes", label: "Planes", short: "Planes", icon: "spark" },
  { href: "/agenda", label: "Agenda", short: "Agenda", icon: "calendar" },
  { href: "/equipo", label: "Equipo", short: "Equipo", icon: "equipo" },
  { href: "/dashboard", label: "Panel", short: "Panel", icon: "panel", staff: true },
  { href: "/tienda", label: "Tienda", short: "Tienda", icon: "tienda" },
] as const;
