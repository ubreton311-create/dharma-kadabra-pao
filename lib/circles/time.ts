/**
 * Zona horaria de los círculos · Fase lógica PR B.
 *
 * Cada círculo guarda su zona IANA (`America/Tijuana` por defecto) y todo lo
 * visible — próxima sesión, día de la consigna — se calcula en esa zona, no
 * en la del servidor ni en la del navegador. Si la zona guardada no existe,
 * se cae a `America/Tijuana` (la casa) en vez de romper la página.
 */

export const ZONA_POR_DEFECTO = "America/Tijuana";

/** `true` si la zona IANA es reconocida por `Intl`. */
export function esZonaValida(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Zona usable: la pedida si es válida; si no, la de la casa. */
export function zonaUsable(timeZone: string | null | undefined): string {
  return timeZone && esZonaValida(timeZone) ? timeZone : ZONA_POR_DEFECTO;
}

/**
 * Clave de día local (`2026-12-29`) de un instante en la zona dada.
 * Es la clave de la consigna del día: dos personas que abren el círculo
 * leen la misma consigna durante el mismo día natural del círculo.
 */
export function dateKeyEnZona(date: Date, timeZone: string): string {
  const zona = zonaUsable(timeZone);
  const partes: Record<string, string> = {};
  for (const parte of new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)) {
    if (parte.type !== "literal") partes[parte.type] = parte.value;
  }
  return `${partes.year}-${partes.month}-${partes.day}`;
}

const formatoHoraCache = new Map<string, Intl.DateTimeFormat>();
const formatoFechaCache = new Map<string, Intl.DateTimeFormat>();

function formatoHora(zona: string): Intl.DateTimeFormat {
  let formato = formatoHoraCache.get(zona);
  if (!formato) {
    formato = new Intl.DateTimeFormat("es-MX", {
      timeZone: zona,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatoHoraCache.set(zona, formato);
  }
  return formato;
}

function formatoFecha(zona: string): Intl.DateTimeFormat {
  let formato = formatoFechaCache.get(zona);
  if (!formato) {
    formato = new Intl.DateTimeFormat("es-MX", {
      timeZone: zona,
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    formatoFechaCache.set(zona, formato);
  }
  return formato;
}

/** `19:00` en la zona del círculo. */
export function etiquetaHora(date: Date, timeZone: string): string {
  return formatoHora(zonaUsable(timeZone)).format(date).replace(/^24:/, "00:");
}

/** «jueves 29 de diciembre» en la zona del círculo (con mayúscula inicial). */
export function etiquetaDia(date: Date, timeZone: string): string {
  const etiqueta = formatoFecha(zonaUsable(timeZone)).format(date);
  return etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1);
}

/** «Hoy · 19:00» o «Jueves 29 de diciembre · 19:00», según el día local. */
export function etiquetaSesion(date: Date, timeZone: string, from: Date = new Date()): string {
  const zona = zonaUsable(timeZone);
  const hora = etiquetaHora(date, zona);
  const hoy = dateKeyEnZona(from, zona);
  const suDia = dateKeyEnZona(date, zona);
  if (suDia === hoy) return `Hoy · ${hora}`;
  const manana = dateKeyEnZona(new Date(from.getTime() + 86400000), zona);
  if (suDia === manana) return `Mañana · ${hora}`;
  return `${etiquetaDia(date, zona)} · ${hora}`;
}
