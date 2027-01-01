/**
 * Test de prácticas y necesidades · PR 7B.
 *
 * La persona marca hasta tres necesidades del momento. Devolvemos prácticas
 * orientativas y los caminos reales de la red (Constelación y Casas). No es un
 * diagnóstico ni sustituye a una persona profesional: las necesidades de
 * salud mental se derivan a una persona real.
 */

export const MAXIMO_NECESIDADES = 3;

export interface NecesidadTest {
  id: string;
  etiqueta: string;
  practicas: readonly string[];
}

export const NECESIDADES_TEST: readonly NecesidadTest[] = [
  {
    id: "agotamiento",
    etiqueta: "Agotamiento o burnout",
    practicas: ["Pausas cortas sin pantalla", "Dormir y comer con horario fijo", "Pedir apoyo en una tarea"],
  },
  {
    id: "duelo",
    etiqueta: "Duelo o pérdida",
    practicas: ["Escritura libre sobre lo perdido", "Un espacio de escucha sin prisa", "Rituales pequeños de recuerdo"],
  },
  {
    id: "ansiedad",
    etiqueta: "Ansiedad",
    practicas: ["Respiración lenta de exhalación larga", "Anclaje con los cinco sentidos", "Un círculo guiado de calma"],
  },
  {
    id: "sueno",
    etiqueta: "Sueño y descanso",
    practicas: ["Rutina de apagado 30 minutos antes", "Respiración de cuatro-siete-ocho", "Diario breve antes de dormir"],
  },
  {
    id: "soledad",
    etiqueta: "Soledad",
    practicas: ["Un círculo pequeño con cupo", "Una experiencia presencial en tu ciudad", "Escribir a alguien de confianza"],
  },
  {
    id: "sentido",
    etiqueta: "Sentido y propósito",
    practicas: ["Preguntas de claridad en la bitácora", "Una intención semanal escrita", "Conversar con una guía"],
  },
  {
    id: "cuerpo",
    etiqueta: "Cuerpo y movimiento",
    practicas: ["Estiramiento suave de diez minutos", "Caminar sin audífonos", "Una práctica de movimiento consciente"],
  },
  {
    id: "relaciones",
    etiqueta: "Vínculos y relaciones",
    practicas: ["Preguntas para una conversación honesta", "Un círculo de comunicación", "Escribir lo que necesitas de otra persona"],
  },
] as const;

export interface ResultadoPracticas {
  necesidades: { id: string; etiqueta: string; practicas: readonly string[] }[];
  ctas: { href: string; label: string }[];
  /** Recordatorio honesto siempre visible en el resultado. */
  nota: string;
}

/**
 * Valida y ordena la selección (orden en que la persona las marcó). Devuelve
 * `null` si no hay ninguna necesidad válida o si hay más del máximo.
 */
export function puntuarPracticas(seleccion: readonly string[]): ResultadoPracticas | null {
  const unicas = [...new Set(seleccion)];
  if (unicas.length === 0 || unicas.length > MAXIMO_NECESIDADES) return null;
  const necesidades = unicas.map((id) => NECESIDADES_TEST.find((n) => n.id === id)).filter(Boolean) as NecesidadTest[];
  if (necesidades.length !== unicas.length) return null;
  return {
    necesidades: necesidades.map((n) => ({ id: n.id, etiqueta: n.etiqueta, practicas: n.practicas })),
    ctas: [
      { href: "/red-holistica#constelacion", label: "Explorar la constelación de prácticas" },
      { href: "/red-holistica#casas", label: "Ver casas y experiencias" },
    ],
    nota:
      "Esto no es un diagnóstico. Si lo que sientes pesa mucho o hay riesgo, habla con una persona profesional o llama al 911 o a la Línea de la Vida 800-911-2000.",
  };
}
