/**
 * Formato del feed · Fase 2 Comunidad 2027.
 *
 * Funciones puras de presentación: mismas salidas en servidor y cliente (sin
 * depender de la zona del navegador), y fáciles de probar sin DOM.
 */
const STUDIO_TIME_ZONE = "America/Tijuana";

/** «ahora mismo», «hace 5 min», «hace 3 h», «ayer», «hace 4 días», fecha corta. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";

  const diffMs = now.getTime() - then.getTime();
  const minutes = Math.floor(diffMs / 60000);

  if (minutes < 1) return "ahora mismo";
  if (minutes < 60) return `hace ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;

  const days = Math.floor(hours / 24);
  if (days === 1) return "ayer";
  if (days < 7) return `hace ${days} días`;
  if (days < 30) return `hace ${Math.floor(days / 7)} sem`;

  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "long",
    timeZone: STUDIO_TIME_ZONE,
  }).format(then);
}

/** «1 respuesta» / «4 respuestas», sin el clásico «1 respuesta(s)». */
export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
