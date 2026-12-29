/**
 * Círculos · Dharma Kadabra 2027
 *
 * Catálogo editorial de los encuentros del espacio de miembro. Esta fase es
 * **visual**: los círculos viven aquí como contenido tipado (nombre, tema,
 * guía, día y hora) y la página calcula la próxima sesión en la zona horaria
 * de Tijuana. En Fase 3 el catálogo se moverá a `Circle` (modelo reservado en
 * el Apéndice Operativo §3) sin cambiar la forma de los datos que consume la
 * interfaz.
 *
 * Todo el módulo es puro y determinista: recibe la fecha `from` en lugar de
 * leer el reloj, para poder probar el cambio de horario de verano.
 */

export const CIRCLE_TIME_ZONE = "America/Tijuana";

export type CircleMode = "En línea" | "Presencial";

export interface Circle {
  slug: string;
  name: string;
  /** Tema en dos o tres palabras, para la etiqueta de la tarjeta. */
  theme: string;
  /** Qué se hace en la sesión, en una frase. */
  description: string;
  guide: string;
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
  /** Hora local de Tijuana, `HH:MM` en 24 h. */
  startTime: string;
  durationMinutes: number;
  mode: CircleMode;
  seats: string;
}

/**
 * Ocho círculos. Los de luna siguen el calendario lunar (aquí se declara su día
 * habitual; el equipo editorial ajusta la fecha exacta de cada ciclo).
 */
export const CIRCLES: readonly Circle[] = [
  {
    slug: "luna-nueva",
    name: "Círculo de Luna Nueva",
    theme: "Intención y siembra",
    description:
      "Abrimos el ciclo con una pregunta sencilla: qué quieres cuidar este mes. Escribimos, respiramos y compartimos una sola intención.",
    guide: "Paola",
    weekday: 0,
    startTime: "19:00",
    durationMinutes: 75,
    mode: "En línea",
    seats: "12 lugares",
  },
  {
    slug: "luna-llena",
    name: "Círculo de Luna Llena",
    theme: "Gratitud y cierre",
    description:
      "Revisamos lo sembrado, agradecemos lo que llegó y soltamos lo que ya cumplió su función. Con meditación guiada al final.",
    guide: "Paola",
    weekday: 3,
    startTime: "20:00",
    durationMinutes: 75,
    mode: "En línea",
    seats: "12 lugares",
  },
  {
    slug: "runas",
    name: "Runas: el alfabeto del norte",
    theme: "Estudio y práctica",
    description:
      "Una runa por sesión: su forma, su historia y una tirada de tres para llevar a la semana. Trae tu cuaderno.",
    guide: "Paola",
    weekday: 2,
    startTime: "19:30",
    durationMinutes: 60,
    mode: "En línea",
    seats: "16 lugares",
  },
  {
    slug: "tarot",
    name: "Tarot sin miedo",
    theme: "Lectura consciente",
    description:
      "Practicamos lecturas en parejas con preguntas abiertas. Sin predicciones: símbolos que ayudan a decidir mejor.",
    guide: "Mariana",
    weekday: 4,
    startTime: "19:00",
    durationMinutes: 90,
    mode: "En línea",
    seats: "10 lugares",
  },
  {
    slug: "respirar",
    name: "Respirar antes de decidir",
    theme: "Calma y presencia",
    description:
      "Veinte minutos de respiración guiada y diez de silencio compartido. Se puede entrar con la cámara apagada.",
    guide: "Paola",
    weekday: 1,
    startTime: "08:00",
    durationMinutes: 30,
    mode: "En línea",
    seats: "Abierto",
  },
  {
    slug: "bitacora-compartida",
    name: "La bitácora compartida",
    theme: "Escritura y palabra",
    description:
      "Escribimos a partir de una consigna y leemos en voz alta lo que queramos compartir. Nadie comenta: solo escuchamos.",
    guide: "Mariana",
    weekday: 6,
    startTime: "10:00",
    durationMinutes: 60,
    mode: "En línea",
    seats: "14 lugares",
  },
  {
    slug: "ancestras",
    name: "Voces de las ancestras",
    theme: "Círculo de palabra",
    description:
      "Un tema por mes y una ronda de palabra. Sin consejos no pedidos: cada quien cuenta lo suyo y el círculo sostiene.",
    guide: "Paola",
    weekday: 5,
    startTime: "19:30",
    durationMinutes: 90,
    mode: "En línea",
    seats: "12 lugares",
  },
  {
    slug: "herbolaria",
    name: "Herbolaria de cocina",
    theme: "Ritual en casa",
    description:
      "Plantas que ya tienes en la alacena: infusiones, baños y aromas para acompañar el día. Con ficha para imprimir.",
    guide: "Mariana",
    weekday: 6,
    startTime: "12:00",
    durationMinutes: 60,
    mode: "Presencial",
    seats: "8 lugares",
  },
] as const;

/* -------------------------------------------------------------------------- */
/*  Zona horaria                                                              */
/* -------------------------------------------------------------------------- */

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
}

const PARTS_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: CIRCLE_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
});

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Partes de una fecha tal como se leen en Tijuana. */
export function zonedParts(date: Date): ZonedParts {
  const parts: Record<string, string> = {};
  for (const part of PARTS_FORMATTER.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  const weekday = WEEKDAY_INDEX[parts.weekday] ?? 0;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    weekday,
  };
}

/** Desfase de Tijuana respecto a UTC en minutos (negativo). */
export function tijuanaOffsetMinutes(date: Date): number {
  const parts = zonedParts(date);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((asUtc - date.getTime()) / 60000);
}

/**
 * Convierte una fecha/hora local de Tijuana al instante UTC.
 *
 * Se resuelve en dos pasadas: la primera con el desfase del instante ingenuo y
 * la segunda con el desfase ya corregido, que es lo que hace falta cuando la
 * fecha cae del otro lado del cambio de horario (marzo y noviembre).
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const first = new Date(naive - tijuanaOffsetMinutes(new Date(naive)) * 60000);
  return new Date(naive - tijuanaOffsetMinutes(first) * 60000);
}

/** Clave de día local (`2027-03-01`), para comparar «hoy» y «mañana». */
export function localDateKey(date: Date): string {
  const parts = zonedParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

/* -------------------------------------------------------------------------- */
/*  Próxima sesión                                                            */
/* -------------------------------------------------------------------------- */

/** Próxima vez que se abre este círculo, a partir de `from`. */
export function nextSessionAt(circle: Circle, from: Date): Date {
  const [hour, minute] = circle.startTime.split(":").map((value) => Number(value));
  const local = zonedParts(from);

  for (let offset = 0; offset <= 7; offset += 1) {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + offset));
    if (day.getUTCDay() !== circle.weekday) continue;
    const at = zonedTimeToUtc(
      day.getUTCFullYear(),
      day.getUTCMonth() + 1,
      day.getUTCDate(),
      hour,
      minute,
    );
    if (at.getTime() > from.getTime()) return at;
  }

  // Inalcanzable con `weekday` válido (0–6): el bucle siempre encuentra el día.
  return zonedTimeToUtc(local.year, local.month, local.day + 7, hour, minute);
}

export type CircleWithSession = Circle & { nextSession: Date };

/** Todos los círculos con su próxima sesión, ordenados por cercanía. */
export function circleSchedule(from: Date): CircleWithSession[] {
  return CIRCLES.map((circle) => ({ ...circle, nextSession: nextSessionAt(circle, from) })).sort(
    (a, b) => a.nextSession.getTime() - b.nextSession.getTime() || a.name.localeCompare(b.name, "es"),
  );
}

/** La siguiente sesión de todo el programa (o `null` si no hay círculos). */
export function nextCircleSession(from: Date): CircleWithSession | null {
  return circleSchedule(from)[0] ?? null;
}

const TIME_FORMATTER = new Intl.DateTimeFormat("es-MX", {
  timeZone: CIRCLE_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat("es-MX", {
  timeZone: CIRCLE_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** `19:00` en hora de Tijuana. */
export function formatCircleTime(at: Date): string {
  return TIME_FORMATTER.format(at).replace(/^24:/, "00:");
}

/** «Hoy», «Mañana» o «jueves 8 de enero», en hora de Tijuana. */
export function formatCircleDay(at: Date, from: Date): string {
  const target = localDateKey(at);
  const today = localDateKey(from);
  if (target === today) return "Hoy";
  const tomorrow = new Date(from.getTime() + 86400000);
  if (target === localDateKey(tomorrow)) return "Mañana";
  const label = LONG_DATE_FORMATTER.format(at);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Etiqueta compacta: «Hoy · 19:00». */
export function formatSessionLabel(at: Date, from: Date): string {
  return `${formatCircleDay(at, from)} · ${formatCircleTime(at)}`;
}

/** Días completos que faltan (0 = hoy), en calendario local. */
export function daysUntil(at: Date, from: Date): number {
  const [ty, tm, td] = localDateKey(at).split("-").map(Number);
  const [fy, fm, fd] = localDateKey(from).split("-").map(Number);
  const target = Date.UTC(ty, tm - 1, td);
  const origin = Date.UTC(fy, fm - 1, fd);
  return Math.max(0, Math.round((target - origin) / 86400000));
}

/* -------------------------------------------------------------------------- */
/*  Prompt del día                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Consignas del círculo. Se sirven de una en una, siempre la misma durante el
 * día natural (hora de Tijuana) para que dos personas que abren la página a la
 * misma hora lean lo mismo.
 */
export const CIRCLE_PROMPTS: readonly string[] = [
  "¿Qué estás sosteniendo que ya podría descansar?",
  "Nombra una cosa pequeña que hoy salió bien.",
  "¿A quién le debes una conversación tranquila?",
  "¿Qué parte de tu semana necesita más silencio?",
  "Escribe una intención que quepa en una sola línea.",
  "¿Qué aprendiste de la última vez que dijiste que no?",
  "¿Qué te gustaría recordar dentro de un año?",
  "¿Dónde notaste hoy tu cuerpo antes que tu cabeza?",
  "¿Qué estás esperando que ya empezó?",
  "Agradece algo que no dependió de ti.",
  "¿Qué límite te haría bien nombrar en voz alta?",
  "¿Qué ritual cotidiano te devuelve al centro?",
] as const;

/** Consigna del día: misma para todo el mundo, cambia a medianoche local. */
export function promptOfDay(date: Date): string {
  const parts = zonedParts(date);
  const dayNumber = Math.floor(
    Date.UTC(parts.year, parts.month - 1, parts.day) / 86400000,
  );
  const index = ((dayNumber % CIRCLE_PROMPTS.length) + CIRCLE_PROMPTS.length) % CIRCLE_PROMPTS.length;
  return CIRCLE_PROMPTS[index];
}

/** Nombre del día en español para la ficha del círculo. */
export function circleWeekdayLabel(circle: Circle): string {
  const reference = new Date(Date.UTC(2027, 0, 3 + circle.weekday)); // domingo 3 ene 2027
  const label = new Intl.DateTimeFormat("es-MX", {
    timeZone: "UTC",
    weekday: "long",
  }).format(reference);
  return `${label.charAt(0).toUpperCase()}${label.slice(1)} · ${circle.startTime}`;
}
