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
 * Círculos (fase visual).
 *
 * El cálculo de la próxima sesión es lo único con lógica real: vive en la zona
 * horaria de Tijuana y tiene que sobrevivir al cambio de horario de verano.
 */
const {
  CIRCLES,
  CIRCLE_PROMPTS,
  circleSchedule,
  circleWeekdayLabel,
  daysUntil,
  formatCircleDay,
  formatCircleTime,
  formatSessionLabel,
  localDateKey,
  nextCircleSession,
  nextSessionAt,
  promptOfDay,
  tijuanaOffsetMinutes,
  zonedTimeToUtc,
} = await import("../lib/member/circles.ts");

const circle = (slug) => CIRCLES.find((item) => item.slug === slug);

test("el catálogo tiene ocho círculos con slug único", () => {
  assert.equal(CIRCLES.length, 8);
  const slugs = CIRCLES.map((item) => item.slug);
  assert.equal(new Set(slugs).size, slugs.length);
});

test("cada círculo declara día, hora, duración y guía", () => {
  for (const item of CIRCLES) {
    assert.ok(Number.isInteger(item.weekday) && item.weekday >= 0 && item.weekday <= 6, item.slug);
    assert.match(item.startTime, /^([01]\d|2[0-3]):[0-5]\d$/, item.slug);
    assert.ok(item.durationMinutes >= 20 && item.durationMinutes <= 120, item.slug);
    assert.ok(item.guide.length > 0, item.slug);
    assert.ok(item.description.length > 40, item.slug);
  }
});

test("la próxima sesión cae en el día declarado y en el futuro", () => {
  const from = new Date("2026-01-05T00:00:00Z"); // domingo 4 ene, 16:00 en Tijuana
  const at = nextSessionAt(circle("luna-nueva"), from);
  assert.equal(at.toISOString(), "2026-01-05T03:00:00.000Z"); // domingo 19:00 PST
  assert.ok(at.getTime() > from.getTime());
});

test("un círculo que ya pasó hoy salta a la semana siguiente", () => {
  const from = new Date("2026-01-05T04:00:00Z"); // domingo 4 ene, 20:00 en Tijuana
  const at = nextSessionAt(circle("luna-nueva"), from);
  assert.equal(at.toISOString(), "2026-01-12T03:00:00.000Z");
});

test("el cambio de horario de verano se respeta", () => {
  // Domingo 8 de marzo de 2026: Tijuana entra en PDT (UTC-7).
  const from = new Date("2026-03-08T00:00:00Z"); // sábado 7, 16:00 PST
  const at = nextSessionAt(circle("luna-nueva"), from);
  assert.equal(at.toISOString(), "2026-03-09T02:00:00.000Z"); // domingo 19:00 PDT
  assert.equal(tijuanaOffsetMinutes(new Date("2026-03-08T00:00:00Z")), -480);
  assert.equal(tijuanaOffsetMinutes(new Date("2026-03-09T02:00:00Z")), -420);
});

test("de vuelta al horario de invierno también cuadra", () => {
  // Domingo 1 de noviembre de 2026: vuelve PST (UTC-8).
  const from = new Date("2026-11-01T00:00:00Z"); // sábado 31 oct, 17:00 PDT
  const at = nextSessionAt(circle("luna-nueva"), from);
  assert.equal(at.toISOString(), "2026-11-02T03:00:00.000Z"); // domingo 19:00 PST
});

test("la agenda ordena por cercanía y devuelve la primera", () => {
  const from = new Date("2026-01-05T00:00:00Z");
  const schedule = circleSchedule(from);
  assert.equal(schedule.length, 8);
  for (let index = 1; index < schedule.length; index += 1) {
    assert.ok(schedule[index - 1].nextSession <= schedule[index].nextSession);
  }
  assert.equal(nextCircleSession(from).slug, schedule[0].slug);
});

test("las etiquetas distinguen hoy, mañana y otra fecha", () => {
  const from = new Date("2026-01-05T00:00:00Z"); // domingo 16:00 en Tijuana
  const later = new Date("2026-01-05T02:00:00Z"); // domingo 18:00
  const tomorrow = new Date("2026-01-06T02:00:00Z"); // lunes 18:00
  const nextWeek = new Date("2026-01-12T03:00:00Z"); // domingo siguiente

  assert.equal(formatCircleDay(later, from), "Hoy");
  assert.equal(formatCircleTime(later), "18:00");
  assert.equal(formatCircleDay(tomorrow, from), "Mañana");
  assert.match(formatSessionLabel(later, from), /^Hoy · 18:00$/);
  assert.match(formatCircleDay(nextWeek, from), /Enero/i);
});

test("daysUntil cuenta días de calendario local", () => {
  const from = new Date("2026-01-05T00:00:00Z");
  assert.equal(daysUntil(new Date("2026-01-05T02:00:00Z"), from), 0);
  assert.equal(daysUntil(new Date("2026-01-07T02:00:00Z"), from), 2);
  assert.equal(daysUntil(new Date("2026-01-01T02:00:00Z"), from), 0);
});

test("la consigna del día es estable y sale del catálogo", () => {
  const morning = new Date("2027-03-01T16:00:00Z");
  const night = new Date("2027-03-01T23:30:00Z");
  assert.equal(promptOfDay(morning), promptOfDay(night));
  assert.ok(CIRCLE_PROMPTS.includes(promptOfDay(morning)));
  assert.notEqual(promptOfDay(morning), promptOfDay(new Date("2027-03-02T16:00:00Z")));
});

test("la ficha del círculo muestra día y hora", () => {
  const label = circleWeekdayLabel(circle("runas"));
  assert.match(label, /19:30$/);
  assert.match(label, /^[A-ZÁÉÍÓÚ]/);
});

test("zonedTimeToUtc y localDateKey son coherentes", () => {
  const at = zonedTimeToUtc(2026, 7, 15, 19, 0);
  assert.equal(at.toISOString(), "2026-07-16T02:00:00.000Z");
  assert.equal(localDateKey(at), "2026-07-15");
});
