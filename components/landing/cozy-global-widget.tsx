"use client";

import { usePathname } from "next/navigation";
import { CozyWidget } from "./cozy-widget";

const PRIVATE_PATHS = ["/dashboard", "/login", "/mi-cuenta"];

/**
 * Landings de producto que ya explican a Cozy en su propio flujo y donde el
 * botón flotante se monta sobre las tarjetas del hero. Se oculta SOLO ahí: la
 * ruta /api/cozy y el resto de la web no cambian.
 */
const LANDINGS_SIN_WIDGET = ["/red-holistica", "/conexiones"];

/**
 * Cozy global para las rutas públicas. El dashboard ya tiene su propio acceso
 * al asistente; se excluye para no superponer dos botones flotantes.
 */
export function CozyGlobalWidget() {
  const pathname = usePathname() ?? "/";
  const excluida = [...PRIVATE_PATHS, ...LANDINGS_SIN_WIDGET].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (excluida) return null;
  return <CozyWidget homeHero />;
}
