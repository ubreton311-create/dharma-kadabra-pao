/**
 * Formato legible · Red Holística · honestidad de datos (PR de pulido).
 *
 * Garantías:
 * - «$750 MXN» nunca se lee como centavos ni se inventa cifra;
 * - las zonas IANA nunca se muestran crudas: catálogo legible o
 *   «Zona horaria por confirmar»;
 * - conteos ausentes → «En formación» / «Por confirmar», jamás guiones;
 * - el seed de Casa Zen (Rosarito, B.C., México · anfitriona Valeria ·
 *   Cena de conexión $750 MXN · copa $150 MXN) se mantiene en el catálogo.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const RAIZ = new URL("../", import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, RAIZ), "utf8");

const { timeZoneLabel, timeZoneConocida, formatMxn, formatEventDate, countOr } =
  await import("../lib/red-holistica/format.ts");

test("precios MXN: sin decimales inventados, con moneda explícita", () => {
  assert.equal(formatMxn(750), "$750 MXN");
  assert.equal(formatMxn(150), "$150 MXN");
  assert.equal(formatMxn(1200), "$1,200 MXN");
  assert.equal(formatMxn(750.5), "$750.50 MXN");
  assert.equal(formatMxn(null), "Por confirmar");
  assert.equal(formatMxn(undefined), "Por confirmar");
  assert.equal(formatMxn(Number.NaN), "Por confirmar");
  /* Nunca guiones ni un «$90» para la cena de Casa Zen. */
  assert.notEqual(formatMxn(750), "$90 MXN");
  assert.ok(!formatMxn(750).includes("$90"));
});

test("zonas horarias: IANA nunca se imprime cruda", () => {
  assert.equal(timeZoneLabel("America/Tijuana"), "Hora de Tijuana");
  assert.equal(timeZoneLabel("America/Mexico_City"), "Hora del centro de México");
  assert.equal(timeZoneLabel("America/Merida"), "Hora de Mérida");
  assert.equal(timeZoneLabel("Europe/Madrid"), "Hora de Madrid");
  /* Desconocidas o inventadas: nunca el identificador crudo. */
  assert.equal(timeZoneLabel("America/Merida_City"), "Zona horaria por confirmar");
  assert.equal(timeZoneLabel("America/Mitzel"), "Zona horaria por confirmar");
  assert.equal(timeZoneLabel(""), "Zona horaria por confirmar");
  assert.equal(timeZoneLabel(null), "Zona horaria por confirmar");
  assert.equal(timeZoneLabel(undefined), "Zona horaria por confirmar");
  assert.equal(timeZoneConocida("America/Tijuana"), true);
  assert.equal(timeZoneConocida("America/Merida_City"), false);
  assert.equal(timeZoneConocida(""), false);
});

test("fecha y hora local: desconocida o sin zona → «Fecha por confirmar»", () => {
  assert.equal(formatEventDate(null, "America/Tijuana"), "Fecha por confirmar");
  assert.equal(formatEventDate("2026-12-31T19:00:00Z", "America/Merida_City"), "Fecha por confirmar");
  assert.equal(formatEventDate("basura", "America/Tijuana"), "Fecha por confirmar");
  /* Una conocida produce fecha legible, nunca «America/Tijuana». */
  const texto = formatEventDate("2026-12-31T19:00:00Z", "America/Tijuana");
  assert.ok(!texto.includes("America/Tijuana"));
  assert.ok(/2026/.test(texto));
});

test("conteos: ausentes o cero → fallback honesto, nunca guiones", () => {
  assert.equal(countOr(null, "En formación"), "En formación");
  assert.equal(countOr(0, "En formación"), "En formación");
  assert.equal(countOr(Number.NaN, "Por confirmar"), "Por confirmar");
  assert.equal(countOr(24, "En formación"), "24");
  assert.equal(countOr(1200, "En formación"), "1,200");
});

test("seed Casa Zen: Rosarito, B.C., México · anfitriona · $750 / $150 MXN", () => {
  const seed = leer("scripts/seed-holistica.mjs");
  /* Anfitriona y ubicación real, no placeholders. */
  assert.match(seed, /Casa Zen/);
  assert.match(seed, /Rosarito/i);
  assert.match(seed, /Baja California/i);
  assert.match(seed, /hostName: "Elena"/);
  /* Aportaciones exactas de la cena y la copa. */
  assert.match(seed, /\$?750/);
  assert.match(seed, /\$?150/);
  assert.ok(!/\$90\b/.test(seed.split("Casa Zen")[1]?.slice(0, 4000) ?? ""), "Casa Zen nunca con $90");
  const eco = leer("components/red-holistica/ecosistema-data.ts");
  /* El precio de la tarjeta pasa por formatMxn y la etiqueta es «Aportación». */
  assert.match(eco, /formatMxn/);
  assert.match(eco, /"Aportación"/);
});

test("los esquemas aceptan solo zonas IANA reales (Catálogo Intl)", () => {
  const eco = leer("lib/holistica/ecosistema.ts");
  const match = leer("lib/holistica/match.ts");
  assert.match(eco, /esZonaIanaValida/);
  assert.match(match, /Intl\.DateTimeFormat\("es-MX", \{ timeZone: valor \}\)/);
  /* El validador de red-holistica usa el catálogo IANA vía Intl, no regex solo. */
  assert.ok(!/Mitzel|Merida_City/.test(eco + match), "ningún id inventado sobrevive en los esquemas");
});
