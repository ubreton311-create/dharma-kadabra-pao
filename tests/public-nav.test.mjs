/**
 * Navegación pública (spec Dharma Kadabra 2027 §2/§6).
 *
 * «Red Holística» debe estar inmediatamente después de «Inicio» en la barra
 * pública de TODAS las páginas: la decisión del flag vive en servidor
 * (`AutoSiteHeader`), el orden en una configuración pura única, y Home Génesis
 * conserva su banda de ecosistema con los CTAs reales. Runas solo apunta a
 * destinos autorizados; nunca crea rutas bajo /registros-akashicos.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";

/* Los módulos .ts del repo se importan con extensiones implícitas. */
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

const { publicNavItems, allowedRunesPaths } = await import(
  "../components/navigation/public-nav-config.ts"
);

test("el orden público es Inicio → Red Holística → resto, sin retirar enlaces", () => {
  const hrefs = publicNavItems.map((item) => item.href);
  assert.equal(hrefs[0], "/");
  assert.equal(hrefs[1], "/red-holistica");
  /* Los destinos actuales se conservan en el orden Génesis. */
  assert.deepEqual(hrefs.slice(2), [
    "/lecturas/akashicos",
    "/lecturas/runas",
    "/planes",
    "/agenda",
    "/equipo",
    "/dashboard",
    "/tienda",
  ]);
  /* Red Holística es la única gated por flag; Panel solo equipo. */
  const red = publicNavItems[1];
  assert.equal(red.holistic, true);
  assert.equal(red.label, "Red Holística");
  assert.equal(publicNavItems.find((item) => item.href === "/dashboard").staff, true);
});

test("Runas solo enlaza destinos autorizados y no vive bajo Registros Akáshicos", () => {
  const runas = publicNavItems.find((item) => item.label === "Runas");
  assert.ok(allowedRunesPaths.includes(runas.href));
  assert.ok(!runas.href.startsWith("/registros-akashicos"));
  /* La config no declara ninguna ruta rúnica bajo la sección akáshica. */
  assert.ok(publicNavItems.every((item) => !item.href.startsWith("/registros-akashicos/runas")));
});

test("todas las páginas usan el header con flag decidido en servidor", () => {
  /* El wrapper servidor evalúa el flag encendido por defecto. */
  const wrapper = leer("components/dk/auto-site-header.tsx");
  assert.match(wrapper, /featureEnabled\("FEATURE_DK_HOLISTIC_LANDING"\)/);
  assert.match(wrapper, /holisticLanding=/);

  /* Ninguna página renderiza SiteHeader a mano: todas pasan por el wrapper. */
  const ficheros = [];
  const caminar = (carpeta) => {
    for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
      const ruta = `${carpeta}/${entrada.name}`;
      if (entrada.isDirectory()) caminar(ruta);
      else if (/\.tsx$/.test(entrada.name)) ficheros.push(ruta);
    }
  };
  caminar(new URL("../app", import.meta.url).pathname);
  caminar(new URL("../components", import.meta.url).pathname);
  const raiz = new URL("../", import.meta.url).pathname;
  const violaciones = ficheros
    .filter((ruta) => !ruta.includes("auto-site-header") && !ruta.includes("dk/site-header"))
    .filter((ruta) => /<SiteHeader[ /]/.test(readFileSync(ruta, "utf8")));
  assert.deepEqual(
    violaciones,
    [],
    `páginas sin AutoSiteHeader: ${violaciones.map((r) => r.replace(raiz, "")).join(", ")}`,
  );

  /* El header dibuja Red Holística también en la barra inferior móvil (short). */
  const header = leer("components/dk/site-header.tsx");
  assert.match(header, /public-nav-config/);
  assert.match(header, /aria-label="Navegación principal \(móvil\)"/);
  /* aria-current para el estado activo, no solo color. */
  assert.match(header, /aria-current=\{activa \? "page" : undefined\}/);
});

test("Home mantiene Génesis y añade la banda de ecosistema con CTAs reales", () => {
  const home = leer("app/page.tsx");
  const orden = [
    "<HomeHero />",
    "<LunarStrip />",
    'featureEnabled("FEATURE_DK_HOLISTIC_LANDING") && <EcosystemBand />',
    "<ChakrasSection />",
    "<Manifesto />",
    "<Services />",
    "<SiteFooter />",
  ];
  let indice = -1;
  for (const pieza of orden) {
    const encontrado = home.indexOf(pieza);
    assert.ok(encontrado > indice, `fuera de orden o ausente: ${pieza}`);
    indice = encontrado;
  }

  const banda = leer("components/home/ecosystem-band.tsx");
  assert.match(banda, /Un universo para conectar/);
  assert.match(banda, /Más formas de encontrarnos/);
  /* CTAs con destinos reales: la query ?tab= del panel no aplica a la ruta pública. */
  assert.ok(banda.includes('"/red-holistica"'));
  assert.ok(banda.includes('"/red-holistica#casas"'));
  assert.ok(banda.includes('"/mi-cuenta"'));
  assert.ok(!banda.includes("?tab=experiencias"));
  /* Elevación suave y reduced-motion respetado. */
  assert.match(banda, /motion-reduce:transition-none/);
});
