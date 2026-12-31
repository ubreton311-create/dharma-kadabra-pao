/**
 * Dharma Kadabra · Configuración tipada de la navegación del Dashboard.
 *
 * Única fuente de verdad para el menú lateral. Cada entrada declara su ruta,
 * icono y, opcionalmente, `roles` (una restricción *de presentación* extra).
 *
 * La autorización real NUNCA depende de este archivo: el `middleware.ts` y
 * `lib/rbac-config.ts` deciden qué rutas puede abrir cada rol, y las rutas de
 * API validan la sesión en el servidor. Aquí solo curamos qué se muestra.
 */
import {
  AudioLines,
  BadgeCheck,
  BarChart3,
  BookOpen,
  CalendarDays,
  Compass,
  Cpu,
  CreditCard,
  Crown,
  GraduationCap,
  MessagesSquare,
  Film,
  Flame,
  Headphones,
  LayoutDashboard,
  Megaphone,
  MoonStar,
  Package,
  Palette,
  Settings,
  Share2,
  ShoppingCart,
  UserRound,
  Users,
  Video,
  Wallet,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { DASHBOARD_HOME_BY_ROLE, ROLE_PERMISSIONS, type Role } from "./rbac-config";

export { DASHBOARD_HOME_BY_ROLE };

export interface NavItem {
  /** Etiqueta visible en el menú. */
  label: string;
  /** Ruta del App Router. */
  href: string;
  icon: LucideIcon;
  /** Descripción breve usada en el topbar / tooltips. */
  description?: string;
  /** Etiqueta corta adicional (p. ej. contador o estado). */
  badge?: string;
  /** Restricción de presentación: si se define, solo estos roles lo ven. */
  roles?: Role[];
  /** Enlace público dentro del mismo sitio: no pasa por el RBAC del dashboard. */
  public?: boolean;
  /** Solo visible cuando `FEATURE_DK_HOLISTIC_LANDING` está encendido. */
  holistic?: boolean;
  /** Rutas internas adicionales que activan esta entrada (p. ej. el panel). */
  matchPaths?: readonly string[];
  /** Anclas del hub público o subaccesos, plegadas bajo la entrada principal. */
  anchors?: readonly { label: string; href: string; internal?: boolean }[];
}

export interface NavGroup {
  /** Título de la sección en la barra lateral. */
  title: string;
  items: NavItem[];
}

/**
 * Menú maestro. El orden de los grupos y de las entradas define la jerarquía
 * visual de la barra lateral.
 *
 * IMPORTANTE · Separación tienda / dashboard: el menú interno NO expone la
 * tienda pública. El staff opera únicamente con el «Punto de Venta» (POS) y
 * el «Inventario»; la tienda pública vive en `/tienda` y se enlaza desde la
 * web, no desde aquí.
 */
export const DASHBOARD_NAVIGATION: NavGroup[] = [
  {
    // PR 4 · Orden obligatorio: Inicio → Red Holística (junto a Inicio) →
    // Comunidad → Academia → Membresías → Reportes.
    title: "Principal",
    items: [
      {
        label: "Inicio",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "KPIs, accesos rápidos y actividad del día.",
        roles: ["ADMIN", "ENGINEER"],
      },
      {
        label: "Red Holística",
        href: "/red-holistica",
        icon: Compass,
        description: "Conexiones conscientes por intención · América al mundo.",
        public: true,
        holistic: true,
        matchPaths: ["/dashboard/red-holistica"],
        anchors: [
          { label: "Operación Red Holística", href: "/dashboard/red-holistica", internal: true },
          { label: "Nodos / Ciudades", href: "/dashboard/red-holistica?tab=nodos", internal: true },
          { label: "Casas", href: "/dashboard/red-holistica?tab=casas", internal: true },
          { label: "Experiencias", href: "/dashboard/red-holistica?tab=experiencias", internal: true },
          { label: "Solicitudes", href: "/dashboard/red-holistica?tab=solicitudes", internal: true },
          { label: "Reservas", href: "/dashboard/red-holistica?tab=reservas", internal: true },
          { label: "Match / Perfiles", href: "/dashboard/red-holistica?tab=match", internal: true },
          { label: "Conversaciones / Seguridad", href: "/dashboard/red-holistica?tab=seguridad", internal: true },
          { label: "Ver /red-holistica (público)", href: "/red-holistica" },
          { label: "Match consciente", href: "/red-holistica#como-funciona" },
          { label: "Ciudades", href: "/red-holistica#ciudades" },
          { label: "Casas y Experiencias", href: "/red-holistica#casas" },
          { label: "Profesionales", href: "/red-holistica#profesionales" },
          { label: "Constelación", href: "/red-holistica#constelacion" },
          { label: "Cozy Comunidad", href: "/red-holistica#cozy" },
        ],
      },
      {
        label: "Comunidad",
        href: "/dashboard/comunidad",
        icon: MessagesSquare,
        description: "Cola de moderación, apelaciones, invitaciones y lista de espera.",
        roles: ["ADMIN"],
      },
      {
        label: "Academia",
        href: "/dashboard/academia",
        icon: GraduationCap,
        description: "Cursos, lecciones y estado de publicación.",
        roles: ["ADMIN"],
      },
      {
        label: "Membresías",
        href: "/dashboard/membresias",
        icon: Crown,
        description: "Altas manuales, vigencia y renovaciones.",
        roles: ["ADMIN"],
      },
      {
        label: "Reportes",
        href: "/dashboard/reportes",
        icon: BarChart3,
        description: "Números del negocio y de la comunidad en un solo panel.",
        roles: ["ADMIN"],
      },
    ],
  },
  {
    title: "Operación",
    items: [
      {
        label: "Punto de Venta",
        href: "/dashboard/pos",
        icon: ShoppingCart,
        description: "Terminal de cobro y catálogo de piezas.",
      },
      {
        label: "Inventario",
        href: "/dashboard/inventario",
        icon: Package,
        description: "Stock, plantillas, venta rápida y video IA.",
        roles: ["ADMIN"],
      },
      {
        label: "Agenda",
        href: "/dashboard/agenda",
        icon: CalendarDays,
        description: "Citas, disponibilidad y recordatorios.",
      },
      {
        label: "Marketing",
        href: "/dashboard/marketing",
        icon: Megaphone,
        description: "Inventario, visibilidad y KPIs de la tienda.",
        roles: ["ADMIN", "MARKETING"],
      },
      {
        label: "Eventos",
        href: "/dashboard/eventos",
        icon: MoonStar,
        description: "Calendario lunar y encuentros especiales.",
      },
      {
        label: "Colaboradores",
        href: "/dashboard/colaboradores",
        icon: Users,
        description: "Equipo, especialidades y guías.",
      },
    ],
  },
  {
    title: "Contenido",
    items: [
      {
        label: "Redes Sociales",
        href: "/dashboard/redes",
        icon: Share2,
        description: "Publicaciones y calendario editorial.",
      },
      {
        label: "Audios",
        href: "/dashboard/audio",
        icon: AudioLines,
        description: "Meditaciones y pistas de audio.",
      },
      {
        label: "Video",
        href: "/dashboard/video",
        icon: Video,
        description: "Recursos visuales y clases grabadas.",
      },
      {
        label: "Tour de marca",
        href: "/dashboard/tour",
        icon: Film,
        description: "Video inmersivo y capítulos del Hero.",
        roles: ["ADMIN", "ENGINEER"],
      },
      {
        label: "Diseño base",
        href: "/dashboard/diseno",
        icon: Palette,
        description: "Identidad visual del negocio.",
      },
    ],
  },
  {
    title: "Finanzas",
    items: [
      {
        label: "Finanzas",
        href: "/dashboard/ventas",
        icon: Wallet,
        description: "Transacciones, importes y conciliación.",
        roles: ["ADMIN"],
      },
      {
        label: "Pasarela de Pagos",
        href: "/dashboard/pagos",
        icon: CreditCard,
        description: "Métodos de cobro y actividad de pagos.",
        roles: ["ADMIN"],
      },
      {
        label: "Planes",
        href: "/dashboard/planes",
        icon: BadgeCheck,
        description: "Membresías solicitadas, activas y precios publicados.",
        roles: ["ADMIN"],
      },
      {
        label: "Runas",
        href: "/dashboard/runas",
        icon: BookOpen,
        description: "Programa de recompensas para clientes.",
        roles: ["ADMIN"],
      },
    ],
  },
  {
    title: "Administración",
    items: [
      {
        label: "Ingeniería",
        href: "/dashboard/ingenieria",
        icon: Cpu,
        description: "Salud del sistema, variables y modo mantenimiento.",
        roles: ["ADMIN", "ENGINEER"],
      },
      {
        label: "Panel administrativo",
        href: "/dashboard/admin",
        icon: Settings,
        description: "KPIs, usuarios y roles del negocio.",
      },
      {
        label: "Información general",
        href: "/dashboard/info",
        icon: Headphones,
        description: "Datos de contacto y marca.",
      },
    ],
  },
  {
    title: "Agentes IA",
    items: [
      {
        label: "Cozy (Chatbot)",
        href: "/dashboard/cozy",
        icon: Flame,
        description: "Asistente espiritual del sitio.",
      },
      {
        label: "Agente de Ventas",
        href: "/dashboard/agente-ventas",
        icon: WandSparkles,
        description: "Prospectos y seguimiento comercial.",
      },
      {
        label: "Agente de Marketing",
        href: "/dashboard/agente-marketing",
        icon: Megaphone,
        description: "Campañas y alcance de contenidos.",
      },
    ],
  },
  {
    title: "Mi espacio",
    items: [
      {
        label: "Mi perfil",
        href: "/dashboard/perfil",
        icon: UserRound,
        description: "Tu información pública y de contacto.",
      },
    ],
  },
];

/**
 * Etiquetas específicas por rol. Permiten que el mismo módulo se lea como
 * "Mi Agenda" para una colaboradora y "Agenda" para administración.
 */
const ROLE_LABEL_OVERRIDES: Partial<Record<Role, Record<string, string>>> = {
  COLLABORATOR: {
    "/dashboard/perfil": "Mi Perfil",
    "/dashboard/agenda": "Mi Agenda",
    "/dashboard/audio": "Audios",
  },
};

/**
 * Curación del menú por rol, además de los permisos de `rbac-config`.
 * Ambas condiciones deben cumplirse para que una entrada se muestre.
 */
const ROLE_NAV_EXCLUSIONS: Partial<Record<Role, string[]>> = {
  // La colaboradora no necesita una sección "Inicio": su home es su agenda.
  COLLABORATOR: ["/dashboard", "/dashboard/redes", "/dashboard/video", "/dashboard/diseno", "/dashboard/tour", "/dashboard/agente-marketing"],
  // El CM entra directo a su panel comercial; no opera la agenda interna.
  MARKETING: ["/dashboard", "/dashboard/agenda", "/dashboard/eventos", "/dashboard/colaboradores", "/dashboard/pos", "/dashboard/inventario", "/dashboard/tour"],
  // El cliente de tienda solo navega a su perfil.
  CLIENT: ["/dashboard"],
};

function isItemVisibleForRole(
  item: NavItem,
  role: Role,
  holisticEnabled = true,
): boolean {
  if (item.holistic && !holisticEnabled) return false;
  if (item.public) return true;
  if (item.roles && !item.roles.includes(role)) return false;
  if (ROLE_NAV_EXCLUSIONS[role]?.includes(item.href)) return false;
  return ROLE_PERMISSIONS[role].isAllowed(item.href);
}

/**
 * Construye el menú del rol: filtra entradas por permisos + curación,
 * aplica etiquetas por rol y descarta los grupos vacíos.
 */
export function getNavigationForRole(
  role: Role,
  options: { holisticEnabled?: boolean } = {},
): NavGroup[] {
  const labels = ROLE_LABEL_OVERRIDES[role] ?? {};
  const holisticEnabled = options.holisticEnabled ?? true;
  return DASHBOARD_NAVIGATION.map((group) => ({
    title: group.title,
    items: group.items
      .filter((item) => isItemVisibleForRole(item, role, holisticEnabled))
      .map((item) => ({ ...item, label: labels[item.href] ?? item.label })),
  })).filter((group) => group.items.length > 0);
}

/** Marca la entrada activa (coincidencia exacta o prefijo de subruta). */
export function isNavItemActive(pathname: string, href: string, matchPaths: readonly string[] = []): boolean {
  const clean = pathname.split("?")[0].replace(/\/$/, "") || "/dashboard";
  if (href === "/dashboard") return clean === "/dashboard";
  if (clean === href || clean.startsWith(`${href}/`)) return true;
  return matchPaths.some((extra) => clean === extra || clean.startsWith(`${extra}/`));
}

/** Devuelve la entrada del menú que corresponde a la ruta actual (o null). */
export function findActiveNavItem(
  role: Role,
  pathname: string,
  options: { holisticEnabled?: boolean } = {},
): NavItem | null {
  for (const group of getNavigationForRole(role, options)) {
    for (const item of group.items) {
      if (isNavItemActive(pathname, item.href, item.matchPaths)) return item;
    }
  }
  return null;
}
