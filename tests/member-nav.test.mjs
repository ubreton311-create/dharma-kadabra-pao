import assert from "node:assert/strict";
import test from "node:test";

import { registerHooks } from "node:module";

// Los módulos de miembro se importan sin extensión entre ellos.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

/**
 * Navegación del espacio de miembro (fase visual).
 *
 * Fija el contrato que comparten el `MemberShell`, el hub y las páginas:
 * ocho puertas, rutas bajo `/mi-cuenta` y una sección activa que se resuelve
 * por el prefijo más largo (Círculos no se queda en Comunidad).
 */
const {
  MEMBER_HOME_PATH,
  MEMBER_NAV,
  isMemberSectionActive,
  memberBreadcrumb,
  memberNavItem,
  memberSectionFor,
  pathMatchesSection,
} = await import("../lib/member/nav.ts");

test("el menú declara las ocho secciones en orden", () => {
  assert.deepEqual(
    MEMBER_NAV.map((item) => item.id),
    [
      "inicio",
      "comunidad",
      "circulos",
      "cozy",
      "academia",
      "bitacora",
      "notificaciones",
      "privacidad",
    ],
  );
});

test("todas las rutas cuelgan de /mi-cuenta y no se repiten", () => {
  const hrefs = MEMBER_NAV.map((item) => item.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  for (const href of hrefs) {
    assert.ok(href === MEMBER_HOME_PATH || href.startsWith(`${MEMBER_HOME_PATH}/`), href);
  }
  assert.equal(memberNavItem("inicio").href, MEMBER_HOME_PATH);
});

test("cada entrada tiene etiqueta, descripción e icono", () => {
  for (const item of MEMBER_NAV) {
    assert.ok(item.label.length > 0, item.id);
    assert.ok(item.description.length > 20, item.id);
    assert.ok(item.icon.length > 0, item.id);
  }
});

test("la portada solo se activa en /mi-cuenta", () => {
  assert.equal(memberSectionFor("/mi-cuenta"), "inicio");
  assert.equal(memberSectionFor("/mi-cuenta/"), "inicio");
  assert.equal(memberSectionFor("/mi-cuenta?pago=ok"), "inicio");
  assert.equal(memberSectionFor("/mi-cuenta/comunidad"), "comunidad");
  assert.equal(memberSectionFor("/mi-cuenta/cozy"), "cozy");
});

test("una ruta hija mantiene activa su sección", () => {
  assert.equal(memberSectionFor("/mi-cuenta/comunidad/grupos"), "comunidad");
  assert.equal(memberSectionFor("/mi-cuenta/comunidad/publicaciones/abc123"), "comunidad");
  assert.equal(memberSectionFor("/mi-cuenta/academia/runas"), "academia");
});

test("Círculos gana sobre Comunidad por ser el prefijo más largo", () => {
  assert.equal(memberSectionFor("/mi-cuenta/comunidad/circulos"), "circulos");
  assert.equal(memberSectionFor("/mi-cuenta/comunidad/circulos/"), "circulos");
  assert.equal(memberSectionFor("/mi-cuenta/comunidad/circulos/luna-nueva"), "circulos");
  assert.equal(isMemberSectionActive("/mi-cuenta/comunidad/circulos", "comunidad"), false);
});

test("una ruta desconocida no deja el menú sin sección", () => {
  assert.equal(memberSectionFor("/mi-cuenta/no-existe"), "inicio");
  assert.equal(memberSectionFor(""), "inicio");
});

test("el prefijo respeta la frontera de segmento", () => {
  assert.equal(pathMatchesSection("/mi-cuenta/comunidadx", "/mi-cuenta/comunidad"), false);
  assert.equal(pathMatchesSection("/mi-cuenta/comunidad/x", "/mi-cuenta/comunidad"), true);
  assert.equal(pathMatchesSection("/mi-cuenta", "/mi-cuenta"), true);
});

test("las migas no repiten la portada", () => {
  assert.deepEqual(memberBreadcrumb("/mi-cuenta").map((item) => item.id), ["inicio"]);
  assert.deepEqual(memberBreadcrumb("/mi-cuenta/comunidad/circulos").map((item) => item.id), [
    "inicio",
    "circulos",
  ]);
});

test("una sección desconocida falla en voz alta", () => {
  assert.throws(() => memberNavItem("inventada"), /Sección desconocida/);
});
