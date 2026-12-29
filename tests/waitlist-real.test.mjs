/**
 * Fase lógica PR A · lista de espera real.
 *
 * Lo que se protege aquí:
 * 1. La ubicación se guarda normalizada en columnas (`ciudadNorm` sin acentos)
 *    junto a la nota histórica, y el consentimiento marca `consentAt`.
 * 2. El upsert es amable: correo repetido actualiza datos y responde
 *    `duplicado`, sin duplicar la fila.
 * 3. Si el código llega antes que `prisma db push` (P2022), el registro cae al
 *    formato histórico en vez de perderse.
 * 4. Los conteos salen solo de filas reales; sin lectura posible, `null`
 *    (la interfaz muestra «En formación / —», nunca una cifra).
 * 5. El parser de backfill entiende la nota histórica completa y la legada.
 */
import assert from "node:assert/strict";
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
  claveCiudad,
  contarInteresadasPorCiudad,
  conteoParaCiudad,
  datosUbicacionDe,
  parsearNotaHolistico,
  registrarEnLista,
  registroHolisticoSchema,
} = await import("../lib/holistica/waitlist.ts");

const VALIDO = {
  nombre: "Ana",
  correo: "ana@example.com",
  ciudad: "Rosarito",
  estado: "Baja California",
  pais: "México",
  zona: "America/Tijuana",
  intencion: "tribu",
  consentimiento: true,
  origen: "red-holistica",
  web: "",
};

test("la clave de ciudad quita acentos y separadores: «Mérida» = «merida»", () => {
  assert.equal(claveCiudad("Mérida", "México"), "merida|mexico");
  assert.equal(claveCiudad("  ROSARITO ", null), "rosarito|");
  assert.equal(claveCiudad("Santiago de Chile", "Chile"), "santiago de chile|chile");
});

test("datosUbicacionDe arma las columnas y solo fecha consentimiento si se marcó", () => {
  const registro = registroHolisticoSchema.parse(VALIDO);
  const datos = datosUbicacionDe(registro);
  assert.equal(datos.ciudadNorm, "rosarito|mexico");
  assert.equal(datos.estadoRegion, "Baja California");
  assert.equal(datos.source, "red-holistica");
  assert.ok(datos.consentAt instanceof Date);
  assert.equal(datos.note, "[red-holistica] Ana · Rosarito, Baja California · México · America/Tijuana · tribu");

  const sinConsentimiento = datosUbicacionDe(
    registroHolisticoSchema.parse({ ...VALIDO, consentimiento: false }),
  );
  assert.equal("consentAt" in sinConsentimiento, false);
});

test("el schema acepta el formato antiguo sin consentimiento (compatibilidad)", () => {
  const { consentimiento: _omitido, ...antiguo } = VALIDO;
  const resultado = registroHolisticoSchema.safeParse(antiguo);
  assert.equal(resultado.success, true);
  assert.equal(resultado.data.consentimiento, false);
});

test("parsearNotaHolistico entiende la nota completa y la legada corta", () => {
  const completa = parsearNotaHolistico(
    "[red-holistica] Ana · Rosarito, Baja California · México · America/Tijuana · tribu",
  );
  assert.deepEqual(completa, {
    nombre: "Ana",
    ciudad: "Rosarito",
    estadoRegion: "Baja California",
    pais: "México",
    zonaHoraria: "America/Tijuana",
    intencion: "tribu",
  });

  const legada = parsearNotaHolistico("[red-holistica] Ana · Tijuana · amor");
  assert.equal(legada.ciudad, "Tijuana");
  assert.equal(legada.pais, "");
  assert.equal(legada.intencion, "amor");

  assert.equal(parsearNotaHolistico("otra nota cualquiera"), null);
  assert.equal(parsearNotaHolistico("[red-holistica] Ana"), null);
});

function dbConUpsert({ existe = false } = {}) {
  const llamadas = { upsert: [] };
  return {
    llamadas,
    communityWaitlist: {
      async findUnique() {
        return existe ? { id: "w-1", email: "ana@example.com" } : null;
      },
      async upsert(args) {
        llamadas.upsert.push(args);
        return { id: "w-1", email: args.where.email, note: args.create.note };
      },
      async create() {
        throw new Error("create no debe usarse cuando hay upsert");
      },
    },
  };
}

test("upsert nuevo: guarda con columnas normalizadas y responde guardado", async () => {
  const db = dbConUpsert();
  const resultado = await registrarEnLista(registroHolisticoSchema.parse(VALIDO), { db });
  assert.deepEqual(resultado, { ok: true, estado: "guardado" });
  assert.equal(db.llamadas.upsert.length, 1);
  const args = db.llamadas.upsert[0];
  assert.equal(args.create.ciudadNorm, "rosarito|mexico");
  assert.equal(args.create.source, "red-holistica");
  assert.ok(args.create.consentAt instanceof Date);
});

test("upsert repetido: refresca datos y responde duplicado amable", async () => {
  const db = dbConUpsert({ existe: true });
  const resultado = await registrarEnLista(registroHolisticoSchema.parse(VALIDO), { db });
  assert.deepEqual(resultado, { ok: true, estado: "duplicado" });
  const args = db.llamadas.upsert[0];
  assert.equal(args.update.ciudad, "Rosarito");
  assert.equal(args.update.ciudadNorm, "rosarito|mexico");
});

test("sin columnas todavía (P2022): cae al registro histórico de solo nota", async () => {
  const filas = [];
  const db = {
    communityWaitlist: {
      async findUnique() {
        return null;
      },
      async create({ data }) {
        if ("ciudadNorm" in data) {
          const error = new Error("column missing");
          error.code = "P2022";
          throw error;
        }
        filas.push(data);
        return { id: "w-1", ...data };
      },
    },
  };
  const resultado = await registrarEnLista(registroHolisticoSchema.parse(VALIDO), { db });
  assert.deepEqual(resultado, { ok: true, estado: "guardado" });
  assert.deepEqual(filas, [
    {
      email: "ana@example.com",
      note: "[red-holistica] Ana · Rosarito, Baja California · México · America/Tijuana · tribu",
    },
  ]);
});

test("conteos: solo filas reales agrupadas; sin groupBy o con error, null", async () => {
  const dbOk = {
    communityWaitlist: {
      async groupBy() {
        return [
          { ciudadNorm: "tijuana|mexico", ciudad: "Tijuana", pais: "México", _count: { _all: 12 } },
          { ciudadNorm: "rosarito|mexico", ciudad: "Rosarito", pais: "México", _count: { _all: 3 } },
        ];
      },
    },
  };
  const conteos = await contarInteresadasPorCiudad(dbOk);
  assert.equal(conteos.length, 2);
  assert.equal(conteos[0].total, 12);

  const dbRota = {
    communityWaitlist: {
      async groupBy() {
        const error = new Error("table missing");
        error.code = "P2021";
        throw error;
      },
    },
  };
  assert.equal(await contarInteresadasPorCiudad(dbRota), null);
  assert.equal(await contarInteresadasPorCiudad({ communityWaitlist: {} }), null);
  assert.equal(await contarInteresadasPorCiudad(null), null);
});

test("conteoParaCiudad: clave completa, ciudad sola y ausencia honesta", () => {
  const conteos = [
    { ciudadNorm: "merida|mexico", ciudad: "Mérida", pais: "México", total: 7 },
    { ciudadNorm: "santiago|chile", ciudad: "Santiago", pais: "Chile", total: 2 },
    { ciudadNorm: "santiago|republica dominicana", ciudad: "Santiago", pais: "Rep. Dominicana", total: 5 },
  ];
  assert.equal(conteoParaCiudad(conteos, "Mérida", "México"), 7);
  assert.equal(conteoParaCiudad(conteos, "merida", "México"), 7);
  assert.equal(conteoParaCiudad(conteos, "Mérida"), 7, "sin país, si es única se encuentra");
  assert.equal(conteoParaCiudad(conteos, "Santiago"), undefined, "ambiguo sin país: no se adivina");
  assert.equal(conteoParaCiudad(conteos, "Santiago", "Chile"), 2);
  assert.equal(conteoParaCiudad(conteos, "Ensenada", "México"), undefined);
  assert.equal(conteoParaCiudad(null, "Mérida", "México"), undefined);
});
