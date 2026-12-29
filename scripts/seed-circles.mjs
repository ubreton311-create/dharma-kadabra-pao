/**
 * Seed de círculos reales · Fase lógica PR B.
 *
 * Siembra los ocho círculos editoriales que ya viven en la UI
 * (`lib/member/circles.ts`, fuente de verdad del contenido) con su primera
 * sesión y la consigna del día. Sin inventar participantes ni métricas:
 * cada círculo nace con 0 ocupantes en estado «En formación».
 *
 * Reglas:
 * - Idempotente: upsert por slug; la sesión solo se crea si el círculo no
 *   tiene ninguna; la consigna solo si aún no existe una con la fecha de hoy
 *   (hora de Tijuana). Correrlo dos veces no duplica nada.
 * - El cupo editorial («12 lugares», «Abierto») se acota al rango real
 *   6–10: el número menor entre lo editorial y 10, con mínimo 6.
 * - Requiere el esquema aplicado antes (`npx prisma db push`).
 * - `--report` solo lee: imprime el inventario actual de círculos.
 *
 * Uso:
 *   npm run seed:circles              # siembra/actualiza e imprime el resumen
 *   npm run seed:circles -- --report  # solo lee
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();
const reportOnly = process.argv.includes("--report");
const TZ = "America/Tijuana";

/* Fuente editorial: espejo de `CIRCLES` en lib/member/circles.ts. */
const CIRCULOS = [
  {
    slug: "luna-nueva", name: "Círculo de Luna Nueva", theme: "Intención y siembra",
    description: "Abrimos el ciclo con una pregunta sencilla: qué quieres cuidar este mes. Escribimos, respiramos y compartimos una sola intención.",
    facilitatorName: "Paola", weekday: 0, startTime: "19:00", durationMinutes: 75, mode: "En línea", seats: "12 lugares",
  },
  {
    slug: "luna-llena", name: "Círculo de Luna Llena", theme: "Gratitud y cierre",
    description: "Revisamos lo sembrado, agradecemos lo que llegó y soltamos lo que ya cumplió su función. Con meditación guiada al final.",
    facilitatorName: "Paola", weekday: 3, startTime: "20:00", durationMinutes: 75, mode: "En línea", seats: "12 lugares",
  },
  {
    slug: "runas", name: "Runas: el alfabeto del norte", theme: "Estudio y práctica",
    description: "Una runa por sesión: su forma, su historia y una tirada de tres para llevar a la semana. Trae tu cuaderno.",
    facilitatorName: "Paola", weekday: 2, startTime: "19:30", durationMinutes: 60, mode: "En línea", seats: "16 lugares",
  },
  {
    slug: "tarot", name: "Tarot sin miedo", theme: "Lectura consciente",
    description: "Practicamos lecturas en parejas con preguntas abiertas. Sin predicciones: símbolos que ayudan a decidir mejor.",
    facilitatorName: "Mariana", weekday: 4, startTime: "19:00", durationMinutes: 90, mode: "En línea", seats: "10 lugares",
  },
  {
    slug: "respirar", name: "Respirar antes de decidir", theme: "Calma y presencia",
    description: "Veinte minutos de respiración guiada y diez de silencio compartido. Se puede entrar con la cámara apagada.",
    facilitatorName: "Paola", weekday: 1, startTime: "08:00", durationMinutes: 30, mode: "En línea", seats: "Abierto",
  },
  {
    slug: "bitacora-compartida", name: "La bitácora compartida", theme: "Escritura y palabra",
    description: "Escribimos a partir de una consigna y leemos en voz alta lo que queramos compartir. Nadie comenta: solo escuchamos.",
    facilitatorName: "Mariana", weekday: 6, startTime: "10:00", durationMinutes: 60, mode: "En línea", seats: "14 lugares",
  },
  {
    slug: "ancestras", name: "Voces de las ancestras", theme: "Círculo de palabra",
    description: "Un tema por mes y una ronda de palabra. Sin consejos no pedidos: cada quien cuenta lo suyo y el círculo sostiene.",
    facilitatorName: "Paola", weekday: 5, startTime: "19:30", durationMinutes: 90, mode: "En línea", seats: "12 lugares",
  },
  {
    slug: "herbolaria", name: "Herbolaria de cocina", theme: "Ritual en casa",
    description: "Plantas que ya tienes en la alacena: infusiones, baños y aromas para acompañar el día. Con ficha para imprimir.",
    facilitatorName: "Mariana", weekday: 6, startTime: "12:00", durationMinutes: 60, mode: "Presencial", seats: "8 lugares",
  },
];

/** Consignas del día: espejo de `CIRCLE_PROMPTS`/`promptOfDay` (lib/member/circles.ts). */
const CONSIGNAS = [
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
];

/* ---------------- zona horaria (mismo cálculo que lib/member/circles.ts) ---------------- */

const FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", weekday: "short",
});
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function partes(date) {
  const out = {};
  for (const p of FORMATTER.formatToParts(date)) if (p.type !== "literal") out[p.type] = p.value;
  return {
    year: Number(out.year), month: Number(out.month), day: Number(out.day),
    hour: Number(out.hour) % 24, minute: Number(out.minute), weekday: WEEKDAY[out.weekday] ?? 0,
  };
}

function offsetMinutos(date) {
  const p = partes(date);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - date.getTime()) / 60000);
}

function zonedTimeToUtc(year, month, day, hour, minute) {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const first = new Date(naive - offsetMinutos(new Date(naive)) * 60000);
  return new Date(naive - offsetMinutos(first) * 60000);
}

function dateKey(date) {
  const p = partes(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function proximaSesionUtc(circulo, from) {
  const [hour, minute] = circulo.startTime.split(":").map(Number);
  const local = partes(from);
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + offset));
    if (day.getUTCDay() !== circulo.weekday) continue;
    const at = zonedTimeToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hour, minute);
    if (at.getTime() > from.getTime()) return at;
  }
  return zonedTimeToUtc(local.year, local.month, local.day + 7, hour, minute);
}

function consignaDeHoy(date) {
  const p = partes(date);
  const dayNumber = Math.floor(Date.UTC(p.year, p.month - 1, p.day) / 86400000);
  const index = ((dayNumber % CONSIGNAS.length) + CONSIGNAS.length) % CONSIGNAS.length;
  return CONSIGNAS[index];
}

/** Cupo real: el número editorial acotado a 6–10 («Abierto» = 10). */
function capacidadDe(seats) {
  const n = Number.parseInt(seats, 10);
  if (!Number.isFinite(n)) return 10;
  return Math.min(10, Math.max(6, n));
}

/* ----------------------------------- siembra ---------------------------------- */

const ahora = new Date();
const hoyKey = dateKey(ahora);
const consignaHoy = consignaDeHoy(ahora);

async function resumen() {
  const circulos = await prisma.circle.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: { select: { participants: true, sessions: true, prompts: true } },
    },
  });
  console.log(`[seed:circles] ${circulos.length} círculos en la base ${reportOnly ? "(solo lectura)" : ""}:`);
  for (const c of circulos) {
    console.log(
      `  ${c.slug} · ${c.city || "—"} · ${c.timezone} · cupo ${c.capacity} (${c._count.participants} ocupantes) · ${c._count.sessions} sesiones · ${c._count.prompts} consignas · ${c.status}`,
    );
  }
  return circulos;
}

if (reportOnly) {
  await resumen();
} else {
  for (const editorial of CIRCULOS) {
    const datos = {
      name: editorial.name,
      theme: editorial.theme,
      description: editorial.description,
      city: "Tijuana",
      timezone: TZ,
      capacity: capacidadDe(editorial.seats),
      facilitatorName: editorial.facilitatorName,
      mode: editorial.mode,
      durationMinutes: editorial.durationMinutes,
      isPublic: true,
    };
    const circulo = await prisma.circle.upsert({
      where: { slug: editorial.slug },
      create: { slug: editorial.slug, ...datos, status: "FORMING" },
      update: datos,
    });

    const sesiones = await prisma.circleSession.count({ where: { circleId: circulo.id } });
    if (sesiones === 0) {
      const startsAt = proximaSesionUtc(editorial, ahora);
      await prisma.circleSession.create({
        data: {
          circleId: circulo.id,
          title: editorial.name,
          notes: "",
          startsAt,
          endsAt: new Date(startsAt.getTime() + editorial.durationMinutes * 60000),
          modality: editorial.mode,
          meetingUrl: "",
          createdById: null,
        },
      });
    }

    const consigna = await prisma.circlePrompt.findFirst({
      where: { circleId: circulo.id, dateKey: hoyKey },
      select: { id: true },
    });
    if (!consigna) {
      await prisma.circlePrompt.create({
        data: { circleId: circulo.id, text: consignaHoy, dateKey: hoyKey, createdById: null },
      });
    }
  }
  await resumen();
}

await prisma.$disconnect();
