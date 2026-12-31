/**
 * Transparencia de Cozy · PR 7A.
 *
 * Cada recomendación lleva `reasons`: por qué se sugiere (práctica detectada,
 * memoria usada con consentimiento, coincidencia de ciudad y fuente citada).
 * Las razones son estructuradas, nunca inventadas: si no hay dato real, no hay
 * razón que lo finja.
 */

export type CozyReasonClave = "practica" | "memoria" | "ciudad" | "fuente";

export interface CozyReason {
  clave: CozyReasonClave;
  titulo: string;
  detalle: string;
}

export interface RazonesContexto {
  /** Carga/práctica reconocida en el mensaje (p. ej. «ansiedad»). */
  carga?: string;
  /** `true` solo cuando se inyectó memoria con consentimiento vigente. */
  memoriaUsada?: boolean;
  /** Ciudad del perfil holístico de la clienta (si existe). */
  ciudad?: string;
  /** Fuentes citadas por la respuesta (Academia, Círculos, Bitácora…). */
  fuentes?: readonly string[];
}

/** Razones de una respuesta local de Cozy (tema reconocido). */
export function razonesDeRespuesta(topic: string, contexto: RazonesContexto = {}): CozyReason[] {
  return razonesDeTema(topic, contexto);
}

/** Alias semántico: razones de un tema de la respuesta local. */
export function razonesDeTema(topic: string, contexto: RazonesContexto = {}): CozyReason[] {
  const razones: CozyReason[] = [];
  if (contexto.carga) {
    razones.push({
      clave: "practica",
      titulo: "Práctica detectada",
      detalle: `Reconocí “${contexto.carga}” en tu mensaje y busqué la práctica más cercana.`,
    });
  }
  if (contexto.memoriaUsada) {
    razones.push({
      clave: "memoria",
      titulo: "Memoria usada",
      detalle: "Usé solo lo que guardaste con tu consentimiento; sin consentimiento, no uso memoria.",
    });
  }
  if (contexto.ciudad) {
    razones.push({
      clave: "ciudad",
      titulo: "Coincidencia de ciudad",
      detalle: `Tu perfil holístico indica ${contexto.ciudad}.`,
    });
  }
  if (contexto.fuentes && contexto.fuentes.length > 0) {
    razones.push({
      clave: "fuente",
      titulo: "Fuente citada",
      detalle: `La recomendación salió de: ${contexto.fuentes.join(", ")}.`,
    });
  }
  if (topic === "crisis") {
    razones.push({
      clave: "fuente",
      titulo: "Seguridad",
      detalle:
        "Se detectó una señal de crisis. Cozy no sustituye a una persona ni a una emergencia; te deriva a recursos reales.",
    });
  }
  return razones;
}

export interface SugerenciaParaRazones {
  tipo: string;
  titulo: string;
  detalle: string;
  ciudad: string;
  esDemo: boolean;
}

/** Razones de una sugerencia real de la red (casa, experiencia, círculo…). */
export function razonesDeSugerencia(
  sugerencia: SugerenciaParaRazones,
  contexto: RazonesContexto = {},
): CozyReason[] {
  const razones: CozyReason[] = [];
  if (contexto.carga) {
    razones.push({
      clave: "practica",
      titulo: "Práctica detectada",
      detalle: `Se buscó “${contexto.carga}” entre las prácticas y necesidades publicadas.`,
    });
  }
  if (contexto.memoriaUsada) {
    razones.push({
      clave: "memoria",
      titulo: "Memoria usada",
      detalle: "Tu memoria consentida ayudó a acotar la búsqueda.",
    });
  }
  if (sugerencia.ciudad && contexto.ciudad) {
    razones.push({
      clave: "ciudad",
      titulo: "Coincidencia de ciudad",
      detalle: `Está en ${sugerencia.ciudad}, tu ciudad del perfil holístico.`,
    });
  }
  const fuentes: Record<string, string> = {
    experiencia: "Experiencias publicadas",
    casa: "Casas activas",
    circulo: "Círculos",
    curso: "Academia",
    profesional: "Profesionales aprobados",
    nodo: "Nodos de ciudad",
  };
  const fuente = fuentes[sugerencia.tipo];
  if (fuente) {
    razones.push({
      clave: "fuente",
      titulo: "Fuente",
      detalle: sugerencia.esDemo
        ? `${fuente} · Ejemplo / Semilla: es un ejemplo, no un dato confirmado.`
        : fuente,
    });
  }
  return razones;
}
