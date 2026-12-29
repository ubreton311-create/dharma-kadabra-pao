/**
 * Fase lógica PR D · Cozy de miembro real + memoria consentida.
 *
 * Lo que se protege aquí:
 * 1. Aislamiento estricto: otra clienta no puede leer, renombrar, archivar,
 *    borrar ni enviar a una conversación ajena (mismo 404 que lo inexistente).
 * 2. Memoria apagada por defecto: sin consentimiento vigente no se inyecta
 *    nada al prompt; revocar borra las memorias y apaga el consentimiento.
 * 3. Envío real con proveedor inyectado; sin proveedor (o si falla) se
 *    guarda el aviso honesto de degradación, jamás una respuesta simulada.
 * 4. El prompt lleva como máximo las últimas 20 piezas del historial.
 * 5. Orden de proveedores DeepSeek → OpenAI → ninguno; errores tipados.
 * 6. Puertas: flag V2 / flag memoria / sesión / capacidad, con códigos que
 *    el router traduce a 401/403 uniformes.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    const padre = context.parentURL ?? "";
    if (padre.includes("/lib/cozy/service.ts")) {
      if (specifier === "../prisma") {
        return { url: "data:text/javascript,export const prisma = globalThis.__cozyPrisma;", shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    if (padre.includes("/lib/cozy/access.ts")) {
      // Stubs de sesión/entitlements: los gates de este test usan deps inyectadas.
      if (specifier === "../rbac") {
        return { url: "data:text/javascript,export const getCustomerPrincipal = (...a)=>(globalThis.__cozyGetPrincipal ?? (async()=>null))(...a);", shortCircuit: true };
      }
      if (specifier === "../customer-auth") {
        return { url: "data:text/javascript,export const getCustomerSessionState = (...a)=>(globalThis.__cozyGetSessionState ?? (async()=>({status:'none'})))(...a);", shortCircuit: true };
      }
      if (specifier === "../entitlements") {
        return { url: "data:text/javascript,export const canAccess = (...a)=>(globalThis.__cozyCanAccess ?? (async()=>false))(...a);", shortCircuit: true };
      }
      if (specifier === "../features") return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const AHORA = new Date("2026-12-29T12:00:00Z");
let seq = 0;
let reloj = 0;
const id = () => `id-${++seq}`;
const fecha = () => new Date(AHORA.getTime() + ++reloj * 1000);

function coincide(fila, where = {}) {
  for (const [clave, valor] of Object.entries(where)) {
    if (valor && typeof valor === "object" && "in" in valor) {
      if (!valor.in.includes(fila[clave])) return false;
    } else if (fila[clave] !== valor) return false;
  }
  return true;
}

function delegate(rows, defaults = {}) {
  return {
    findMany: async ({ where = {}, orderBy, take } = {}) => {
      let filas = rows.filter((f) => coincide(f, where));
      const criterio = orderBy && Object.entries(orderBy)[0];
      if (criterio) {
        const [campo, direccion] = criterio;
        filas = [...filas].sort((a, b) => (direccion === "desc" ? b[campo] - a[campo] : a[campo] - b[campo]));
      }
      if (take) filas = filas.slice(0, take);
      return filas;
    },
    findFirst: async ({ where }) => rows.find((f) => coincide(f, where)) ?? null,
    findUnique: async ({ where }) => rows.find((f) => coincide(f, where)) ?? null,
    create: async ({ data }) => {
      const fila = { id: id(), createdAt: fecha(), updatedAt: fecha(), ...defaults, ...data };
      rows.push(fila);
      return fila;
    },
    update: async ({ where, data }) => {
      const fila = rows.find((f) => f.id === where.id);
      Object.assign(fila, data, { updatedAt: fecha() });
      return fila;
    },
    upsert: async ({ where, create, update }) => {
      const fila = rows.find((f) => coincide(f, where));
      if (fila) {
        Object.assign(fila, update, { updatedAt: fecha() });
        return fila;
      }
      const nueva = { id: id(), createdAt: fecha(), updatedAt: fecha(), ...defaults, ...create };
      rows.push(nueva);
      return nueva;
    },
    delete: async ({ where }) => {
      const i = rows.findIndex((f) => f.id === where.id);
      const [fila] = rows.splice(i, 1);
      return fila;
    },
    deleteMany: async ({ where = {} }) => {
      let count = 0;
      for (let i = rows.length - 1; i >= 0; i--) {
        if (coincide(rows[i], where)) {
          rows.splice(i, 1);
          count++;
        }
      }
      return { count };
    },
  };
}

function crearDb() {
  const db = {
    conversaciones: [],
    mensajes: [],
    memorias: [],
    consentimientos: [],
  };
  db.cozyConversation = delegate(db.conversaciones, { title: "", status: "ACTIVE" });
  db.cozyMessage = delegate(db.mensajes, { provider: "" });
  db.cozyMemory = delegate(db.memorias, { source: "explicit", active: true, expiresAt: null });
  db.cozyMemoryConsent = delegate(db.consentimientos, {
    active: false,
    consentedAt: null,
    revokedAt: null,
    expiresAt: null,
  });
  return db;
}

globalThis.__cozyPrisma = crearDb();

const svc = await import("../lib/cozy/service.ts");
const prov = await import("../lib/cozy/provider.ts");
const acceso = await import("../lib/cozy/access.ts");
const prompts = await import("../lib/cozy/prompts.ts");

const {
  listarConversaciones,
  crearConversacion,
  obtenerConversacion,
  renombrarConversacion,
  archivarConversacion,
  borrarConversacion,
  obtenerConsentimiento,
  consentimientoVigente,
  activarMemoria,
  revocarMemoria,
  listarMemorias,
  crearMemoria,
  editarMemoria,
  borrarMemoria,
  memoriasParaPrompt,
  buscarEnConocimiento,
  enviarMensaje,
  AVISO_DEGRADADO_EXPORT,
} = svc;
const { ErrorProveedor, ProveedorOpenAICompatible, resolverProveedor } = prov;

const ANA = "ana";
const BETO = "beto";

async function escenario() {
  const db = crearDb();
  const deAna = await crearConversacion(ANA, {}, db);
  const deBeto = await crearConversacion(BETO, { title: "Intenciones" }, db);
  return { db, deAna, deBeto };
}

/* ------------------------------- aislamiento ------------------------------- */

test("aislamiento: cada clienta solo lista y abre lo suyo", async () => {
  const { db, deAna, deBeto } = await escenario();
  await enviarMensaje(
    { customerId: ANA, conversationId: deAna.id, content: "Hoy quiero ordenar mi práctica", provider: null, memorias: [] },
    AHORA,
    db,
  );

  const listaAna = await listarConversaciones(ANA, {}, db);
  assert.equal(listaAna.length, 1);
  assert.equal(listaAna[0].id, deAna.id);
  assert.equal(listaAna[0].messageCount, 2);

  const detalle = await obtenerConversacion(ANA, deAna.id, db);
  assert.equal(detalle.ok, true);
  assert.equal(detalle.data.messages.length, 2);
  assert.match(detalle.data.title, /Hoy quiero/);

  // Lo ajeno y lo inexistente son el mismo 404, sin filtrar existencia.
  const ajena = await obtenerConversacion(ANA, deBeto.id, db);
  const inexistente = await obtenerConversacion(ANA, "no-existe", db);
  assert.deepEqual(ajena, inexistente);
  assert.equal(ajena.status, 404);
  assert.equal(ajena.code, "NOT_FOUND");
});

test("aislamiento: renombrar, archivar, borrar y enviar a lo ajeno → 404 sin tocar nada", async () => {
  const { db, deBeto } = await escenario();

  assert.equal((await renombrarConversacion(ANA, deBeto.id, "robado", db)).status, 404);
  assert.equal((await archivarConversacion(ANA, deBeto.id, true, db)).status, 404);
  assert.equal((await borrarConversacion(ANA, deBeto.id, db)).status, 404);
  const envio = await enviarMensaje(
    { customerId: ANA, conversationId: deBeto.id, content: "hola", provider: null, memorias: [] },
    AHORA,
    db,
  );
  assert.equal(envio.status, 404);
  assert.equal(db.mensajes.length, 0);

  const intacta = await obtenerConversacion(BETO, deBeto.id, db);
  assert.equal(intacta.ok, true);
  assert.equal(intacta.data.title, "Intenciones");
  assert.equal(intacta.data.status, "ACTIVE");
});

test("conversaciones: renombrar, archivar y borrar propias funcionan", async () => {
  const { db, deAna } = await escenario();

  const renombrada = await renombrarConversacion(ANA, deAna.id, "  Mi práctica  ", db);
  assert.equal(renombrada.ok, true);
  assert.equal(renombrada.data.title, "Mi práctica");

  const archivada = await archivarConversacion(ANA, deAna.id, true, db);
  assert.equal(archivada.data.status, "ARCHIVED");
  assert.equal((await listarConversaciones(ANA, {}, db)).length, 0);
  assert.equal((await listarConversaciones(ANA, { includeArchived: true }, db)).length, 1);

  assert.equal((await borrarConversacion(ANA, deAna.id, db)).ok, true);
  assert.equal((await obtenerConversacion(ANA, deAna.id, db)).status, 404);
});

/* --------------------------- consentimiento/memoria ------------------------ */

test("memoria: nace apagada; sin consentimiento vigente no entra al prompt", async () => {
  const { db } = await escenario();

  assert.deepEqual(await obtenerConsentimiento(ANA, db), {
    active: false,
    consentedAt: null,
    revokedAt: null,
    expiresAt: null,
  });
  assert.equal(await consentimientoVigente(ANA, AHORA, db), false);

  // Una memoria sembrada a mano tampoco se usa sin consentimiento, y el
  // servicio se niega a GUARDAR una nueva hasta que la clienta active.
  await db.cozyMemory.create({ data: { customerId: ANA, content: "Prefiero respuestas cortas" } });
  assert.deepEqual(await memoriasParaPrompt(ANA, AHORA, db), []);
  const sinConsentimiento = await crearMemoria(ANA, { content: "No debería guardarse" }, db);
  assert.deepEqual(
    { ok: sinConsentimiento.ok, status: sinConsentimiento.status, code: sinConsentimiento.code },
    { ok: false, status: 409, code: "CONSENT_REQUIRED" },
  );
  assert.equal(db.memorias.filter((m) => m.customerId === ANA).length, 1);

  const activada = await activarMemoria(ANA, AHORA, db);
  assert.equal(activada.active, true);
  assert.equal(activada.consentedAt.getTime(), AHORA.getTime());
  assert.deepEqual(await memoriasParaPrompt(ANA, AHORA, db), ["Prefiero respuestas cortas"]);
});

test("memoria: revocar apaga el consentimiento y BORRA las memorias guardadas", async () => {
  const { db } = await escenario();
  await activarMemoria(ANA, AHORA, db);
  await crearMemoria(ANA, { content: "Mi práctica es por las mañanas" }, db);
  await crearMemoria(ANA, { content: "Segunda memoria" }, db);
  assert.equal((await listarMemorias(ANA, AHORA, db)).length, 2);

  const revocada = await revocarMemoria(ANA, AHORA, db);
  assert.equal(revocada.active, false);
  assert.equal(revocada.revokedAt.getTime(), AHORA.getTime());
  assert.equal(db.memorias.filter((m) => m.customerId === ANA).length, 0);
  assert.deepEqual(await memoriasParaPrompt(ANA, AHORA, db), []);
  assert.equal(await consentimientoVigente(ANA, AHORA, db), false);
});

test("memoria: consentimiento vencido y memorias vencidas no se usan", async () => {
  const { db } = await escenario();
  await activarMemoria(ANA, AHORA, db);
  await crearMemoria(ANA, { content: "Vigente" }, db);
  await crearMemoria(ANA, { content: "Vencida", expiresAt: new Date(AHORA.getTime() - 1000) }, db);
  assert.deepEqual((await listarMemorias(ANA, AHORA, db)).map((m) => m.content), ["Vigente"]);

  db.consentimientos[0].expiresAt = new Date(AHORA.getTime() - 1000);
  assert.equal(await consentimientoVigente(ANA, AHORA, db), false);
  assert.deepEqual(await memoriasParaPrompt(ANA, AHORA, db), []);
});

test("memoria: CRUD propio con aislamiento entre clientas", async () => {
  const { db } = await escenario();
  await activarMemoria(ANA, AHORA, db);
  await activarMemoria(BETO, AHORA, db);
  const mia = (await crearMemoria(ANA, { content: "  Respira antes de responder  " }, db)).data;
  assert.equal(mia.content, "Respira antes de responder");
  const deBeto = (await crearMemoria(BETO, { content: "Memoria de Beto" }, db)).data;

  const editada = await editarMemoria(ANA, mia.id, { content: "Respira y escucha" }, db);
  assert.equal(editada.ok, true);
  assert.equal(editada.data.content, "Respira y escucha");

  assert.equal((await editarMemoria(ANA, deBeto.id, { content: "robada" }, db)).status, 404);
  assert.equal((await borrarMemoria(ANA, deBeto.id, db)).status, 404);
  assert.equal((await borrarMemoria(ANA, mia.id, db)).ok, true);
  assert.deepEqual((await listarMemorias(BETO, AHORA, db)).map((m) => m.content), ["Memoria de Beto"]);
});

test("memoria: el prompt recibe como máximo 8 memorias", async () => {
  const { db } = await escenario();
  await activarMemoria(ANA, AHORA, db);
  for (let i = 1; i <= 10; i++) {
    await crearMemoria(ANA, { content: `Memoria ${i}` }, db);
  }
  const paraPrompt = await memoriasParaPrompt(ANA, AHORA, db);
  assert.equal(paraPrompt.length, svc.MEMORIAS_PROMPT_MAX);
});

/* ----------------------------------- envío --------------------------------- */

test("envío real: persiste ambos mensajes y el prompt lleva sistema + memoria autorizada", async () => {
  const { db, deAna } = await escenario();
  let capturado = null;
  const proveedor = {
    nombre: "deepseek",
    modelo: "deepseek-chat",
    chat: async (mensajes) => {
      capturado = mensajes;
      return { content: "Claro, empecemos por tres respiraciones.", provider: "deepseek", model: "deepseek-chat" };
    },
  };

  const resultado = await enviarMensaje(
    {
      customerId: ANA,
      conversationId: deAna.id,
      content: "Necesito bajar el ruido de hoy",
      provider: proveedor,
      memorias: ["Prefiero respuestas cortas"],
    },
    AHORA,
    db,
  );
  assert.equal(resultado.ok, true);
  assert.equal(resultado.data.degradado, false);
  assert.equal(resultado.data.assistantMessage.content, "Claro, empecemos por tres respiraciones.");
  assert.equal(resultado.data.assistantMessage.provider, "deepseek");
  assert.equal(db.mensajes.length, 2);

  const sistema = capturado[0];
  assert.equal(sistema.role, "system");
  assert.match(sistema.content, /No eres Paola/);
  assert.match(sistema.content, /Prefiero respuestas cortas/);
  assert.equal(capturado.at(-1).content, "Necesito bajar el ruido de hoy");
});

test("fallback honesto: sin proveedor o con proveedor caído guarda el aviso de degradación", async () => {
  const { db, deAna } = await escenario();

  const sinProveedor = await enviarMensaje(
    { customerId: ANA, conversationId: deAna.id, content: "Hola", provider: null, memorias: [] },
    AHORA,
    db,
  );
  assert.equal(sinProveedor.ok, true);
  assert.equal(sinProveedor.data.degradado, true);
  assert.equal(sinProveedor.data.assistantMessage.provider, "local-fallback");
  assert.equal(sinProveedor.data.assistantMessage.content, AVISO_DEGRADADO_EXPORT);

  const caido = {
    nombre: "deepseek",
    modelo: "deepseek-chat",
    chat: async () => {
      throw new ErrorProveedor("http", "El proveedor respondió 500.", 500);
    },
  };
  const conFallo = await enviarMensaje(
    { customerId: ANA, conversationId: deAna.id, content: "¿Sigues ahí?", provider: caido, memorias: [] },
    AHORA,
    db,
  );
  assert.equal(conFallo.data.degradado, true);
  assert.equal(conFallo.data.assistantMessage.content, AVISO_DEGRADADO_EXPORT);
  // El mensaje de la persona quedó guardado en ambos casos.
  assert.equal(db.mensajes.filter((m) => m.role === "user").length, 2);
});

test("límites: el historial del prompt se acota a las últimas 20 piezas; mensaje vacío → 400", async () => {
  const { db, deAna } = await escenario();
  for (let i = 1; i <= 25; i++) {
    await db.cozyMessage.create({
      data: {
        conversationId: deAna.id,
        role: i % 2 ? "user" : "assistant",
        content: `pieza ${i}`,
        provider: "fake",
      },
    });
  }

  let capturado = null;
  const proveedor = {
    nombre: "fake",
    modelo: "fake-1",
    chat: async (mensajes) => {
      capturado = mensajes;
      return { content: "ok", provider: "fake", model: "fake-1" };
    },
  };
  const resultado = await enviarMensaje(
    { customerId: ANA, conversationId: deAna.id, content: "mensaje actual", provider: proveedor, memorias: [] },
    AHORA,
    db,
  );
  assert.equal(resultado.ok, true);
  const piezas = capturado.slice(1);
  assert.equal(piezas.length, svc.HISTORIAL_VENTANA);
  assert.equal(piezas.at(-1).content, "mensaje actual");
  assert.ok(!piezas.some((p) => p.content === "pieza 1"));

  const vacio = await enviarMensaje(
    { customerId: ANA, conversationId: deAna.id, content: "   ", provider: proveedor, memorias: [] },
    AHORA,
    db,
  );
  assert.deepEqual({ status: vacio.status, code: vacio.code }, { status: 400, code: "INVALID_INPUT" });

  const largo = await enviarMensaje(
    { customerId: ANA, conversationId: deAna.id, content: "x".repeat(5000), provider: proveedor, memorias: [] },
    AHORA,
    db,
  );
  assert.equal(largo.data.userMessage.content.length, svc.MENSAJE_MAX);
});

test("RAG preparado: sin pgvector verificado, la búsqueda devuelve [] y el prompt no inventa fuentes", async () => {
  const { db, deAna } = await escenario();
  assert.deepEqual(await buscarEnConocimiento("runas", db), []);

  let capturado = null;
  const proveedor = {
    nombre: "fake",
    modelo: "fake-1",
    chat: async (mensajes) => {
      capturado = mensajes;
      return { content: "ok", provider: "fake", model: "fake-1" };
    },
  };
  await enviarMensaje(
    { customerId: ANA, conversationId: deAna.id, content: "¿Qué sigue en mi práctica?", provider: proveedor, memorias: [], ragEnabled: true },
    AHORA,
    db,
  );
  assert.ok(!capturado[0].content.includes("Fuentes del espacio"));
});

/* --------------------------------- proveedor -------------------------------- */

test("proveedor: orden DeepSeek → OpenAI → ninguno, con lectura real del cuerpo", async () => {
  assert.equal(resolverProveedor({}), null);

  const llamadas = [];
  const fetchOk = async (url, init) => {
    llamadas.push({ url, init });
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: "  Hola con calma  " } }] }),
    };
  };

  const deep = resolverProveedor(
    { DEEPSEEK_API_KEY: "k-deep", OPENAI_API_KEY: "k-open", DEEPSEEK_MODEL: "deepseek-reasoner" },
    fetchOk,
  );
  assert.equal(deep.nombre, "deepseek");
  const respuesta = await deep.chat([{ role: "user", content: "hola" }]);
  assert.deepEqual(respuesta, { content: "Hola con calma", provider: "deepseek", model: "deepseek-reasoner" });
  assert.match(llamadas[0].url, /^https:\/\/api\.deepseek\.com\/chat\/completions$/);
  assert.equal(llamadas[0].init.headers.Authorization, "Bearer k-deep");
  const cuerpo = JSON.parse(llamadas[0].init.body);
  assert.equal(cuerpo.model, "deepseek-reasoner");

  const openai = resolverProveedor({ OPENAI_API_KEY: "k-open" }, fetchOk);
  assert.equal(openai.nombre, "openai");
  assert.equal(openai.modelo, "gpt-4o-mini");
});

test("proveedor: errores tipados sin llave, HTTP y respuesta vacía", async () => {
  const sinLlave = new ProveedorOpenAICompatible({ nombre: "deepseek", baseUrl: "https://x", apiKey: "", modelo: "m" });
  await assert.rejects(() => sinLlave.chat([]), (e) => e instanceof ErrorProveedor && e.tipo === "no_configurado");

  const http = new ProveedorOpenAICompatible({
    nombre: "deepseek",
    baseUrl: "https://x",
    apiKey: "k",
    modelo: "m",
    fetchFn: async () => ({ ok: false, status: 503, json: async () => ({}) }),
  });
  await assert.rejects(
    () => http.chat([]),
    (e) => e instanceof ErrorProveedor && e.tipo === "http" && e.status === 503,
  );

  const vacio = new ProveedorOpenAICompatible({
    nombre: "openai",
    baseUrl: "https://x",
    apiKey: "k",
    modelo: "m",
    fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "  " } }] }) }),
  });
  await assert.rejects(() => vacio.chat([]), (e) => e instanceof ErrorProveedor && e.tipo === "vacio");

  const red = new ProveedorOpenAICompatible({
    nombre: "deepseek",
    baseUrl: "https://x",
    apiKey: "k",
    modelo: "m",
    fetchFn: async () => {
      throw new TypeError("fetch failed");
    },
  });
  await assert.rejects(() => red.chat([]), (e) => e instanceof ErrorProveedor && e.tipo === "red");
});

/* ----------------------------------- gates ---------------------------------- */

test("puertas: flag V2, sesión requerida/vencida y capacidad de memoria", async () => {
  const conSesion = async () => ({ id: ANA });
  const sinSesion = async () => null;
  const estadoNinguno = async () => ({ status: "none" });
  const estadoVencido = async () => ({ status: "expired" });

  const apagado = await acceso.cozySessionGate({
    v2Enabled: () => false,
    getPrincipal: conSesion,
    getSessionState: estadoNinguno,
  });
  assert.deepEqual({ status: apagado.status, code: apagado.code }, { status: 403, code: "FEATURE_DISABLED" });

  const requerida = await acceso.cozySessionGate({
    v2Enabled: () => true,
    getPrincipal: sinSesion,
    getSessionState: estadoNinguno,
  });
  assert.deepEqual({ status: requerida.status, code: requerida.code }, { status: 401, code: "SESSION_REQUIRED" });

  const vencida = await acceso.cozySessionGate({
    v2Enabled: () => true,
    getPrincipal: sinSesion,
    getSessionState: estadoVencido,
  });
  assert.deepEqual({ status: vencida.status, code: vencida.code }, { status: 401, code: "SESSION_EXPIRED" });

  const ok = await acceso.cozySessionGate({ v2Enabled: () => true, getPrincipal: conSesion, getSessionState: estadoNinguno });
  assert.deepEqual(ok, { ok: true, customerId: ANA });

  const memoriaApagada = await acceso.cozyMemoryGate({
    memoryEnabled: () => false,
    getPrincipal: conSesion,
    getSessionState: estadoNinguno,
    hasEntitlement: async () => true,
  });
  assert.equal(memoriaApagada.code, "FEATURE_DISABLED");

  const sinCapacidad = await acceso.cozyMemoryGate({
    memoryEnabled: () => true,
    getPrincipal: conSesion,
    getSessionState: estadoNinguno,
    hasEntitlement: async () => false,
  });
  assert.deepEqual({ status: sinCapacidad.status, code: sinCapacidad.code }, { status: 403, code: "MEMBERSHIP_REQUIRED" });

  const conCapacidad = await acceso.cozyMemoryGate({
    memoryEnabled: () => true,
    getPrincipal: conSesion,
    getSessionState: estadoNinguno,
    hasEntitlement: async (customerId, key) => customerId === ANA && key === "COZY_MEMORY",
  });
  assert.deepEqual(conCapacidad, { ok: true, customerId: ANA });
});

/* ---------------------------------- prompts --------------------------------- */

test("prompts: bloque de memoria vacío si no hay nada autorizado; título acotado", () => {
  assert.equal(prompts.bloqueMemoria([]), "");
  assert.match(prompts.bloqueMemoria(["dato uno"]), /dato uno/);
  assert.equal(prompts.tituloDesdeMensaje("  hola\n  mundo  "), "hola mundo");
  assert.ok(prompts.tituloDesdeMensaje("x".repeat(200)).length <= 49);
  assert.match(prompts.SYSTEM_PROMPT_COZY, /no sustituyes a una terapeuta/);
});
