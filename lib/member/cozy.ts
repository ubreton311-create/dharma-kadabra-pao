/**
 * Cozy · espacio de miembro (Fase visual)
 *
 * Esta fase pinta la conversación completa —burbujas, fuentes citadas y panel
 * de consentimiento de memoria— sin tocar el agente de ventas existente
 * (`/api/cozy`, que queda intacto) ni inventar una recuperación que todavía no
 * existe.
 *
 * Por eso el respondedor de aquí es **local y determinista**: reconoce unos
 * cuantos temas del espacio de miembro y contesta citando contenido real de la
 * plataforma (Academia, Círculos, Bitácora). Si no reconoce el tema, lo dice y
 * ofrece hablar con Paola; nunca rellena con una fuente falsa.
 *
 * Cuando `FEATURE_DK_COZY_RAG` se encienda, la interfaz enviará la misma
 * pregunta a la recuperación del servidor y recibirá el mismo contrato
 * (`CozyAnswer`): reply + citations + handoff.
 */

import { detectarCrisis, RESPUESTA_CRISIS } from "../cozy/crisis";
import { razonesDeTema, type CozyReason } from "../cozy/razones";

export interface CozyCitation {
  title: string;
  /** Origen legible: «Academia», «Círculos», «Bitácora». */
  source: string;
  href: string;
  /** Por qué se cita, en una línea. */
  note: string;
}

export interface CozyAnswer {
  topic: string;
  reply: string;
  citations: CozyCitation[];
  /** Sugiere el botón de contacto con Paola. */
  handoff: boolean;
  /** PR 7A · por qué respondió así (práctica, memoria, ciudad, fuente). */
  reasons: CozyReason[];
}

/** Qué guarda la memoria de Cozy y —sobre todo— qué no. */
export const MEMORY_SCOPE: readonly { label: string; detail: string }[] = [
  {
    label: "Tus temas",
    detail: "Las preguntas que repites, para no empezar de cero cada vez.",
  },
  {
    label: "Tus círculos",
    detail: "A qué círculos asistes, para no proponerte uno que ya tienes.",
  },
  {
    label: "Tus lecturas",
    detail: "Las fuentes que ya consultamos juntas, para citarlas sin repetir.",
  },
  {
    label: "Nunca: tu bitácora",
    detail: "Los textos de tu bitácora se quedan en tu dispositivo. Cozy no los lee.",
  },
  {
    label: "Nunca: salud ni terceros",
    detail: "No guardamos diagnósticos, datos de salud ni información de otras personas.",
  },
] as const;

export const COZY_STARTERS: readonly string[] = [
  "Quiero sembrar una intención para esta luna.",
  "¿Cómo empiezo a estudiar las runas?",
  "Necesito calma antes de una decisión.",
] as const;

/** Mensaje de arranque de la conversación (no es una respuesta a nada). */
export const COZY_GREETING =
  "Hola. Estoy aquí para acompañar tu práctica: puedo ayudarte a ordenar una intención, a encontrar una lección o a preparar una pregunta para el círculo. Cuando te cite algo, te digo de dónde viene.";

const CITATIONS = {
  bitacoraPrompt: {
    title: "Consigna del día",
    source: "Bitácora",
    href: "/mi-cuenta/bitacora",
    note: "La consigna cambia a medianoche; se responde en tu cuaderno.",
  },
  lunaNueva: {
    title: "Círculo de Luna Nueva",
    source: "Círculos",
    href: "/mi-cuenta/comunidad/circulos",
    note: "Encuentro de intención y siembra, 75 minutos, en línea.",
  },
  respirar: {
    title: "Respirar antes de decidir",
    source: "Círculos",
    href: "/mi-cuenta/comunidad/circulos",
    note: "Treinta minutos de respiración guiada, lunes por la mañana.",
  },
  runasCurso: {
    title: "Runas, letra a letra",
    source: "Academia",
    href: "/mi-cuenta/academia",
    note: "Cuatro lecciones: contexto histórico, primer aett y tirada de tres.",
  },
  fundamentos: {
    title: "Fundamentos del símbolo",
    source: "Academia",
    href: "/mi-cuenta/academia",
    note: "La lección 2 trabaja la pregunta antes de la tirada.",
  },
  ciclos: {
    title: "Vivir en ciclos",
    source: "Academia",
    href: "/mi-cuenta/academia",
    note: "Sembrar, sostener, cerrar: el arco completo del mes.",
  },
  feed: {
    title: "Comunidad privada",
    source: "Comunidad",
    href: "/mi-cuenta/comunidad",
    note: "El feed de las personas con membresía; también hay grupos por tema.",
  },
  privacidad: {
    title: "Qué guarda Cozy",
    source: "Privacidad",
    href: "/mi-cuenta/privacidad",
    note: "El detalle del consentimiento y cómo borrarlo en un paso.",
  },
} satisfies Record<string, CozyCitation>;

/** Minúsculas y sin acentos: las palabras clave se comparan sobre esto. */
export function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Señales de riesgo. No se intenta contener una crisis con un chatbot: se
 * responde con cuidado, se sugiere hablar con una persona y se ofrece el
 * contacto directo. Sin fuentes citadas, porque no hay fuente que valga aquí.
 */
const CRISIS_PATTERNS = [
  /suicid/,
  /quitarme la vida/,
  /no quiero vivir/,
  /hacerme dano/,
  /autolesion/,
  /me quiero morir/,
];

interface Topic {
  id: string;
  patterns: RegExp[];
  reply: string;
  citations: CozyCitation[];
}

const TOPICS: readonly Topic[] = [
  {
    id: "crisis",
    patterns: CRISIS_PATTERNS,
    reply:
      "Gracias por decírmelo. Esto es más grande que una conversación conmigo y merece una persona presente: si estás en peligro inmediato, llama al 911. Si puedes, escríbele a Paola por WhatsApp y avísale a alguien de confianza que esté cerca. Yo me quedo aquí, pero no sustituyo a nadie.",
    citations: [],
  },
  {
    id: "intencion",
    patterns: [/intenci/, /proposito/, /sembrar/, /luna nueva/, /meta/],
    reply:
      "Una intención que sirve es pequeña y verificable. Te propongo escribirla en tres partes: qué quieres cuidar, qué harás esta semana y en qué te vas a dar cuenta de que está pasando. Si quieres, empieza por la consigna de hoy en tu bitácora y la afinamos aquí.",
    citations: [CITATIONS.bitacoraPrompt, CITATIONS.lunaNueva],
  },
  {
    id: "runas",
    patterns: [/runa/, /tirada/, /simbolo/, /aett/],
    reply:
      "Para las runas empezaría por la historia antes que por el significado: sin el contexto nórdico, cualquier lista de «significados» se queda corta. El curso de la Academia va en ese orden y la lección 3 ya te pone a tirar. La tirada de tres que usamos es situación · nudo · siguiente paso.",
    citations: [CITATIONS.runasCurso, CITATIONS.fundamentos],
  },
  {
    id: "calma",
    patterns: [/ansied/, /ansios/, /calma/, /respir/, /miedo/, /nervi/, /estres/],
    reply:
      "Antes de decidir, el cuerpo suele pedir turno. Prueba esto: cuatro segundos para inhalar, seis para exhalar, diez veces, sin contar nada más. Si te sirve, el lunes hay un círculo de treinta minutos con la cámara apagada. Y si esto se repite muchas noches, hablarlo con Paola en sesión vale más que cualquier audio mío.",
    citations: [CITATIONS.respirar, CITATIONS.lunaNueva],
  },
  {
    id: "circulos",
    patterns: [/circulo/, /grupo/, /comunidad/, /encuentro/, /sesion/],
    reply:
      "Hay ocho círculos y cada uno tiene su día fijo. En la página de Círculos ves la próxima sesión de cada uno con hora de Tijuana y cuántos lugares quedan. Si es tu primera vez, el de Luna Nueva es el más amable para entrar: se puede escuchar sin hablar.",
    citations: [CITATIONS.lunaNueva, CITATIONS.feed],
  },
  {
    id: "bitacora",
    patterns: [/bitacora/, /diario/, /escrib/],
    reply:
      "Tu bitácora se queda en tu dispositivo: no la leo ni se envía. Puedes escribir sobre la consigna del día o abrir una entrada en blanco. Con tres líneas basta; la idea es que dentro de un mes puedas ver el hilo, no que quede bonito hoy.",
    citations: [CITATIONS.bitacoraPrompt],
  },
  {
    id: "academia",
    patterns: [/curso/, /leccion/, /academia/, /aprender/, /estudiar/],
    reply:
      "Hay tres cursos cortos: símbolo, runas y ciclos. Suman doce lecciones de entre siete y dieciséis minutos, y el avance se guarda en tu dispositivo. Yo empezaría por «Fundamentos del símbolo» si vienes del tarot, o por «Runas» si vienes de la lectura del alfabeto.",
    citations: [CITATIONS.fundamentos, CITATIONS.ciclos],
  },
];

/** Respuesta cuando no hay tema reconocido: honesta y con salida. */
const FALLBACK_REPLY =
  "No quiero inventarte una fuente que no tengo. Puedo ayudarte con intenciones, runas, círculos, Academia o tu bitácora; si tu pregunta va por otro lado, lo mejor es llevarla a Paola en sesión y lo vemos con calma.";

/** Práctica que representa cada tema: alimenta las razones de transparencia. */
const PRACTICA_POR_TOPICO: Record<string, string> = {
  intencion: "intención",
  runas: "runas",
  calma: "calma y respiración",
  circulos: "círculos",
  bitacora: "bitácora",
  academia: "Academia",
};

export function cozyReply(
  message: string,
  options: { memoryEnabled?: boolean; memoriaUsada?: boolean; ciudad?: string } = {},
): CozyAnswer {
  const text = normalizeForMatch(message).slice(0, 2000);

  if (!text) {
    return {
      topic: "vacio",
      reply: "Escríbeme una pregunta, aunque sea corta: «quiero empezar», «no sé cómo seguir», «qué círculo me conviene».",
      citations: [],
      handoff: false,
      reasons: [],
    };
  }

  /* PR 7A · crisis: plantilla fija y derivación a personas y recursos reales.
     No pasa por el modelo ni se trata como un tema más. */
  if (detectarCrisis(text)) {
    return {
      topic: "crisis",
      reply: RESPUESTA_CRISIS,
      citations: [],
      handoff: true,
      reasons: razonesDeTema("crisis"),
    };
  }

  for (const topic of TOPICS) {
    if (topic.patterns.some((pattern) => pattern.test(text))) {
      return {
        topic: topic.id,
        reply: topic.reply,
        citations: topic.citations.map((citation) => ({ ...citation })),
        handoff: topic.id === "crisis",
        reasons: razonesDeTema(topic.id, {
          carga: PRACTICA_POR_TOPICO[topic.id],
          memoriaUsada: options.memoriaUsada,
          ciudad: options.ciudad,
          fuentes: topic.citations.map((c) => c.source),
        }),
      };
    }
  }

  const memoryNote =
    options.memoryEnabled === false
      ? " No voy a recordar esta conversación."
      : "";

  return {
    topic: "otro",
    reply: `${FALLBACK_REPLY}${memoryNote}`,
    citations: [],
    handoff: true,
    reasons: [],
  };
}

/** Copia del panel de consentimiento según el estado del interruptor. */
export function memoryConsentCopy(enabled: boolean): { title: string; body: string; action: string } {
  return enabled
    ? {
        title: "La memoria está encendida",
        body: "Cozy recuerda tus temas y tus círculos para no repetir preguntas. Puedes apagarla cuando quieras: al hacerlo se olvida lo guardado.",
        action: "Apagar y borrar memoria",
      }
    : {
        title: "La memoria está apagada",
        body: "Cada conversación empieza de cero. Cozy no guarda temas ni círculos; las respuestas siguen citando fuentes públicas de la plataforma.",
        action: "Encender memoria",
      };
}

/* -------------------------------------------------------------------------- */
/*  Memoria                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Temas que la memoria puede recordar. Se guardan como identificadores, nunca
 * como texto de la conversación: así el dispositivo retiene «hablamos de
 * runas» y no la frase que escribiste a las tres de la mañana.
 */
export const COZY_TOPIC_LABELS: Readonly<Record<string, string>> = Object.freeze({
  intencion: "Intenciones",
  runas: "Runas",
  calma: "Calma y respiración",
  circulos: "Círculos",
  bitacora: "Bitácora",
  academia: "Academia",
});

/** Deja solo temas conocidos, sin repetir y con tope de seis. */
export function sanitizeTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const known = new Set(Object.keys(COZY_TOPIC_LABELS));
  return [...new Set(value.filter((item): item is string => typeof item === "string" && known.has(item)))].slice(0, 6);
}

export function topicLabel(topic: string): string | null {
  return COZY_TOPIC_LABELS[topic] ?? null;
}
