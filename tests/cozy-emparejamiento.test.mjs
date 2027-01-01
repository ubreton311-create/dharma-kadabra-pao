/**
 * PR 7C · Emparejamiento honesto Cozy → red real.
 *
 * Protegemos:
 * 1. Matching por ciudad y fallback por país (con su razón explícita).
 * 2. Coincidencia por práctica/necesidad, incluso sin ciudad.
 * 3. Respuesta honesta cuando no hay coincidencia (con y sin ciudad).
 * 4. Experiencias vencidas fuera; cursos solo con coincidencia de tema.
 * 5. Aislamiento: la salida tiene lista blanca de campos y nunca el texto de
 *    memoria, correos ni datos de otra clienta.
 * 6. Sin consentimiento ni perfil visible no se personaliza nada.
 * 7. Filtros de estado/demo y la insignia Verificada se leen en el servidor.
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
const em = await import("../lib/cozy/emparejamiento.ts");
const { emparejar, temasDeTexto, temasDelPerfil, mensajeSinCoincidencia, fuentesPermitidas } = em;

const AHORA = Date.UTC(2027, 0, 15, 12, 0, 0);
const FUTURO = AHORA + 7 * 86400000;
const PASADO = AHORA - 86400000;

const vacia = () => ({ experiencias: [], casas: [], circulos: [], cursos: [], profesionales: [] });
const perfil = (extra = {}) => ({
  ciudad: "",
  pais: "",
  temas: [],
  memoriaUsada: false,
  perfilUsado: false,
  ...extra,
});

const experiencia = (extra = {}) => ({
  slug: "exp-1",
  titulo: "Cena consciente",
  casa: "Casa Ejemplo",
  ciudad: "Tijuana",
  pais: "México",
  inicioMs: FUTURO,
  fechaTexto: "15 ene 2027",
  precio: "$500 MXN",
  practicas: [],
  necesidades: [],
  ...extra,
});

/* ----------------------------- ciudad y país ----------------------------- */

test("una experiencia de la misma ciudad se recomienda con la razón de ciudad", () => {
  const red = { ...vacia(), experiencias: [experiencia()] };
  const r = emparejar(perfil({ ciudad: "Tijuana", pais: "México" }), red, { ahoraMs: AHORA });
  assert.equal(r.sinCoincidencia, false);
  assert.equal(r.nivel, "ciudad");
  const razon = r.tarjetas[0].razones.find((x) => x.clave === "ciudad");
  assert.match(razon.detalle, /Tijuana, tu ciudad/);
});

test("ciudad gana sobre país aunque el país también coincida", () => {
  const red = {
    ...vacia(),
    experiencias: [
      experiencia({ slug: "pais", titulo: "Taller nacional", ciudad: "Guadalajara" }),
      experiencia({ slug: "ciudad", titulo: "Taller local", ciudad: "Tijuana" }),
    ],
  };
  const r = emparejar(perfil({ ciudad: "Tijuana", pais: "México" }), red, { ahoraMs: AHORA });
  assert.match(r.tarjetas[0].titulo, /Taller local/);
});

test("fallback por país: sin experiencia en la ciudad, se ofrece una del país con razón explícita", () => {
  const red = { ...vacia(), experiencias: [experiencia({ ciudad: "Mérida", pais: "México" })] };
  const r = emparejar(perfil({ ciudad: "Tijuana", pais: "México" }), red, { ahoraMs: AHORA });
  assert.equal(r.sinCoincidencia, false);
  assert.equal(r.nivel, "pais");
  const razon = r.tarjetas[0].razones.find((x) => x.clave === "ciudad");
  assert.equal(razon.titulo, "Fallback por país");
  assert.match(razon.detalle, /No hay todavía en Tijuana; está en México, tu país\./);
});

test("otro país no coincide: nada de experiencias ajenas", () => {
  const red = { ...vacia(), experiencias: [experiencia({ ciudad: "Santiago", pais: "Chile" })] };
  const r = emparejar(perfil({ ciudad: "Tijuana", pais: "México" }), red, { ahoraMs: AHORA });
  assert.equal(r.sinCoincidencia, true);
});

/* ------------------------------ prácticas ------------------------------- */

test("coincidencia por práctica sin ciudad: se recomienda con la razón de práctica", () => {
  const red = {
    ...vacia(),
    circulos: [{ slug: "c1", nombre: "Círculo de respiración", tema: "Respiración", descripcion: "", ciudad: "Santiago", modo: "En línea" }],
  };
  const r = emparejar(perfil({ temas: ["Respiración"] }), red, { ahoraMs: AHORA });
  assert.equal(r.sinCoincidencia, false);
  assert.equal(r.tarjetas[0].tipo, "circulo");
  assert.ok(r.tarjetas[0].razones.some((x) => x.clave === "practica" && /Respiración/.test(x.detalle)));
  assert.ok(!r.tarjetas[0].razones.some((x) => x.clave === "memoria"), "sin memoria usada no hay razón de memoria");
});

test("con memoria usada, la razón de memoria aparece junto a la práctica", () => {
  const red = {
    ...vacia(),
    casas: [{ slug: "k1", nombre: "Casa del Agua", ciudad: "Mérida", pais: "México", anfitriona: "", cupo: 8, practicas: ["Duelo"], necesidades: [] }],
  };
  const r = emparejar(perfil({ temas: ["Duelo"], memoriaUsada: true }), red, { ahoraMs: AHORA });
  assert.ok(r.tarjetas[0].razones.some((x) => x.clave === "memoria"));
});

test("un curso gratuito solo entra por coincidencia de tema, nunca por ubicación", () => {
  const red = {
    ...vacia(),
    cursos: [{ slug: "cu", titulo: "Introducción a la respiración", categoria: "Prácticas", descripcion: "" }],
  };
  assert.equal(emparejar(perfil({ ciudad: "Tijuana" }), red, { ahoraMs: AHORA }).sinCoincidencia, true);
  const r = emparejar(perfil({ temas: ["Respiración"] }), red, { ahoraMs: AHORA });
  assert.equal(r.tarjetas[0].tipo, "curso");
  assert.equal(r.tarjetas[0].destino, "/mi-cuenta/academia");
});

/* ---------------------------- honestidad ------------------------------- */

test("sin coincidencia con ciudad: el mensaje nombra la ciudad y ofrece casa o lista", () => {
  const r = emparejar(perfil({ ciudad: "Tijuana", pais: "México" }), vacia(), { ahoraMs: AHORA });
  assert.equal(r.sinCoincidencia, true);
  assert.deepEqual(r.tarjetas, []);
  assert.equal(
    r.mensaje,
    "Aún no hay actividades activas en Tijuana; puedes proponer una casa o anotarte en la lista.",
  );
});

test("sin ciudad conocida el mensaje no inventa ninguna", () => {
  const r = emparejar(perfil(), vacia(), { ahoraMs: AHORA });
  assert.equal(r.mensaje, mensajeSinCoincidencia(""));
  assert.match(r.mensaje, /Aún no hay actividades activas que coincidan contigo/);
  assert.doesNotMatch(r.mensaje, /Tijuana|México/);
});

test("experiencias con fecha pasada se descartan aunque estén publicadas", () => {
  const red = { ...vacia(), experiencias: [experiencia({ inicioMs: PASADO })] };
  assert.equal(emparejar(perfil({ ciudad: "Tijuana" }), red, { ahoraMs: AHORA }).sinCoincidencia, true);
});

test("experiencia sin fecha confirmada se muestra como «fecha por confirmar», no se inventa", () => {
  const red = { ...vacia(), experiencias: [experiencia({ inicioMs: null, fechaTexto: "" })] };
  const r = emparejar(perfil({ ciudad: "Tijuana" }), red, { ahoraMs: AHORA });
  assert.match(r.tarjetas[0].detalle, /fecha por confirmar/);
});

test("como máximo tres tarjetas aunque haya más coincidencias", () => {
  const red = {
    ...vacia(),
    experiencias: [1, 2, 3, 4, 5].map((n) => experiencia({ slug: `e${n}`, titulo: `Experiencia ${n}` })),
  };
  assert.equal(emparejar(perfil({ ciudad: "Tijuana" }), red, { ahoraMs: AHORA }).tarjetas.length, 3);
});

/* ---------------------------- profesionales ----------------------------- */

test("Verificada aparece solo si el cruce del servidor lo marcó", () => {
  const base = { id: "p1", nombre: "Ana", tipo: "Terapeuta corporal", ciudad: "Tijuana", pais: "México", enfoque: "Cuerpo", practicas: ["Respiración"], bookingUrl: null };
  const sin = emparejar(perfil({ ciudad: "Tijuana", temas: ["Respiración"] }), { ...vacia(), profesionales: [{ ...base, verificada: false }] }, { ahoraMs: AHORA });
  const con = emparejar(perfil({ ciudad: "Tijuana", temas: ["Respiración"] }), { ...vacia(), profesionales: [{ ...base, verificada: true }] }, { ahoraMs: AHORA });
  assert.doesNotMatch(sin.tarjetas[0].detalle, /Verificada/);
  assert.match(con.tarjetas[0].detalle, /Verificada/);
});

test("un profesional sin URL externa enlaza al formulario interno, nunca a una URL inventada", () => {
  const p = { id: "p2", nombre: "Luis", tipo: "Guía", ciudad: "Tijuana", pais: "México", enfoque: "", practicas: ["Duelo"], bookingUrl: "javascript:alert(1)", verificada: false };
  const r = emparejar(perfil({ ciudad: "Tijuana" }), { ...vacia(), profesionales: [p] }, { ahoraMs: AHORA });
  assert.equal(r.tarjetas[0].externo, false);
  assert.equal(r.tarjetas[0].destino, "/red-holistica#profesionales");
});

test("una URL https publicada se usa como CTA externo", () => {
  const p = { id: "p3", nombre: "Mara", tipo: "Guía", ciudad: "Tijuana", pais: "México", enfoque: "", practicas: [], bookingUrl: "https://example.com/cita", verificada: false };
  const r = emparejar(perfil({ ciudad: "Tijuana" }), { ...vacia(), profesionales: [p] }, { ahoraMs: AHORA });
  assert.equal(r.tarjetas[0].externo, true);
  assert.equal(r.tarjetas[0].cta, "Agendar cita");
});

/* ---------------------------- temas y memoria --------------------------- */

test("el catálogo detecta prácticas y necesidades en texto libre sin acentos", () => {
  const temas = temasDeTexto(["Me cuesta dormir y quiero respirar mejor", "Vivo un duelo desde el año pasado"]);
  assert.ok(temas.includes("Respiración"));
  assert.ok(temas.includes("Duelo"));
});

test("un texto sin nada del catálogo no produce temas", () => {
  assert.deepEqual(temasDeTexto(["Me gusta el café de la mañana"]), []);
});

test("los temas del perfil se validan contra el catálogo", () => {
  assert.deepEqual(temasDelPerfil([], ["Meditación", "palabra-inventada"]).sort(), ["Meditación"]);
});

test("sin consentimiento ni perfil visible no hay fuentes personales", () => {
  assert.deepEqual(fuentesPermitidas({ memoriaHabilitada: true, memoriaVigente: false, perfilVisible: false }), {
    memoria: false,
    perfil: false,
  });
  assert.deepEqual(fuentesPermitidas({ memoriaHabilitada: false, memoriaVigente: true, perfilVisible: true }), {
    memoria: false,
    perfil: true,
  });
});

/* ------------------------ aislamiento y lista blanca -------------------- */

test("cada tarjeta trae solo los campos públicos de la lista blanca", () => {
  const red = {
    ...vacia(),
    experiencias: [experiencia()],
    casas: [{ slug: "k", nombre: "Casa", ciudad: "Tijuana", pais: "México", anfitriona: "Ana", cupo: 6, practicas: ["Meditación"], necesidades: [] }],
  };
  const r = emparejar(perfil({ ciudad: "Tijuana", temas: ["Meditación"], memoriaUsada: true }), red, { ahoraMs: AHORA });
  const permitidas = new Set(["tipo", "titulo", "detalle", "ciudad", "destino", "cta", "externo", "razones"]);
  for (const t of r.tarjetas) {
    for (const clave of Object.keys(t)) assert.ok(permitidas.has(clave), `campo no permitido: ${clave}`);
  }
});

test("la respuesta nunca contiene el texto de la memoria, correos ni datos de otra clienta", () => {
  const memoria = "Mi secreto: me cuesta hablar con mi hermana Lucía desde la pérdida";
  const temas = temasDeTexto([memoria]);
  const red = {
    ...vacia(),
    profesionales: [{ id: "x", nombre: "Pro", tipo: "Guía", ciudad: "Tijuana", pais: "México", enfoque: "", practicas: ["Duelo"], bookingUrl: null, verificada: false }],
  };
  const r = emparejar(perfil({ ciudad: "Tijuana", temas, memoriaUsada: true }), red, { ahoraMs: AHORA });
  const json = JSON.stringify(r);
  assert.doesNotMatch(json, /secreto|Lucía|hermana/);
  assert.doesNotMatch(json, /@|contactEmail|customerId|displayName/);
});

/* ---------------------------- servidor y rutas --------------------------- */

test("el cargador solo lee filas reales y en estado correcto", () => {
  const src = leer("lib/cozy/emparejamiento-servidor.ts");
  assert.match(src, /status: "PUBLISHED",\s*isDemo: false/);
  assert.match(src, /status: "ACTIVE", isDemo: false/);
  assert.match(src, /isPublic: true, status: \{ in: \["FORMING", "ACTIVE"\] \}/);
  assert.match(src, /status: "PUBLISHED", isFree: true/);
  assert.match(src, /status: "APPROVED"/);
  assert.match(src, /fila\.isDiscoverable === true/);
});

test("la memoria propia se lee solo con bandera, entitlement y consentimiento", () => {
  const src = leer("lib/cozy/emparejamiento-servidor.ts");
  assert.match(src, /cozyMemoryEnabled\(\)/);
  assert.match(src, /canAccess\(customerId, COZY_MEMORY_ENTITLEMENT\)/);
  assert.match(src, /memoriasParaPrompt\(customerId\)/);
});

test("el endpoint exige sesión de Cozy y está cableado en la tabla de rutas", () => {
  const h = leer("app/api/cozy/recomendaciones/handler.ts");
  assert.match(h, /await cozySessionGate\(\)/);
  assert.match(leer("app/api/[...path]/route.ts"), /"cozy\/recomendaciones": \{ GET: cozyRecomendaciones\.GET \}/);
});

test("el panel de Mi cuenta muestra «Sugerencias para ti» con su razón", () => {
  assert.match(leer("components/dk/member/cozy-real.tsx"), /<PanelSugerencias \/>/);
  const panel = leer("components/dk/member/cozy-sugerencias.tsx");
  assert.match(panel, /Sugerencias para ti/);
  assert.match(panel, /PorQueSugiero razones=/);
  assert.doesNotMatch(panel, /Ejemplo \/ Semilla/, "una sugerencia personal nunca es una semilla");
});

test("el directorio de profesionales no expone correo y marca Verificada solo por cruce", async () => {
  const dir = leer("lib/holistica/directorio.ts");
  assert.match(dir, /verificada: verificadas\.has/);
  const { aProfesionalPublico } = await import("../lib/holistica/directorio.ts");
  const publico = aProfesionalPublico({ id: "1", name: "A", kind: "GUIA", city: "T", contactEmail: "privado@x.mx", contactPhone: "123", verificada: true });
  assert.equal("contactEmail" in publico, false);
  assert.equal("contactPhone" in publico, false);
  assert.equal(publico.verificada, true);
  assert.equal(aProfesionalPublico({ id: "2", name: "B", kind: "GUIA", city: "T" }).verificada, false);
});
