/**
 * Formato legible para personas · Red Holística.
 *
 * Reglas de honestidad:
 * - Nunca se muestra un identificador IANA crudo (`America/Tijuana`): se
 *   traduce a «Hora de Tijuana». Una zona desconocida no se inventa ni se
 *   imprime cruda: «Zona horaria por confirmar».
 * - Precios en pesos: `formatMxn(750)` → `$750 MXN` (sin decimales si no hay
 *   centavos). Cantidades nulas: «Por confirmar». Nunca «— —».
 * - Conteos ausentes: «En formación» / «Por confirmar», jamás guiones.
 *
 * Módulo neutro (sin React ni servidor): lo usan la landing, el hub público,
 * el panel y las pruebas.
 */

const TZ_LABELS: Record<string, string> = {
  "America/Tijuana": "Hora de Tijuana",
  "America/Hermosillo": "Hora de Hermosillo",
  "America/Mexico_City": "Hora del centro de México",
  "America/Monterrey": "Hora del noreste de México",
  "America/Merida": "Hora de Mérida",
  "America/Bogota": "Hora de Bogotá",
  "America/Lima": "Hora de Lima",
  "America/Santiago": "Hora de Santiago de Chile",
  "America/Argentina/Buenos_Aires": "Hora de Buenos Aires",
  "America/Panama": "Hora de Ciudad de Panamá",
  "America/New_York": "Hora del este de EE. UU.",
  "America/Chicago": "Hora del centro de EE. UU.",
  "America/Denver": "Hora de las montañas de EE. UU.",
  "America/Los_Angeles": "Hora del Pacífico de EE. UU.",
  "Europe/Madrid": "Hora de Madrid",
  "Europe/Lisbon": "Hora de Lisboa",
  "Europe/London": "Hora de Londres",
  "Europe/Berlin": "Hora de Berlín",
};

/**
 * Texto para personas de una zona IANA. Una zona desconocida o nula nunca se
 * imprime cruda: se degrada a «Zona horaria por confirmar».
 */
export function timeZoneLabel(zona: string | null | undefined): string {
  if (!zona) return "Zona horaria por confirmar";
  const limpia = zona.trim();
  if (!limpia) return "Zona horaria por confirmar";
  return TZ_LABELS[limpia] ?? "Zona horaria por confirmar";
}

/** `true` si la zona está en el catálogo legible y acepta `Intl`. */
export function timeZoneConocida(zona: string | null | undefined): boolean {
  if (!zona) return false;
  const limpia = zona.trim();
  if (!TZ_LABELS[limpia]) return false;
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: limpia });
    return true;
  } catch {
    return false;
  }
}

/**
 * Precio en pesos (no centavos): `formatMxn(750)` → `«$750 MXN»`,
 * `formatMxn(150)` → `«$150 MXN»`, `formatMxn(null)` → `«Por confirmar»`.
 */
export function formatMxn(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "Por confirmar";
  const limpio = Number(amount);
  const tieneDecimales = Math.abs(limpio % 1) > 0;
  const texto = new Intl.NumberFormat("es-MX", {
    minimumFractionDigits: tieneDecimales ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(limpio);
  return `$${texto} MXN`;
}

/** Fecha+hora local legible; si falta el dato o la zona, «Fecha por confirmar». */
export function formatEventDate(iso: string | null | undefined, tz: string | null | undefined): string {
  if (!iso || !tz) return "Fecha por confirmar";
  const limpia = tz.trim();
  if (!TZ_LABELS[limpia]) return "Fecha por confirmar";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "Fecha por confirmar";
  try {
    return new Intl.DateTimeFormat("es-MX", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: limpia,
    }).format(fecha);
  } catch {
    return "Fecha por confirmar";
  }
}

/** Conteo real o `fallback` honesto; jamás guiones ni cifras inventadas. */
export function countOr(n: number | null | undefined, fallback: string): string {
  if (n === null || n === undefined || Number.isNaN(n) || n <= 0) return fallback;
  return new Intl.NumberFormat("es-MX").format(n);
}
