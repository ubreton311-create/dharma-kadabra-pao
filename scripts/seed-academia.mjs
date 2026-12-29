/**
 * Seed de la Academia · Fase lógica PR C.
 *
 * Siembra los tres cursos y doce lecciones del catálogo editorial
 * (`lib/member/academia.ts`, fuente de verdad del contenido) con slugs
 * estables. Sin inscripciones ni progreso inventados: cada curso nace
 * con 0 alumnas.
 *
 * Decisiones de siembra (revisables en el dashboard):
 * - Categoría por curso: fundamentos→Espiritualidad, runas→Mente,
 *   ciclos→Cuerpo (el catálogo editorial no traía categoría).
 * - `fundamentos` es gratuito; `runas` y `ciclos` son premium
 *   (`ACADEMIA_ACCESS`), con su primera lección como muestra gratuita.
 * - Un módulo por curso («El recorrido»): el catálogo no agrupaba por
 *   módulos; el contenido de cada lección nace con su resumen editorial.
 *
 * Idempotente: upsert por slug de curso/lección; el módulo se reaprovecha
 * por posición. `--report` solo lee.
 *
 * Uso:
 *   npm run seed:academia              # siembra/actualiza e imprime el resumen
 *   npm run seed:academia -- --report  # solo lectura
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();
const reportOnly = process.argv.includes("--report");

/* Espejo de `COURSES` en lib/member/academia.ts (+ decisiones de arriba). */
const CURSOS = [
  {
    slug: "fundamentos",
    title: "Fundamentos del",
    accent: "símbolo",
    description:
      "Cómo se lee una imagen simbólica sin convertirlo en una predicción. Cuatro lecciones para empezar con el pie derecho.",
    level: "Inicial",
    category: "Espiritualidad",
    isFree: true,
    lessons: [
      { slug: "fundamentos-1", title: "Qué es una lectura simbólica", minutes: 9, kind: "lectura", summary: "La diferencia entre adivinar y acompañar una decisión." },
      { slug: "fundamentos-2", title: "La pregunta antes de la tirada", minutes: 12, kind: "practica", summary: "Cómo formular una pregunta que abra en lugar de cerrar." },
      { slug: "fundamentos-3", title: "Tres símbolos que se repiten", minutes: 11, kind: "audio", summary: "Agua, umbral y semilla: lo que aparece cuando algo se mueve." },
      { slug: "fundamentos-4", title: "Cerrar una lectura", minutes: 8, kind: "lectura", summary: "Devolver la decisión a quien consulta, sin dejarla en el aire." },
    ],
  },
  {
    slug: "runas",
    title: "Runas, letra a",
    accent: "letra",
    description:
      "El alfabeto del norte contado como lo que es: un sistema de escritura con historia. Sin atajos de manual de aeropuerto.",
    level: "Inicial",
    category: "Mente",
    isFree: false,
    lessons: [
      { slug: "runas-1", title: "De dónde vienen las runas", minutes: 14, kind: "lectura", summary: "Piedras, madera y memoria: el contexto antes del significado." },
      { slug: "runas-2", title: "El primer aett", minutes: 16, kind: "audio", summary: "Ocho runas, una por una, con su forma y su nombre." },
      { slug: "runas-3", title: "Tirada de tres", minutes: 10, kind: "practica", summary: "Una estructura simple para ordenar una pregunta compleja." },
      { slug: "runas-4", title: "Lo que las runas no hacen", minutes: 7, kind: "lectura", summary: "Límites, ética y por qué no se leen para terceros sin permiso." },
    ],
  },
  {
    slug: "ciclos",
    title: "Vivir en",
    accent: "ciclos",
    description:
      "Un curso para mirar el mes como un arco: sembrar, sostener, agradecer y soltar. Con práctica de escritura por lección.",
    level: "Intermedio",
    category: "Cuerpo",
    isFree: false,
    lessons: [
      { slug: "ciclos-1", title: "La luna como calendario", minutes: 10, kind: "lectura", summary: "Fases, nombres y por qué el mes no empieza siempre igual." },
      { slug: "ciclos-2", title: "Sembrar una intención", minutes: 13, kind: "practica", summary: "De la intención difusa a una acción concreta de siete días." },
      { slug: "ciclos-3", title: "Sostener sin forzar", minutes: 12, kind: "audio", summary: "La parte del ciclo que casi nadie acompaña: el medio." },
      { slug: "ciclos-4", title: "Cerrar y agradecer", minutes: 9, kind: "practica", summary: "Un cierre breve para no arrastrar lo que ya terminó." },
    ],
  },
];

const MODULO_TITULO = "El recorrido";

async function resumen() {
  const cursos = await prisma.course.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      lessons: { select: { minutes: true } },
      _count: { select: { enrollments: true, modules: true } },
    },
  });
  console.log(`[seed:academia] ${cursos.length} cursos en la base ${reportOnly ? "(solo lectura)" : ""}:`);
  for (const c of cursos) {
    const minutos = c.lessons.reduce((s, l) => s + l.minutes, 0);
    console.log(
      `  ${c.slug} · ${c.category || "—"} · ${c.isFree ? "gratuito" : "premium"} · ${c.status} · ${c.lessons.length} lecciones (${minutos} min) · ${c._count.modules} módulos · ${c._count.enrollments} inscripciones`,
    );
  }
  return cursos;
}

if (reportOnly) {
  await resumen();
} else {
  for (const editorial of CURSOS) {
    const datosCurso = {
      title: editorial.title,
      accent: editorial.accent,
      description: editorial.description,
      level: editorial.level,
      category: editorial.category,
      isFree: editorial.isFree,
    };
    const curso = await prisma.course.upsert({
      where: { slug: editorial.slug },
      create: { slug: editorial.slug, ...datosCurso, status: "PUBLISHED" },
      update: datosCurso,
    });

    let modulo = await prisma.courseModule.findFirst({
      where: { courseId: curso.id, position: 0 },
      select: { id: true },
    });
    if (!modulo) {
      modulo = await prisma.courseModule.create({
        data: { courseId: curso.id, title: MODULO_TITULO, position: 0 },
        select: { id: true },
      });
    } else {
      await prisma.courseModule.update({
        where: { id: modulo.id },
        data: { title: MODULO_TITULO },
      });
    }

    for (const [index, leccion] of editorial.lessons.entries()) {
      const datos = {
        moduleId: modulo.id,
        courseId: curso.id,
        title: leccion.title,
        summary: leccion.summary,
        content: leccion.summary,
        kind: leccion.kind,
        minutes: leccion.minutes,
        position: index + 1,
        isFreePreview: !editorial.isFree && index === 0,
      };
      await prisma.lesson.upsert({
        where: { slug: leccion.slug },
        create: { slug: leccion.slug, ...datos },
        update: datos,
      });
    }
  }
  await resumen();
}

await prisma.$disconnect();
