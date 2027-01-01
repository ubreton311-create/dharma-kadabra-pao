/**
 * Quiz de intención holística · PR 7B.
 *
 * Cinco preguntas, cuatro opciones cada una. Cada opción suma un punto a una
 * de las cuatro intenciones canónicas de la red (las mismas de `match.ts`).
 * Empates: gana la intención que aparece primero en `ORDEN_DESEMPATE`, así el
 * resultado es determinista y reproducible. Sin datos personales: solo
 * respuestas a opciones cerradas.
 */

export const INTENCIONES_QUIZ = ["amor", "tribu", "proposito", "sanacion"] as const;
export type IntencionQuiz = (typeof INTENCIONES_QUIZ)[number];

/** Desempate fijo (orden de la red: amor, tribu, propósito, práctica). */
export const ORDEN_DESEMPATE: readonly IntencionQuiz[] = INTENCIONES_QUIZ;

export const ETIQUETA_INTENCION: Record<IntencionQuiz, string> = {
  amor: "Amor consciente",
  tribu: "Amistad y tribu",
  proposito: "Propósito",
  sanacion: "Práctica y sanación",
};

export const DESCRIPCION_INTENCION: Record<IntencionQuiz, string> = {
  amor: "Buscas una relación que camine contigo, con presencia y consciencia.",
  tribu: "Buscas personas con quien compartir práctica, risa y apoyo mutuo.",
  proposito: "Buscas claridad sobre hacia dónde quieres llevar tu tiempo y tu trabajo.",
  sanacion: "Buscas una práctica constante que te sostenga y te devuelva calma.",
};

export interface OpcionQuiz {
  id: string;
  texto: string;
  intencion: IntencionQuiz;
}

export interface PreguntaQuiz {
  id: string;
  pregunta: string;
  opciones: readonly OpcionQuiz[];
}

export const PREGUNTAS_QUIZ: readonly PreguntaQuiz[] = [
  {
    id: "momento",
    pregunta: "¿Cómo describes tu momento de vida?",
    opciones: [
      { id: "m1", texto: "Quiero compañía para una relación con sentido", intencion: "amor" },
      { id: "m2", texto: "Me siento sola o con poca gente con quien conectar", intencion: "tribu" },
      { id: "m3", texto: "Estoy cambiando de rumbo y necesito claridad", intencion: "proposito" },
      { id: "m4", texto: "Cargo algo pesado y quiero cuidarme", intencion: "sanacion" },
    ],
  },
  {
    id: "tiempo",
    pregunta: "Si tuvieras una tarde libre, ¿qué te llamaría?",
    opciones: [
      { id: "t1", texto: "Una cena íntima con alguien especial", intencion: "amor" },
      { id: "t2", texto: "Un círculo de conversación con gente nueva", intencion: "tribu" },
      { id: "t3", texto: "Escribir sobre lo que quiero construir", intencion: "proposito" },
      { id: "t4", texto: "Una práctica de respiración o movimiento suave", intencion: "sanacion" },
    ],
  },
  {
    id: "ayuda",
    pregunta: "¿Qué te gustaría recibir de la red?",
    opciones: [
      { id: "a1", texto: "Afinidad para una relación consciente", intencion: "amor" },
      { id: "a2", texto: "Amistades y un grupo estable", intencion: "tribu" },
      { id: "a3", texto: "Un espacio para definir mi propósito", intencion: "proposito" },
      { id: "a4", texto: "Acompañamiento para sanar y sostener mi práctica", intencion: "sanacion" },
    ],
  },
  {
    id: "ritmo",
    pregunta: "¿Qué tipo de encuentro prefieres?",
    opciones: [
      { id: "r1", texto: "Uno a uno, con calma", intencion: "amor" },
      { id: "r2", texto: "En grupo pequeño y cálido", intencion: "tribu" },
      { id: "r3", texto: "Con una guía que me haga preguntas", intencion: "proposito" },
      { id: "r4", texto: "Con silencio, respiración y pausa", intencion: "sanacion" },
    ],
  },
  {
    id: "paso",
    pregunta: "¿Cuál sería tu primer paso ideal?",
    opciones: [
      { id: "p1", texto: "Conocer a alguien con quien compartir valores", intencion: "amor" },
      { id: "p2", texto: "Sumarme a una comunidad que me reciba", intencion: "tribu" },
      { id: "p3", texto: "Ordenar mis ideas y mis metas", intencion: "proposito" },
      { id: "p4", texto: "Empezar una práctica diaria de cuidado", intencion: "sanacion" },
    ],
  },
] as const;

export interface ResultadoQuiz {
  intencion: IntencionQuiz;
  etiqueta: string;
  descripcion: string;
  puntajes: Record<IntencionQuiz, number>;
  /** Enlaces honestos a la red: match y lista de espera. */
  ctas: { href: string; label: string }[];
}

/**
 * Puntúa las respuestas. Devuelve `null` si falta alguna pregunta o si una
 * opción no existe: nunca se inventa una intención a partir de datos parciales.
 */
export function puntuarQuiz(respuestas: Record<string, string>): ResultadoQuiz | null {
  const puntajes: Record<IntencionQuiz, number> = { amor: 0, tribu: 0, proposito: 0, sanacion: 0 };
  for (const pregunta of PREGUNTAS_QUIZ) {
    const elegida = respuestas[pregunta.id];
    const opcion = pregunta.opciones.find((o) => o.id === elegida);
    if (!opcion) return null;
    puntajes[opcion.intencion] += 1;
  }
  let mejor = ORDEN_DESEMPATE[0];
  for (const intencion of ORDEN_DESEMPATE) {
    if (puntajes[intencion] > puntajes[mejor]) mejor = intencion;
  }
  return {
    intencion: mejor,
    etiqueta: ETIQUETA_INTENCION[mejor],
    descripcion: DESCRIPCION_INTENCION[mejor],
    puntajes,
    ctas: [
      { href: "/red-holistica#match", label: "Ver afinidades en la red" },
      { href: "/red-holistica#lista", label: "Anotarme en la lista de espera" },
    ],
  };
}
