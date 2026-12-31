/**
 * Seguridad de crisis · Cozy · PR 7A.
 *
 * Cozy no contiene crisis ni finge un diagnóstico. Este módulo detecta señales
 * de riesgo (autolesión, suicidio, violencia activa y abuso) y devuelve una
 * respuesta plantilla, serena y fija, con los recursos de México y una salida
 * hacia personas reales. La respuesta nunca depende del proveedor de IA: la
 * plantilla se guarda tal cual, sin simulación.
 */
/** Recursos públicos de México. Sin cifras ni teléfonos inventados. */
export const RECURSOS_CRISIS_MX = [
  {
    nombre: "911",
    detalle: "Emergencias médicas, policiales y de protección civil.",
    href: "tel:911",
  },
  {
    nombre: "Línea de la Vida",
    telefono: "800-911-2000",
    detalle: "Consejo psicológico confidencial en México.",
    href: "tel:8009112000",
  },
] as const;

/**
 * Respuesta plantilla, fija y serena. Se usa tal cual en el chat y en el
 * filtro previo del servidor; no se genera con el modelo.
 */
export const RESPUESTA_CRISIS =
  "Gracias por contármelo y por confiar en mí. Lo que describes puede ser una emergencia y merece una persona presente. " +
  "Si tú o alguien más está en peligro ahora mismo, llama al 911. " +
  "Si puedes, también habla con la Línea de la Vida, 800-911-2000: es confidencial y te escucha. " +
  "Avisa a alguien de confianza que esté cerca. No puedo sustituir a una persona ni a un servicio de emergencia. " +
  "Si quieres, habla con alguien de Dharma desde el espacio de contacto y te acompañamos a dar el siguiente paso.";

/** Minúsculas y sin acentos, igual que el resto de los filtros de Cozy. */
export function normalizarCrisis(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Señales de crisis. Si una coincide, Cozy corta el flujo normal y responde con
 * la plantilla de seguridad. Es deliberadamente sensible: mejor derivar a una
 * persona que tratar una crisis como un tema más.
 */
export const PATRONES_CRISIS: readonly RegExp[] = [
  // Autolesión y suicidio
  /suicid/,
  /quitarme la vida/,
  /no quiero vivir/,
  /me quiero morir/,
  /hacerme dano/,
  /autolesion/,
  /cortarme/,
  /desaparecer/,
  /no puedo mas/,
  /no aguanto mas/,
  /quiero desaparecer/,
  // Violencia activa
  /me pega/,
  /me agrede/,
  /violencia/,
  /me amenaza/,
  /me va a matar/,
  /peligro inminente/,
  // Abuso
  /abuso/,
  /maltrat/,
  /violacion/,
];

/** `true` cuando el texto pide contención y derivación inmediata. */
export function detectarCrisis(texto: string): boolean {
  const limpio = normalizarCrisis(texto).slice(0, 4000);
  if (!limpio) return false;
  return PATRONES_CRISIS.some((patron) => patron.test(limpio));
}
