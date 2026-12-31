/**
 * Red holística · contrato de la landing y de su lista de espera.
 *
 * Lo que se protege aquí:
 * 1. La validación del registro y los estados honestos (guardado, duplicado,
 *    temporal, sin almacén) sin base de datos real.
 * 2. Que la pieza no se salga de sus reglas: sin `dangerouslySetInnerHTML`, sin
 *    base64, sin estilos globales y con el flag como única puerta.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const {
  INTENCIONES_HOLISTICAS,
  MEMORIA_MAX,
  NOTA_MAX,
  correoEnmascarado,
  leerMemoria,
  limpiarMemoria,
  notaDeRegistro,
  primeraIncidencia,
  registrarEnLista,
  registroHolisticoSchema,
} = await import("../lib/holistica/waitlist.ts");

const { copy, ciudadesBase, config, perfilesDemo, rutaHero, circulosDemo, normalizar, buscarCiudad } =
  await import("../components/red-holistica/landing-data.ts");

const VALIDO = {
  nombre: "Ana",
  correo: "  Ana.Perez@Example.COM ",
  ciudad: "Tijuana",
  intencion: "amor",
  origen: "red-holistica",
  web: "",
};

/* ------------------------------- validación ------------------------------- */

test("acepta un registro completo y normaliza el correo", () => {
  const resultado = registroHolisticoSchema.safeParse(VALIDO);
  assert.equal(resultado.success, true);
  assert.equal(resultado.data.correo, "ana.perez@example.com");
  assert.equal(resultado.data.origen, "red-holistica");
  assert.equal(resultado.data.nombre, "Ana");
});

test("rechaza correo inválido, intención fuera de catálogo y nombre vacío", () => {
  const correo = registroHolisticoSchema.safeParse({ ...VALIDO, correo: "ana@" });
  assert.equal(correo.success, false);
  assert.match(primeraIncidencia(correo.error), /correo/i);

  const intencion = registroHolisticoSchema.safeParse({ ...VALIDO, intencion: "amistad" });
  assert.equal(intencion.success, false);

  const nombre = registroHolisticoSchema.safeParse({ ...VALIDO, nombre: " " });
  assert.equal(nombre.success, false);
});

test("el registro acepta estado, país y zona horaria sin volverse obligatorio", () => {
  const conLugar = registroHolisticoSchema.safeParse({
    ...VALIDO,
    ciudad: "Valle de Guadalupe",
    estado: "Baja California",
    pais: "México",
    zona: "America/Tijuana",
  });
  assert.equal(conLugar.success, true);
  assert.equal(conLugar.data.estado, "Baja California");
  assert.equal(
    notaDeRegistro(conLugar.data),
    "[red-holistica] Ana · Valle de Guadalupe, Baja California · México · America/Tijuana · amor",
  );
  const sinLugar = registroHolisticoSchema.safeParse(VALIDO);
  assert.equal(sinLugar.success, true);
  assert.equal(sinLugar.data.estado, "");
  assert.equal(notaDeRegistro(sinLugar.data), "[red-holistica] Ana · Tijuana · amor");
});

test("la nota de la fila lleva el origen y cabe en la columna", () => {
  const nota = notaDeRegistro({ nombre: "Ana", ciudad: "Tijuana", intencion: "tribu" });
  assert.equal(nota, "[red-holistica] Ana · Tijuana · tribu");
  const larga = notaDeRegistro({
    nombre: "N".repeat(80),
    ciudad: "C".repeat(80),
    intencion: "sanacion",
  });
  assert.ok(larga.length <= NOTA_MAX, "la nota no puede exceder la columna");
});

test("el correo de los logs va enmascarado", () => {
  assert.equal(correoEnmascarado("ana.perez@example.com"), "a***@example.com");
  assert.equal(correoEnmascarado("sin-arroba"), "***");
});

/* ------------------------------- persistencia ----------------------------- */

function dbFalsa({ duplicado = false, falla = false } = {}) {
  const filas = [];
  return {
    filas,
    communityWaitlist: {
      async create({ data }) {
        if (duplicado) {
          const error = new Error("unique");
          error.code = "P2002";
          throw error;
        }
        if (falla) throw new Error("database is down");
        filas.push(data);
        return { id: `w-${filas.length}`, ...data };
      },
      async findUnique({ where }) {
        return filas.find((fila) => fila.email === where.email) ?? null;
      },
    },
  };
}

const registro = (extra = {}) => registroHolisticoSchema.parse({ ...VALIDO, ...extra });

test("con base disponible guarda el correo y la nota, sin cobrar ni enviar correo", async () => {
  const db = dbFalsa();
  const resultado = await registrarEnLista(registro(), { db });
  assert.deepEqual(resultado, { ok: true, estado: "guardado" });
  // PR A: además de la nota histórica, la fila guarda la ubicación en columnas.
  assert.deepEqual(db.filas, [
    {
      email: "ana.perez@example.com",
      nombre: "Ana",
      ciudad: "Tijuana",
      ciudadNorm: "tijuana|",
      estadoRegion: "",
      pais: "",
      zonaHoraria: "",
      intencion: "amor",
      source: "red-holistica",
      note: "[red-holistica] Ana · Tijuana · amor",
    },
  ]);
});

test("un correo repetido no rompe ni duplica: estado duplicado", async () => {
  const db = dbFalsa({ duplicado: true });
  const resultado = await registrarEnLista(registro(), { db });
  assert.deepEqual(resultado, { ok: true, estado: "duplicado" });
  assert.equal(db.filas.length, 0);
});

test("sin base y sin permiso temporal: error honesto, nunca falso éxito", async () => {
  limpiarMemoria();
  const resultado = await registrarEnLista(registro(), { db: null });
  assert.equal(resultado.ok, false);
  assert.equal(resultado.code, "SIN_ALMACEN");
  assert.match(resultado.error, /no pudimos/i);
  assert.equal(leerMemoria().length, 0);
});

test("en vista previa (sin base) guarda en memoria y lo declara temporal", async () => {
  limpiarMemoria();
  const resultado = await registrarEnLista(registro(), { db: null, permitirTemporal: true });
  assert.deepEqual(resultado, { ok: true, estado: "temporal" });
  const memoria = leerMemoria();
  assert.equal(memoria.length, 1);
  assert.equal(memoria[0].correo, "ana.perez@example.com");
  assert.equal(memoria[0].ciudad, "Tijuana");
  limpiarMemoria();
});

test("la memoria de vista previa no crece sin límite y no repite correos", async () => {
  limpiarMemoria();
  for (let i = 0; i < MEMORIA_MAX + 5; i += 1) {
    await registrarEnLista(registro({ correo: `persona${i}@example.com` }), {
      db: null,
      permitirTemporal: true,
    });
  }
  assert.equal(leerMemoria().length, MEMORIA_MAX);

  await registrarEnLista(registro({ correo: "persona999@example.com" }), {
    db: null,
    permitirTemporal: true,
  });
  await registrarEnLista(registro({ correo: "persona999@example.com" }), {
    db: null,
    permitirTemporal: true,
  });
  assert.equal(leerMemoria().length, MEMORIA_MAX);
  limpiarMemoria();
});

test("si la base falla de verdad, en producción se responde sin almacén", async () => {
  const db = dbFalsa({ falla: true });
  const resultado = await registrarEnLista(registro(), { db });
  assert.equal(resultado.ok, false);
  assert.equal(resultado.code, "SIN_ALMACEN");
});

/* ---------------------------------- copy ---------------------------------- */

test("el copy no inventa cifras y cubre las cuatro intenciones", () => {
  assert.deepEqual(INTENCIONES_HOLISTICAS, ["amor", "tribu", "proposito", "sanacion"]);
  for (const intencion of INTENCIONES_HOLISTICAS) {
    assert.ok(copy.intenciones[intencion].t.length > 3);
    // Mazo swipeable: al menos 3 perfiles por intención, todos con perfil holístico completo.
    assert.ok(perfilesDemo[intencion].length >= 3);
    for (const perfil of perfilesDemo[intencion]) {
      assert.ok(perfil.nombre.length > 1);
      assert.ok(perfil.ciudad.length > 1);
      assert.ok(perfil.pais.length > 1);
      assert.ok(perfil.momento.length > 3);
      assert.ok(perfil.practicas.length >= 2);
      assert.ok(perfil.frase.length > 10);
      for (const dim of ["valores", "practicas", "ciudad", "ritmo"]) {
        assert.ok([1, 2, 3].includes(perfil.compat[dim]), `${perfil.nombre} necesita compat.${dim}`);
      }
    }
  }
  // Cuatro olas: México semilla (con Rosarito, Ensenada y Mérida),
  // Latinoamérica (con Santiago, Viña del Mar y Lima), Norteamérica y Europa.
  assert.ok(ciudadesBase.length >= 20, "la red debe cubrir las cuatro olas");
  const olas = new Set(ciudadesBase.map((ciudad) => ciudad.ola));
  assert.deepEqual([...olas].sort(), [1, 2, 3, 4]);
  for (const ciudad of ciudadesBase) {
    assert.equal(ciudad.espera, undefined, "sin datos reales no se publican cifras");
    assert.equal(ciudad.circulos, undefined);
    assert.ok(ciudad.encuentros.length > 0);
    assert.ok(ciudad.zona.includes("/"), `${ciudad.nombre} necesita zona horaria IANA`);
    assert.ok(["mexico", "latam", "norteamerica", "europa"].includes(ciudad.region));
  }
  const nombres = ciudadesBase.map((ciudad) => ciudad.nombre);
  for (const nombre of ["Rosarito", "Ensenada", "Mérida", "Santiago", "Viña del Mar", "Lima"]) {
    assert.ok(nombres.includes(nombre), `falta ${nombre}`);
  }
  assert.equal(config.flag, "FEATURE_DK_HOLISTIC_LANDING");
  assert.equal(config.endpointWaitlist, "/api/waitlist");
});

/* ------------------------------ reglas del código ------------------------- */

const CARPETA = new URL("../components/red-holistica/", import.meta.url);
const archivos = readdirSync(CARPETA).filter((nombre) => /\.(tsx|ts|css)$/.test(nombre));
const leer = (nombre) => readFileSync(new URL(nombre, CARPETA), "utf8");

test("la landing no usa HTML crudo, ni base64, ni estilos embebidos", () => {
  for (const archivo of archivos) {
    const contenido = leer(archivo);
    assert.ok(!/dangerouslySetInnerHTML\s*=/.test(contenido), `${archivo} usa HTML crudo`);
    assert.ok(!/data:image\/[a-z]+;base64/i.test(contenido), `${archivo} incrusta base64`);
    assert.ok(!/<style[\s>]/.test(contenido), `${archivo} incrusta estilos`);
  }
});

test("el CSS vive en su archivo, va con prefijo rh- y no toca selectores globales", () => {
  const css = leer("red-holistica.css");
  assert.ok(css.includes(".rh {"));
  assert.ok(!/(^|\n)\s*(html|body|:root)\s*\{/.test(css), "no debe haber selectores globales");
  const selectores = css.match(/^\.[a-zA-Z0-9_-]+/gm) ?? [];
  assert.ok(selectores.length > 40);
  assert.ok(selectores.every((selector) => selector.startsWith(".rh")));
});

test("la página está detrás del flag y Home solo la enlaza cuando está encendido", () => {
  const pagina = readFileSync(new URL("../app/red-holistica/page.tsx", import.meta.url), "utf8");
  assert.ok(pagina.includes('featureEnabled("FEATURE_DK_HOLISTIC_LANDING")'));
  assert.ok(pagina.includes("notFound()"));

  const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.ok(home.includes('featureEnabled("FEATURE_DK_HOLISTIC_LANDING") && <EcosystemBand />'));

  const alias = readFileSync(new URL("../app/conexiones/page.tsx", import.meta.url), "utf8");
  assert.ok(alias.includes("redirect(config.ruta)"));

  const endpoint = readFileSync(new URL("../app/api/waitlist/handler.ts", import.meta.url), "utf8");
  assert.ok(endpoint.includes("registrarEnLista"));
  assert.ok(endpoint.includes("permitirTemporal"));

  const rutas = readFileSync(new URL("../app/api/[...path]/route.ts", import.meta.url), "utf8");
  assert.ok(rutas.includes("waitlist: { POST: waitlistHolistica.POST }"));

  // El botón flotante de Cozy se retira en la landing (tapaba las tarjetas del
  // hero); el resto del sitio y /api/cozy no cambian.
  const widget = readFileSync(
    new URL("../components/landing/cozy-global-widget.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(widget.includes('"/red-holistica"'));
  assert.ok(widget.includes('"/conexiones"'));
  assert.ok(widget.includes("LANDINGS_SIN_WIDGET"));
});

/* ------------------- escala de red y artefactos --------------------------- */

test("el FAQ tiene seis preguntas con respuesta real y sin texto corrupto", () => {
  assert.equal(copy.faq.items.length, 6);
  for (const [pregunta, respuesta] of copy.faq.items) {
    assert.ok(pregunta.includes("?"), `falta signo de pregunta en ${pregunta}`);
    assert.ok(respuesta.length > 60, `respuesta demasiado corta en ${pregunta}`);
    assert.ok(!/[\u4e00-\u9fff]|H₂|□|▯/.test(`${pregunta} ${respuesta}`));
  }
  const faq = readFileSync(new URL("faq.tsx", CARPETA), "utf8");
  assert.ok(faq.includes("aria-expanded"));
  assert.ok(faq.includes('role="region"'));
});

test("el mazo de match ofrece intención privada, compatibilidad y lista por ciudad", () => {
  const mazo = readFileSync(new URL("match-demo.tsx", CARPETA), "utf8");
  assert.ok(mazo.includes(copy.como.especial));
  assert.ok(mazo.includes(copy.como.pasar));
  assert.ok(mazo.includes(copy.como.interes));
  assert.ok(mazo.includes("c.mutuoT"));
  assert.ok(mazo.includes("setPointerCapture"));
  assert.ok(mazo.includes("rh:tab"));
  assert.ok(mazo.includes("enFormacionConteo"));
  assert.ok(mazo.includes("enFormacion"), "ciudades sin dato honesto · En formación");
});

test("Cozy, círculos y encuentros conviven como comunidad viva con memoria opt-in", () => {
  const c = copy.cozy;
  assert.deepEqual(c.tabs.map(([id]) => id), ["cozy", "circulos", "encuentros"]);
  assert.equal(c.guion.length, 3);
  const showcase = readFileSync(
    new URL("cozy-comunidad.tsx", CARPETA),
    "utf8",
  );
  assert.ok(showcase.includes('role="tablist"'));
  assert.ok(showcase.includes('role="switch"'));
  assert.ok(showcase.includes("rh:tab"));
  for (const circulo of circulosDemo) {
    assert.ok(circulo.tam >= 6 && circulo.tam <= 10);
    assert.ok(circulo.ocupados < circulo.tam);
  }
});

test("la ruta dorada cubre las cuatro olas y el buscador normaliza sin acentos", () => {
  const nombres = rutaHero.map((n) => normalizar(n.nombre));
  for (const obligada of ["tijuana", "rosarito", "merida", "santiago", "vina del mar", "miami", "madrid", "mundo"]) {
    assert.ok(nombres.includes(obligada), `falta el hub ${obligada} en la ruta`);
  }
  assert.deepEqual([...new Set(rutaHero.map((n) => n.ola))].sort(), [1, 2, 3, 4, 5]);
  assert.equal(buscarCiudad("MERIDA")?.id, "merida");
  assert.equal(buscarCiudad("viña del mar")?.id, "vina-del-mar");
  assert.equal(buscarCiudad("TIJUANA")?.id, "tijuana");
});

test("Red Holística está en la navegación del Dashboard junto al Inicio", () => {
  const nav = readFileSync(new URL("../lib/navigation.ts", import.meta.url), "utf8");
  const inicio = nav.indexOf('href: "/dashboard"');
  const red = nav.indexOf('href: "/red-holistica"');
  assert.ok(inicio > 0 && red > inicio, "Red Holística debe ir justo después del Inicio");
  const shell = readFileSync(
    new URL("../components/dashboard/dashboard-shell.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(shell.includes("holisticEnabled"));
});
