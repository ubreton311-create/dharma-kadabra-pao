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

const {
  copy,
  ciudadesBase,
  ciudadesCatalogo,
  config,
  perfilesDemo,
  UMBRAL_CIUDAD_ACTIVA,
  buscarEnCatalogo,
  estadoDeCiudad,
  nodosRutaHero,
  RUTA_HERO_IDS,
  resolverCiudadTexto,
} = await import("../components/red-holistica/landing-data.ts");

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

test("la nota añade estado, país y zona horaria solo cuando vienen", () => {
  const nota = notaDeRegistro({
    nombre: "Ana",
    ciudad: "Rosarito",
    intencion: "tribu",
    estadoRegion: "Baja California",
    pais: "México",
    zonaHoraria: "America/Tijuana",
  });
  assert.equal(nota, "[red-holistica] Ana · Rosarito · tribu · Baja California · México · America/Tijuana");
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
  assert.deepEqual(db.filas, [
    { email: "ana.perez@example.com", note: "[red-holistica] Ana · Tijuana · amor" },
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
    assert.equal(perfilesDemo[intencion].length, 3);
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
  // Semillas de la Ola 1 primero, Europa al final: el orden es la ruta comercial.
  assert.equal(ciudadesCatalogo[0].nombre, "Tijuana");
  assert.equal(ciudadesCatalogo[1].nombre, "Rosarito");
  assert.equal(ciudadesCatalogo.at(-1).nombre, "Berlín");
  assert.equal(config.flag, "FEATURE_DK_HOLISTIC_LANDING");
  assert.equal(config.endpointWaitlist, "/api/waitlist");
});


test("la ruta del Hero conecta América con el Mundo en el orden editorial", () => {
  assert.deepEqual(RUTA_HERO_IDS, ["tijuana", "cdmx", "bogota", "santiago", "buenos-aires", "miami", "madrid"]);
  const nodos = nodosRutaHero();
  assert.deepEqual(
    nodos.map((n) => n.nombre),
    ["Tijuana · Rosarito", "CDMX", "Bogotá", "Santiago de Chile", "Buenos Aires", "Miami", "Madrid", "Mundo"],
  );
});

test("el buscador universal encuentra sin acentos y por país o región", () => {
  assert.equal(buscarEnCatalogo("merida", ciudadesCatalogo)[0].nombre, "Mérida");
  assert.equal(buscarEnCatalogo("ROSARITO", ciudadesCatalogo)[0].id, "rosarito");
  assert.ok(buscarEnCatalogo("chile", ciudadesCatalogo).some((c) => c.id === "santiago"));
  assert.ok(buscarEnCatalogo("baja california", ciudadesCatalogo).length >= 3);
  assert.equal(buscarEnCatalogo("", ciudadesCatalogo).length, 25);
  assert.equal(buscarEnCatalogo("atlantis", ciudadesCatalogo).length, 0);
});

test("resolverCiudadTexto reconoce el catálogo y crea ciudades en formación", () => {
  const enCatalogo = resolverCiudadTexto("Santiago de Chile", ciudadesCatalogo);
  assert.equal(enCatalogo.enCatalogo, true);
  assert.equal(enCatalogo.idCatalogo, "santiago");
  assert.equal(enCatalogo.zonaHoraria, "America/Santiago");

  const libre = resolverCiudadTexto("Valparaíso, Chile", ciudadesCatalogo);
  assert.equal(libre.enCatalogo, false);
  assert.equal(libre.nombre, "Valparaíso");
  assert.equal(libre.pais, "Chile");
  assert.equal(libre.region, "latam");

  const conComas = resolverCiudadTexto("Rosarito, México", ciudadesCatalogo);
  assert.equal(conComas.enCatalogo, true);
  assert.equal(conComas.idCatalogo, "rosarito");
});

test("el estado de ciudad es honesto: sin BD no hay cifras, con BD se publica la real", () => {
  const sinDatos = estadoDeCiudad({ nombre: "Rosarito" });
  assert.match(sinDatos.etiqueta, /Por confirmar/);
  assert.match(sinDatos.detalle, /primeras en Rosarito/);
  assert.equal(sinDatos.activa, false);

  const enFormacion = estadoDeCiudad({ nombre: "Mérida", espera: 12 });
  assert.match(enFormacion.etiqueta, /12 interesadas/);
  assert.match(enFormacion.detalle, /Faltan 18/);

  const activa = estadoDeCiudad({ nombre: "Tijuana", espera: UMBRAL_CIUDAD_ACTIVA });
  assert.equal(activa.activa, true);
  assert.equal(UMBRAL_CIUDAD_ACTIVA, 30);
});

test("el FAQ tiene las 6 preguntas completas, sin respuestas vacías", () => {
  assert.equal(copy.faq.items.length, 6);
  assert.deepEqual(
    copy.faq.items.map(([pregunta]) => pregunta),
    [
      "¿Es una app de citas?",
      "¿Es solo para mujeres?",
      "¿Cómo cuidan la seguridad?",
      "¿Qué pasa con mis datos?",
      "¿En qué ciudades abren primero y cómo abren nuevas?",
      "¿Ya tiene costo?",
    ],
  );
  for (const [, respuesta] of copy.faq.items) assert.ok(respuesta.length > 80);
  assert.match(copy.faq.items[4][1], /30 personas/);
  assert.match(copy.faq.items[5][1], /Todavía no/);
});

test("el Hero declara buscador de ciudad, selector de intención y franja de confianza", () => {
  assert.match(copy.hero.ciudadTitulo, /qué ciudad quieres conectar/i);
  assert.ok(copy.hero.ciudadPlaceholder.includes("Rosarito"));
  assert.ok(copy.hero.ciudadPlaceholder.includes("Santiago de Chile"));
  assert.match(copy.hero.confianza, /apertura por ciudad y orden de registro/);
  for (const intencion of ["amor", "tribu", "proposito", "sanacion"]) {
    assert.ok(copy.intenciones[intencion].t.length > 3);
  }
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
  assert.ok(home.includes('featureEnabled("FEATURE_DK_HOLISTIC_LANDING") && <HolisticInvite />'));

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
