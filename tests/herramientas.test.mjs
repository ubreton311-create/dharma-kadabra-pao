/**
 * PR 7B · Herramientas gratuitas (lead magnets públicos).
 *
 * Protegemos:
 * 1. Quiz: puntuación, desempate determinista y mapeo a las cuatro intenciones.
 * 2. Respuestas incompletas o inválidas no producen resultado inventado.
 * 3. Test de necesidades: máximo tres, sin duplicados, sin ids desconocidos.
 * 4. Rueda, bitácora y catálogo: contenido completo y sin cifras inventadas.
 * 5. Rutas, endpoint anónimo y enlace desde Red Holística presentes en el código.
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

const quiz = await import("../lib/herramientas/quiz.ts");
const practicas = await import("../lib/herramientas/practicas.ts");
const rueda = await import("../lib/herramientas/rueda.ts");
const bitacora = await import("../lib/herramientas/bitacora.ts");
const catalogo = await import("../lib/herramientas/catalogo.ts");

/** Elige la opción de cada pregunta según una intención. */
function respuestasHacia(intencion) {
  const r = {};
  for (const p of quiz.PREGUNTAS_QUIZ) {
    r[p.id] = p.opciones.find((o) => o.intencion === intencion).id;
  }
  return r;
}

/* ------------------------------- quiz -------------------------------- */

test("cada pregunta tiene cuatro opciones, una por intención canónica", () => {
  assert.equal(quiz.PREGUNTAS_QUIZ.length, 5);
  for (const p of quiz.PREGUNTAS_QUIZ) {
    assert.equal(p.opciones.length, 4, p.id);
    assert.deepEqual(p.opciones.map((o) => o.intencion).sort(), [...quiz.INTENCIONES_QUIZ].sort(), p.id);
  }
});

test("respuestas consistentes llevan a la intención correspondiente", () => {
  for (const intencion of quiz.INTENCIONES_QUIZ) {
    const resultado = quiz.puntuarQuiz(respuestasHacia(intencion));
    assert.equal(resultado.intencion, intencion);
    assert.equal(resultado.puntajes[intencion], 5);
    assert.equal(resultado.etiqueta, quiz.ETIQUETA_INTENCION[intencion]);
  }
});

test("las etiquetas son las de la red: Amor consciente, Amistad y tribu, Propósito, Práctica y sanación", () => {
  assert.equal(quiz.ETIQUETA_INTENCION.amor, "Amor consciente");
  assert.equal(quiz.ETIQUETA_INTENCION.tribu, "Amistad y tribu");
  assert.equal(quiz.ETIQUETA_INTENCION.proposito, "Propósito");
  assert.equal(quiz.ETIQUETA_INTENCION.sanacion, "Práctica y sanación");
});

test("empate: gana la intención que va primero en el orden de la red (determinista)", () => {
  // 2 tribu + 2 propósito + 1 amor: empate tribu/propósito → tribu va antes en el orden.
  const r = {
    momento: "m2",
    tiempo: "t2",
    ayuda: "a3",
    ritmo: "r3",
    paso: "p1",
  };
  const resultado = quiz.puntuarQuiz(r);
  assert.equal(resultado.puntajes.tribu, 2);
  assert.equal(resultado.puntajes.proposito, 2);
  assert.equal(resultado.intencion, "tribu");
});

test("mezcla sin empate: gana la de mayor puntaje", () => {
  const r = { momento: "m4", tiempo: "t4", ayuda: "a4", ritmo: "r1", paso: "p4" };
  const resultado = quiz.puntuarQuiz(r);
  assert.equal(resultado.intencion, "sanacion");
  assert.equal(resultado.puntajes.sanacion, 4);
  assert.equal(resultado.puntajes.amor, 1);
});

test("respuestas incompletas no producen resultado inventado", () => {
  const parcial = respuestasHacia("amor");
  delete parcial.paso;
  assert.equal(quiz.puntuarQuiz(parcial), null);
  assert.equal(quiz.puntuarQuiz({}), null);
});

test("una opción inexistente invalida el quiz completo", () => {
  const r = respuestasHacia("tribu");
  r.momento = "inventada";
  assert.equal(quiz.puntuarQuiz(r), null);
});

test("el resultado enlaza a las anclas reales de la red: #match y #lista", () => {
  const resultado = quiz.puntuarQuiz(respuestasHacia("proposito"));
  const hrefs = resultado.ctas.map((c) => c.href);
  assert.ok(hrefs.includes("/red-holistica#match"));
  assert.ok(hrefs.includes("/red-holistica#lista"));
});

/* --------------------------- test de prácticas --------------------------- */

test("sin selección o con más de tres necesidades no hay resultado", () => {
  assert.equal(practicas.puntuarPracticas([]), null);
  assert.equal(practicas.puntuarPracticas(["duelo", "sueno", "soledad", "cuerpo"]), null);
});

test("ids desconocidos invalidan la selección", () => {
  assert.equal(practicas.puntuarPracticas(["duelo", "magia"]), null);
});

test("duplicados se colapsan y se respeta el orden de selección", () => {
  const resultado = practicas.puntuarPracticas(["sueno", "duelo", "sueno"]);
  assert.deepEqual(resultado.necesidades.map((n) => n.id), ["sueno", "duelo"]);
});

test("cada necesidad trae al menos tres prácticas y el resultado enlaza a constelación y casas", () => {
  for (const n of practicas.NECESIDADES_TEST) {
    assert.ok(n.practicas.length >= 3, n.id);
  }
  const resultado = practicas.puntuarPracticas(["ansiedad"]);
  const hrefs = resultado.ctas.map((c) => c.href);
  assert.ok(hrefs.includes("/red-holistica#constelacion"));
  assert.ok(hrefs.includes("/red-holistica#casas"));
});

test("el test siempre aclara que no es diagnóstico y muestra la línea de crisis", () => {
  const resultado = practicas.puntuarPracticas(["agotamiento"]);
  assert.match(resultado.nota, /no es un diagnóstico/i);
  assert.match(resultado.nota, /800-911-2000/);
});

/* ----------------------- rueda, bitácora y catálogo ----------------------- */

test("la rueda tiene ocho emociones únicas, cada una con práctica y pregunta", () => {
  assert.equal(rueda.EMOCIONES_RUEDA.length, 8);
  assert.equal(new Set(rueda.EMOCIONES_RUEDA.map((e) => e.id)).size, 8);
  for (const e of rueda.EMOCIONES_RUEDA) {
    assert.ok(e.practica.length > 10, e.id);
    assert.match(e.preguntaBitacora, /\?$/, e.id);
  }
  assert.equal(rueda.emocionPorId("no-existe"), null);
});

test("hay exactamente veinte ideas de bitácora, únicas y en forma de pregunta", () => {
  assert.equal(bitacora.IDEAS_BITACORA.length, 20);
  assert.equal(new Set(bitacora.IDEAS_BITACORA).size, 20);
  for (const idea of bitacora.IDEAS_BITACORA) assert.match(idea, /\?$/);
});

test("el catálogo tiene cuatro herramientas con slugs estables", () => {
  assert.deepEqual([...catalogo.HERRAMIENTA_SLUGS], [
    "rueda-emociones",
    "quiz-intencion",
    "ideas-bitacora",
    "test-practicas",
  ]);
  assert.ok(catalogo.esSlugHerramienta("quiz-intencion"));
  assert.equal(catalogo.esSlugHerramienta("otra"), false);
  assert.equal(catalogo.herramientaPorSlug("otra"), null);
});

test("ningún texto público inventa cifras, cantidades de usuarios ni idiomas", () => {
  const textos = [
    ...catalogo.HERRAMIENTAS.flatMap((h) => [h.titulo, h.descripcion, h.promesa, h.duracion]),
    ...rueda.EMOCIONES_RUEDA.flatMap((e) => [e.sentido, e.practica, e.preguntaBitacora]),
    ...practicas.NECESIDADES_TEST.flatMap((n) => n.practicas),
    ...bitacora.IDEAS_BITACORA,
  ].join(" ");
  assert.doesNotMatch(textos, /\d+\s*(M|mil|millones|usuarios|conversaciones|idiomas|personas|testimonios)\b/i);
  assert.doesNotMatch(textos, /10M|88 idiomas|terapeutas|diagnostic[oa] (?:tu|su)/i);
});

/* ----------------------- rutas, API y enlaces ----------------------- */

test("la ruta pública usa SSG con cuatro slugs y responde 404 a los demás", () => {
  const src = leer("app/herramientas/[slug]/page.tsx");
  assert.match(src, /export const dynamicParams = false/);
  assert.match(src, /generateStaticParams/);
  assert.match(src, /notFound\(\)/);
  assert.match(leer("app/herramientas/page.tsx"), /pageMetadata/);
});

test("el endpoint anónimo solo guarda con compartir=true y sin customerId", () => {
  const src = leer("app/api/herramientas/resultados/handler.ts");
  assert.match(src, /if \(!parsed\.data\.compartir\)/);
  assert.match(src, /customerId: null/);
  assert.match(src, /regex\(\/\^\[a-z-\]\{2,30\}\$\/\)/);
  assert.match(leer("app/api/[...path]/route.ts"), /"herramientas\/resultados": \{ POST: herramientasResultados\.POST \}/);
});

test("Red Holística enlaza las herramientas y la demo de Cozy muestra «Por qué» y aviso de crisis", () => {
  assert.match(leer("components/red-holistica/red-holistica.tsx"), /<HerramientasRed \/>/);
  assert.match(leer("components/red-holistica/herramientas-red.tsx"), /href=\{`\/herramientas\/\$\{h\.slug\}`\}/);
  const cozy = leer("components/red-holistica/cozy-comunidad.tsx");
  assert.match(cozy, /<PanelCrisis \/>/);
  assert.match(cozy, /<PorQueSugiero razones=\{m\.razones\}/);
});

test("el schema de ToolResult es aditivo y no guarda identidad por defecto", () => {
  const schema = leer("prisma/schema.prisma");
  const bloque = schema.slice(schema.indexOf("model ToolResult"));
  assert.match(bloque, /customerId String\?/);
  assert.match(bloque, /payload\s+Json/);
  assert.doesNotMatch(bloque, /@relation/);
});
