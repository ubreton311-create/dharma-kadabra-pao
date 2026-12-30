/**
 * Ecosistema holístico (PR 1) · honestidad de semillas, validación y solicitudes.
 *
 * Protege:
 * 1. Que ningún dato semilla se publique como real y que Casa Zen conserve el
 *    ejemplo de negocio (Rosarito, $750 MXN, copa $150 MXN, cupo reducido).
 * 2. La validación y los estados honestos de `/api/holistica/solicitudes`
 *    reutilizando `CommunityWaitlist` sin cambios de Prisma.
 * 3. Anclas de navegación, Constelación, cargas de Cozy y reglas de código.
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
  cargasCozy,
  casasSemilla,
  coincideTexto,
  copyEcosistema,
  nodosConstelacion,
  precioMXN,
  profesionalesSemilla,
} = await import("../components/red-holistica/ecosistema-data.ts");

const {
  claveCiudadSolicitud,
  fuenteSolicitud,
  limpiarSolicitudes,
  notaSolicitud,
  registrarSolicitud,
  solicitudSchema,
} = await import("../lib/holistica/solicitudes.ts");

const { NOTA_MAX } = await import("../lib/holistica/waitlist.ts");

const RESERVA = {
  tipo: "reserva",
  nombre: "Ana Pérez",
  correo: "  Ana@Example.COM ",
  ciudad: "Rosarito",
  estado: "Baja California",
  pais: "México",
  zona: "America/Tijuana",
  casaId: "casa-zen-rosarito",
  experienciaTitulo: "Cena de conexión · 2 tiempos",
  precioMXN: 750,
  cupoMax: 8,
  comentario: "Vengo sola",
  consentimiento: true,
  origen: "red-holistica",
  web: "",
};

const CASA = {
  tipo: "casa-profesional",
  nombre: "Casa del Mar",
  correo: "hola@casadelmar.mx",
  ciudad: "Mérida",
  estado: "Yucatán",
  pais: "México",
  zona: "America/Merida",
  perfil: "Casa holística",
  descripcion: "Abrimos una casa para círculos pequeños y cenas conscientes.",
  consentimiento: true,
  origen: "red-holistica",
  web: "",
};

/* ------------------------------- semillas --------------------------------- */

test("todas las casas y profesionales semilla se declaran como ejemplo, nunca como reales", () => {
  assert.ok(casasSemilla.length >= 3);
  for (const casa of casasSemilla) {
    assert.equal(casa.semilla, true, `${casa.casa} debe ser semilla`);
    assert.ok(casa.anfitriona.length > 1);
    assert.ok(casa.ciudad.length > 1);
    assert.ok(casa.estadoRegion.length > 1);
    assert.ok(casa.pais.length > 1);
    assert.ok(casa.zona.includes("/"), `${casa.casa} necesita zona IANA`);
    assert.ok(casa.cupoMax >= 6 && casa.cupoMax <= 10);
    assert.ok(casa.horario.dia >= 0 && casa.horario.dia <= 6);
  }
  for (const pro of profesionalesSemilla) {
    assert.equal(pro.semilla, true);
    assert.ok(pro.descripcion.length > 10);
  }
});

test("Casa Zen conserva el ejemplo de negocio acordado", () => {
  const zen = casasSemilla.find((x) => x.id === "casa-zen-rosarito");
  assert.ok(zen);
  assert.equal(zen.ciudad, "Rosarito");
  assert.equal(zen.estadoRegion, "Baja California");
  assert.equal(zen.pais, "México");
  assert.equal(zen.zona, "America/Tijuana");
  assert.equal(zen.tipo, "Cena de conexión");
  assert.equal(zen.precioMXN, 750);
  assert.equal(zen.extraMXN, 150);
  assert.match(zen.extraEtiqueta, /vino/i);
  assert.ok(zen.cupoMax <= 10);
  assert.equal(precioMXN(750), "$750 MXN");
  assert.equal(precioMXN(null), "Por confirmar");
});

test("la Constelación cubre prácticas y necesidades con búsqueda sin acentos", () => {
  const practicas = nodosConstelacion.filter((n) => n.categoria === "practica").map((n) => n.etiqueta);
  const necesidades = nodosConstelacion.filter((n) => n.categoria === "necesidad").map((n) => n.etiqueta);
  for (const nombre of ["Reiki", "Respiración", "Meditación", "Runas", "Coaching", "Terapia corporal"]) {
    assert.ok(practicas.includes(nombre), `falta práctica ${nombre}`);
  }
  for (const nombre of ["Duelo", "Burnout", "Sueño", "Ansiedad", "Soledad"]) {
    assert.ok(necesidades.includes(nombre), `falta necesidad ${nombre}`);
  }
  assert.equal(coincideTexto(["Respiración"], "respiracion"), true);
  assert.equal(coincideTexto(["Duelo"], "DUELO"), true);
  assert.equal(coincideTexto(["Meditación"], "otra"), false);
});

test("las seis cargas de Cozy tienen respuesta cálida y destino real del hub", () => {
  assert.equal(cargasCozy.length, 6);
  const destinos = new Set(["#casas", "#cozy", "#ciudades", "#profesionales", "#como-funciona"]);
  for (const carga of cargasCozy) {
    assert.ok(carga.respuesta.length > 80);
    assert.ok(destinos.has(carga.sugerencia.destino));
    assert.match(carga.sugerencia.detalle, /Ejemplo|Semilla|sin datos/i);
  }
  assert.ok(copyEcosistema.cargas.nota.includes("no diagnostica"));
});

/* ----------------------- validación y persistencia ------------------------- */

test("valida solicitudes de reserva y de casa/profesional; exige consentimiento", () => {
  const reserva = solicitudSchema.safeParse(RESERVA);
  assert.equal(reserva.success, true);
  assert.equal(reserva.data.correo, "ana@example.com");

  const casa = solicitudSchema.safeParse(CASA);
  assert.equal(casa.success, true);
  assert.equal(fuenteSolicitud(casa.data), "red-holistica-casa");
  assert.equal(fuenteSolicitud(reserva.data), "red-holistica-reserva");

  const sinConsentimiento = solicitudSchema.safeParse({ ...RESERVA, consentimiento: false });
  assert.equal(sinConsentimiento.success, false);

  const descripcionCorta = solicitudSchema.safeParse({ ...CASA, descripcion: "hola" });
  assert.equal(descripcionCorta.success, false);

  const correoMalo = solicitudSchema.safeParse({ ...RESERVA, correo: "ana@" });
  assert.equal(correoMalo.success, false);
});

test("la nota de solicitud lleva origen y no excede el tamaño de la columna", () => {
  const nota = notaSolicitud(solicitudSchema.parse(RESERVA));
  assert.match(nota, /^\[solicitud-holistica\]/);
  assert.ok(nota.includes("casa-zen-rosarito"));
  assert.ok(nota.includes("750 MXN"));
  assert.ok(nota.length <= NOTA_MAX);

  const larga = notaSolicitud(
    solicitudSchema.parse({ ...CASA, descripcion: "D".repeat(400), nombre: "N".repeat(80) }),
  );
  assert.ok(larga.length <= NOTA_MAX);
  assert.equal(claveCiudadSolicitud("Mérida", "México"), "merida|mexico");
});

function dbFalso({ duplicado = false, falla = false } = {}) {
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
        return data;
      },
    },
  };
}

test("guarda en CommunityWaitlist sin cambiar el esquema y marca duplicados", async () => {
  const db = dbFalso();
  const ok = await registrarSolicitud(solicitudSchema.parse(RESERVA), { db });
  assert.deepEqual(ok, { ok: true, estado: "guardado" });
  assert.equal(db.filas.length, 1);
  assert.equal(db.filas[0].email, "ana@example.com");
  assert.equal(db.filas[0].source, "red-holistica-reserva");
  assert.equal(db.filas[0].ciudadNorm, "rosarito|mexico");
  assert.ok(db.filas[0].consentAt instanceof Date);

  const dup = await registrarSolicitud(solicitudSchema.parse(RESERVA), { db: dbFalso({ duplicado: true }) });
  assert.deepEqual(dup, { ok: true, estado: "duplicado" });
});

test("sin base y sin permiso temporal falla con honestidad; con él avisa que es temporal", async () => {
  limpiarSolicitudes();
  const sinBase = await registrarSolicitud(solicitudSchema.parse(CASA), { db: null });
  assert.equal(sinBase.ok, false);
  assert.equal(sinBase.code, "SIN_ALMACEN");

  const temporal = await registrarSolicitud(solicitudSchema.parse(CASA), { db: null, permitirTemporal: true });
  assert.deepEqual(temporal, { ok: true, estado: "temporal" });
  const temporal2 = await registrarSolicitud(solicitudSchema.parse(CASA), { db: null, permitirTemporal: true });
  assert.deepEqual(temporal2, { ok: true, estado: "temporal" });

  const fallida = await registrarSolicitud(solicitudSchema.parse(CASA), { db: dbFalso({ falla: true }) });
  assert.equal(fallida.ok, false);
  assert.equal(fallida.code, "SIN_ALMACEN");
  limpiarSolicitudes();
});

/* --------------------------- navegación y código --------------------------- */

test("Dashboard y Mi Cuenta enlazan las secciones del hub", () => {
  const nav = readFileSync(new URL("../lib/navigation.ts", import.meta.url), "utf8");
  for (const ancla of ["#como-funciona", "#ciudades", "#casas", "#constelacion", "#profesionales", "#cozy"]) {
    assert.ok(nav.includes(`/red-holistica${ancla}`), `falta ancla ${ancla} en Dashboard`);
  }
  const miCuenta = readFileSync(new URL("../app/mi-cuenta/page.tsx", import.meta.url), "utf8");
  assert.ok(miCuenta.includes("/red-holistica#casas"));
  assert.ok(miCuenta.includes("/mi-cuenta/comunidad/circulos"));
  assert.ok(miCuenta.includes("/mi-cuenta/bitacora"));
  const route = readFileSync(new URL("../app/api/[...path]/route.ts", import.meta.url), "utf8");
  assert.ok(route.includes('"holistica/solicitudes": { POST: solicitudesHolisticas.POST }'));
});

test("los componentes nuevos no usan HTML crudo, base64 ni texto corrupto", () => {
  const carpeta = new URL("../components/red-holistica/", import.meta.url);
  const nuevos = [
    "ecosistema-data.ts",
    "casas-experiencias.tsx",
    "constelacion.tsx",
    "unirse-casa.tsx",
    "cozy-comunidad.tsx",
    "red-holistica.css",
  ];
  for (const nombre of nuevos) {
    const contenido = readFileSync(new URL(nombre, carpeta), "utf8");
    assert.ok(!/dangerouslySetInnerHTML\s*=/.test(contenido), `${nombre} usa HTML crudo`);
    assert.ok(!/data:image\/[a-z]+;base64/i.test(contenido), `${nombre} incrusta base64`);
    assert.ok(!/<style[\s>]/.test(contenido), `${nombre} incrusta estilos`);
    assert.ok(!/[\u4e00-\u9fff]|H₂|□|▯|�/.test(contenido), `${nombre} tiene texto corrupto`);
  }
});
