import assert from "node:assert/strict";
import test from "node:test";

import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

/**
 * Academia (fase visual): catálogo y aritmética del avance.
 *
 * El avance vive en el navegador, así que el porcentaje solo puede contar
 * lecciones que existan de verdad en el catálogo.
 */
const {
  COURSES,
  TOTAL_LESSONS,
  TOTAL_MINUTES,
  allLessons,
  courseProgress,
  lessonKindLabel,
  nextLesson,
  overallProgress,
  sanitizeCompleted,
  toggleLesson,
} = await import("../lib/member/academia.ts");

test("el catálogo son tres cursos de cuatro lecciones", () => {
  assert.equal(COURSES.length, 3);
  for (const course of COURSES) {
    assert.equal(course.lessons.length, 4, course.slug);
    assert.ok(course.description.length > 40, course.slug);
  }
  assert.equal(TOTAL_LESSONS, 12);
  assert.equal(allLessons().length, 12);
  assert.ok(TOTAL_MINUTES > 100);
});

test("los identificadores de lección son únicos y llevan prefijo", () => {
  const ids = allLessons().map((lesson) => lesson.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const course of COURSES) {
    for (const lesson of course.lessons) {
      assert.ok(lesson.id.startsWith(`${course.slug}-`), lesson.id);
      assert.ok(lesson.minutes >= 5 && lesson.minutes <= 30, lesson.id);
      assert.ok(lesson.summary.length > 20, lesson.id);
    }
  }
});

test("sin lecciones el avance es cero, no indefinido", () => {
  const result = courseProgress(COURSES[0], []);
  assert.deepEqual(result, { done: 0, total: 4, percent: 0 });
  assert.deepEqual(overallProgress([]), { done: 0, total: 12, percent: 0, minutes: 0 });
});

test("el porcentaje se redondea por lección", () => {
  assert.equal(courseProgress(COURSES[0], ["fundamentos-1"]).percent, 25);
  assert.equal(courseProgress(COURSES[0], ["fundamentos-1", "fundamentos-2"]).percent, 50);
  assert.equal(courseProgress(COURSES[0], ["fundamentos-1", "fundamentos-2", "fundamentos-3"]).percent, 75);
});

test("el curso completo llega a 100 y suma sus minutos", () => {
  const ids = COURSES[0].lessons.map((lesson) => lesson.id);
  const course = courseProgress(COURSES[0], ids);
  assert.equal(course.percent, 100);
  const overall = overallProgress(ids);
  assert.equal(overall.done, 4);
  assert.equal(overall.percent, 33);
  assert.ok(overall.minutes > 0);
});

test("sanitizeCompleted descarta lo inventado y ordena por catálogo", () => {
  const result = sanitizeCompleted([
    "academia-inventada",
    42,
    null,
    "runas-3",
    "fundamentos-1",
    "runas-3",
  ]);
  assert.deepEqual(result, ["fundamentos-1", "runas-3"]);
  assert.deepEqual(sanitizeCompleted("nada"), []);
  assert.deepEqual(sanitizeCompleted(undefined), []);
});

test("toggleLesson añade, quita e ignora ids ajenos", () => {
  const once = toggleLesson([], "runas-2");
  assert.deepEqual(once, ["runas-2"]);
  assert.deepEqual(toggleLesson(once, "runas-2"), []);
  assert.deepEqual(toggleLesson(["runas-1"], "otra-cosa"), ["runas-1"]);
});

test("nextLesson avanza en orden y termina en null", () => {
  const first = nextLesson([]);
  assert.equal(first.course.slug, "fundamentos");
  assert.equal(first.lesson.id, "fundamentos-1");

  const second = nextLesson(["fundamentos-1"]);
  assert.equal(second.lesson.id, "fundamentos-2");

  const all = allLessons().map((lesson) => lesson.id);
  assert.equal(nextLesson(all), null);
});

test("las etiquetas de tipo de lección son legibles", () => {
  assert.equal(lessonKindLabel("audio"), "Audio");
  assert.equal(lessonKindLabel("lectura"), "Lectura");
  assert.equal(lessonKindLabel("practica"), "Práctica");
});
