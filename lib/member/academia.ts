/**
 * Academia · Dharma Kadabra 2027
 *
 * Catálogo editorial de cursos cortos y la aritmética del avance. Igual que
 * Círculos, esta fase es visual: el contenido es tipado y el avance se guarda
 * en el dispositivo (`localStorage`, ver `components/dk/member/academia-view`).
 *
 * Cuando `FEATURE_DK_ACADEMIA` se encienda, el mismo contrato (`Lesson`,
 * `courseProgress`) se llenará con lecciones y progreso del servidor: la
 * interfaz no tendrá que cambiar, solo la fuente de `completed`.
 *
 * Reglas:
 * - Los identificadores de lección son estables y con prefijo de curso. El
 *   avance guardado se filtra contra el catálogo: un id viejo o inventado no
 *   altera el porcentaje.
 * - Nada de porcentajes que mientan: sin lecciones completadas el avance es 0
 *   y la interfaz lo dice con palabras, no con un aro vacío sin explicación.
 */

export type LessonKind = "audio" | "lectura" | "practica";

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  kind: LessonKind;
  summary: string;
}

export interface Course {
  slug: string;
  title: string;
  /** Palabra final del título, en itálica dorada. */
  accent: string;
  description: string;
  level: "Inicial" | "Intermedio";
  lessons: Lesson[];
}

export const COURSES: readonly Course[] = [
  {
    slug: "fundamentos",
    title: "Fundamentos del",
    accent: "símbolo",
    description:
      "Cómo se lee una imagen simbólica sin convertirlo en una predicción. Cuatro lecciones para empezar con el pie derecho.",
    level: "Inicial",
    lessons: [
      {
        id: "fundamentos-1",
        title: "Qué es una lectura simbólica",
        minutes: 9,
        kind: "lectura",
        summary: "La diferencia entre adivinar y acompañar una decisión.",
      },
      {
        id: "fundamentos-2",
        title: "La pregunta antes de la tirada",
        minutes: 12,
        kind: "practica",
        summary: "Cómo formular una pregunta que abra en lugar de cerrar.",
      },
      {
        id: "fundamentos-3",
        title: "Tres símbolos que se repiten",
        minutes: 11,
        kind: "audio",
        summary: "Agua, umbral y semilla: lo que aparece cuando algo se mueve.",
      },
      {
        id: "fundamentos-4",
        title: "Cerrar una lectura",
        minutes: 8,
        kind: "lectura",
        summary: "Devolver la decisión a quien consulta, sin dejarla en el aire.",
      },
    ],
  },
  {
    slug: "runas",
    title: "Runas, letra a",
    accent: "letra",
    description:
      "El alfabeto del norte contado como lo que es: un sistema de escritura con historia. Sin atajos de manual de aeropuerto.",
    level: "Inicial",
    lessons: [
      {
        id: "runas-1",
        title: "De dónde vienen las runas",
        minutes: 14,
        kind: "lectura",
        summary: "Piedras, madera y memoria: el contexto antes del significado.",
      },
      {
        id: "runas-2",
        title: "El primer aett",
        minutes: 16,
        kind: "audio",
        summary: "Ocho runas, una por una, con su forma y su nombre.",
      },
      {
        id: "runas-3",
        title: "Tirada de tres",
        minutes: 10,
        kind: "practica",
        summary: "Una estructura simple para ordenar una pregunta compleja.",
      },
      {
        id: "runas-4",
        title: "Lo que las runas no hacen",
        minutes: 7,
        kind: "lectura",
        summary: "Límites, ética y por qué no se leen para terceros sin permiso.",
      },
    ],
  },
  {
    slug: "ciclos",
    title: "Vivir en",
    accent: "ciclos",
    description:
      "Un curso para mirar el mes como un arco: sembrar, sostener, agradecer y soltar. Con práctica de escritura por lección.",
    level: "Intermedio",
    lessons: [
      {
        id: "ciclos-1",
        title: "La luna como calendario",
        minutes: 10,
        kind: "lectura",
        summary: "Fases, nombres y por qué el mes no empieza siempre igual.",
      },
      {
        id: "ciclos-2",
        title: "Sembrar una intención",
        minutes: 13,
        kind: "practica",
        summary: "De la intención difusa a una acción concreta de siete días.",
      },
      {
        id: "ciclos-3",
        title: "Sostener sin forzar",
        minutes: 12,
        kind: "audio",
        summary: "La parte del ciclo que casi nadie acompaña: el medio.",
      },
      {
        id: "ciclos-4",
        title: "Cerrar y agradecer",
        minutes: 9,
        kind: "practica",
        summary: "Un cierre breve para no arrastrar lo que ya terminó.",
      },
    ],
  },
] as const;

/** Todas las lecciones en orden de catálogo. */
export function allLessons(): Lesson[] {
  return COURSES.flatMap((course) => course.lessons);
}

export const TOTAL_LESSONS = COURSES.reduce((total, course) => total + course.lessons.length, 0);

export const TOTAL_MINUTES = COURSES.reduce(
  (total, course) => total + course.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
  0,
);

const LESSON_IDS = new Set(allLessons().map((lesson) => lesson.id));

export interface Progress {
  done: number;
  total: number;
  percent: number;
}

function progress(done: number, total: number): Progress {
  const safeDone = Math.max(0, Math.min(done, total));
  return {
    done: safeDone,
    total,
    percent: total === 0 ? 0 : Math.round((safeDone / total) * 100),
  };
}

export function courseProgress(course: Course, completed: readonly string[]): Progress {
  const done = new Set(completed);
  return progress(course.lessons.filter((lesson) => done.has(lesson.id)).length, course.lessons.length);
}

export function overallProgress(completed: readonly string[]): Progress & { minutes: number } {
  const done = new Set(completed);
  const lessons = allLessons().filter((lesson) => done.has(lesson.id));
  return {
    ...progress(lessons.length, TOTAL_LESSONS),
    minutes: lessons.reduce((total, lesson) => total + lesson.minutes, 0),
  };
}

/**
 * Deja solo identificadores reales del catálogo, sin repetir y en orden de
 * catálogo. Acepta cualquier cosa: el avance vive en el navegador y puede
 * venir de una versión anterior.
 */
export function sanitizeCompleted(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const received = new Set(value.filter((item): item is string => typeof item === "string"));
  return allLessons()
    .filter((lesson) => received.has(lesson.id))
    .map((lesson) => lesson.id);
}

/** Marca/desmarca una lección y devuelve la lista saneada. */
export function toggleLesson(completed: readonly string[], lessonId: string): string[] {
  if (!LESSON_IDS.has(lessonId)) return sanitizeCompleted(completed);
  const next = new Set(sanitizeCompleted(completed));
  if (next.has(lessonId)) next.delete(lessonId);
  else next.add(lessonId);
  return sanitizeCompleted([...next]);
}

/** Siguiente lección sin completar, en orden de catálogo (o `null` al terminar). */
export function nextLesson(
  completed: readonly string[],
): { course: Course; lesson: Lesson } | null {
  const done = new Set(completed);
  for (const course of COURSES) {
    const lesson = course.lessons.find((item) => !done.has(item.id));
    if (lesson) return { course, lesson };
  }
  return null;
}

const KIND_LABEL: Record<LessonKind, string> = {
  audio: "Audio",
  lectura: "Lectura",
  practica: "Práctica",
};

export function lessonKindLabel(kind: LessonKind): string {
  return KIND_LABEL[kind];
}
