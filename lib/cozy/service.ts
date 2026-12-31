/**
 * Cozy de miembro · Fase lógica PR D (servicio de datos y orquestación).
 *
 * Aislamiento estricto: toda conversación/mensaje/memoria se busca siempre
 * con `customerId`; lo ajeno es el mismo 404 que lo inexistente.
 *
 * Memoria: nace apagada. Solo se inyecta al prompt si el consentimiento
 * está activo y vigente (y el handler encendió el flag de memoria).
 * Revocar borra las memorias guardadas al instante.
 *
 * Envío: persiste el mensaje de la persona, arma el prompt (sistema +
 * memoria autorizada + últimos mensajes) y llama al proveedor inyectado.
 * Si el proveedor falla o no hay ninguno, guarda el aviso honesto de
 * degradación (`provider: "local-fallback"`) — nunca una respuesta
 * simulada.
 */
import { prisma } from "../prisma";
import { AVISO_DEGRADADO, SYSTEM_PROMPT_COZY, bloqueMemoria, systemPromptCozy, tituloDesdeMensaje } from "./prompts";
import { RESPUESTA_CRISIS, detectarCrisis } from "./crisis";
import {
  COZY_PREFERENCE_DEFAULT,
  preferenceFromInput,
  preferenceFromRow,
  type CozyPreferenceInput,
  type CozyPreferenceNormalized,
  type CozyPreferenceRow,
} from "./preferences";
import { razonesDeTema, type CozyReason } from "./razones";
import { ErrorProveedor, type AIProvider, type MensajeChat } from "./provider";

/* ----------------------------------- filas ----------------------------------- */

export interface CozyConversationRow {
  id: string;
  customerId: string;
  title: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CozyMessageRow {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  provider: string;
  createdAt: Date;
}

export interface CozyMemoryRow {
  id: string;
  customerId: string;
  content: string;
  source: string;
  active: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CozyMemoryConsentRow {
  id: string;
  customerId: string;
  active: boolean;
  consentedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

type Delegate<T> = {
  findMany(args: any): Promise<T[]>;
  findUnique(args: any): Promise<T | null>;
  findFirst?(args: any): Promise<T | null>;
  create(args: any): Promise<T>;
  update(args: any): Promise<T>;
  upsert?(args: any): Promise<T>;
  delete?(args: any): Promise<T>;
  deleteMany?(args: any): Promise<{ count: number }>;
};

export interface CozyDb {
  cozyConversation: Delegate<CozyConversationRow>;
  cozyMessage: Delegate<CozyMessageRow>;
  cozyMemory: Delegate<CozyMemoryRow>;
  cozyMemoryConsent: Delegate<CozyMemoryConsentRow>;
  cozyPreference?: Delegate<CozyPreferenceRow & { id: string; customerId: string }>;
  cozyKnowledgeChunk?: Delegate<{ id: string; source: string; title: string; text: string }>;
}

function prismaDb(): CozyDb {
  return prisma as unknown as CozyDb;
}

/* --------------------------------- constantes -------------------------------- */

export const MENSAJE_MAX = 4000;
export const TITULO_MAX = 120;
export const MEMORIA_MAX = 500;
export const HISTORIAL_VENTANA = 20; // últimos mensajes que entran al prompt
export const MEMORIAS_PROMPT_MAX = 8;

/* --------------------------------- resultado --------------------------------- */

export type CozyFailure = { ok: false; status: number; error: string; code?: string };
export type CozyResult<T> = { ok: true; data: T } | CozyFailure;

const noExiste = (que = "conversación"): CozyFailure => ({
  ok: false,
  status: 404,
  error: que === "conversación" ? "Esa conversación no existe." : `Esa ${que} no existe.`,
  code: "NOT_FOUND",
});

/* ------------------------------------ DTOs ----------------------------------- */

export interface ConversacionResumen {
  id: string;
  title: string;
  status: string;
  updatedAt: Date;
  messageCount: number;
}

export interface MensajeDto {
  id: string;
  role: string;
  content: string;
  provider: string;
  createdAt: Date;
}

export interface ConversacionDetalle extends ConversacionResumen {
  messages: MensajeDto[];
}

export interface MemoriaDto {
  id: string;
  content: string;
  source: string;
  active: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConsentimientoDto {
  active: boolean;
  consentedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date | null;
}

function aResumen(row: CozyConversationRow, messageCount: number): ConversacionResumen {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    updatedAt: row.updatedAt,
    messageCount,
  };
}

function aMensaje(row: CozyMessageRow): MensajeDto {
  return { id: row.id, role: row.role, content: row.content, provider: row.provider, createdAt: row.createdAt };
}

function aMemoria(row: CozyMemoryRow): MemoriaDto {
  return {
    id: row.id,
    content: row.content,
    source: row.source,
    active: row.active,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function aConsentimiento(row: CozyMemoryConsentRow | null): ConsentimientoDto {
  if (!row) return { active: false, consentedAt: null, revokedAt: null, expiresAt: null };
  return {
    active: row.active,
    consentedAt: row.consentedAt,
    revokedAt: row.revokedAt,
    expiresAt: row.expiresAt,
  };
}

/* ------------------------------- conversaciones ------------------------------ */

async function conversacionPropia(
  db: CozyDb,
  customerId: string,
  id: string,
): Promise<CozyConversationRow | null> {
  return db.cozyConversation.findFirst!({
    where: { id, customerId },
  });
}

export async function listarConversaciones(
  customerId: string,
  entrada: { includeArchived?: boolean } = {},
  db: CozyDb = prismaDb(),
): Promise<ConversacionResumen[]> {
  const filas = await db.cozyConversation.findMany({
    where: entrada.includeArchived
      ? { customerId }
      : { customerId, status: "ACTIVE" },
    orderBy: { updatedAt: "desc" },
  });
  if (filas.length === 0) return [];
  const mensajes = await db.cozyMessage.findMany({
    where: { conversationId: { in: filas.map((f) => f.id) } },
    select: { conversationId: true },
  });
  const conteos = new Map<string, number>();
  for (const m of mensajes) conteos.set(m.conversationId, (conteos.get(m.conversationId) ?? 0) + 1);
  return filas.map((f) => aResumen(f, conteos.get(f.id) ?? 0));
}

export async function crearConversacion(
  customerId: string,
  entrada: { title?: string } = {},
  db: CozyDb = prismaDb(),
): Promise<ConversacionResumen> {
  const fila = await db.cozyConversation.create({
    data: {
      customerId,
      title: (entrada.title ?? "").trim().slice(0, TITULO_MAX),
      status: "ACTIVE",
    },
  });
  return aResumen(fila, 0);
}

export async function obtenerConversacion(
  customerId: string,
  id: string,
  db: CozyDb = prismaDb(),
): Promise<CozyResult<ConversacionDetalle>> {
  const fila = await conversacionPropia(db, customerId, id);
  if (!fila) return noExiste();
  const mensajes = await db.cozyMessage.findMany({
    where: { conversationId: fila.id },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  return {
    ok: true,
    data: {
      ...aResumen(fila, mensajes.length),
      messages: mensajes.map(aMensaje),
    },
  };
}

export async function renombrarConversacion(
  customerId: string,
  id: string,
  title: string,
  db: CozyDb = prismaDb(),
): Promise<CozyResult<ConversacionResumen>> {
  const fila = await conversacionPropia(db, customerId, id);
  if (!fila) return noExiste();
  const actualizada = await db.cozyConversation.update({
    where: { id },
    data: { title: title.trim().slice(0, TITULO_MAX) },
  });
  const mensajes = await db.cozyMessage.findMany({
    where: { conversationId: id },
    select: { id: true },
  });
  return { ok: true, data: aResumen(actualizada, mensajes.length) };
}

export async function archivarConversacion(
  customerId: string,
  id: string,
  archivada: boolean,
  db: CozyDb = prismaDb(),
): Promise<CozyResult<ConversacionResumen>> {
  const fila = await conversacionPropia(db, customerId, id);
  if (!fila) return noExiste();
  const actualizada = await db.cozyConversation.update({
    where: { id },
    data: { status: archivada ? "ARCHIVED" : "ACTIVE" },
  });
  const mensajes = await db.cozyMessage.findMany({
    where: { conversationId: id },
    select: { id: true },
  });
  return { ok: true, data: aResumen(actualizada, mensajes.length) };
}

export async function borrarConversacion(
  customerId: string,
  id: string,
  db: CozyDb = prismaDb(),
): Promise<CozyResult<{ id: string }>> {
  const fila = await conversacionPropia(db, customerId, id);
  if (!fila) return noExiste();
  await db.cozyConversation.delete!({ where: { id } });
  return { ok: true, data: { id } };
}

/* ----------------------------------- memoria --------------------------------- */

export async function obtenerConsentimiento(
  customerId: string,
  db: CozyDb = prismaDb(),
): Promise<ConsentimientoDto> {
  const fila = await db.cozyMemoryConsent.findUnique({
    where: { customerId },
  });
  return aConsentimiento(fila);
}

/** ¿El consentimiento permite usar memoria AHORA (activo y no vencido)? */
export async function consentimientoVigente(
  customerId: string,
  now: Date = new Date(),
  db: CozyDb = prismaDb(),
): Promise<boolean> {
  const estado = await obtenerConsentimiento(customerId, db);
  if (!estado.active) return false;
  if (estado.expiresAt && estado.expiresAt <= now) return false;
  return true;
}

/** Activa el consentimiento (registra consentedAt solo al pasar de apagado a encendido). */
export async function activarMemoria(
  customerId: string,
  now: Date = new Date(),
  db: CozyDb = prismaDb(),
): Promise<ConsentimientoDto> {
  const previo = await db.cozyMemoryConsent.findUnique({ where: { customerId } });
  const fila = await db.cozyMemoryConsent.upsert!({
    where: { customerId },
    create: { customerId, active: true, consentedAt: now, revokedAt: null, expiresAt: null },
    update: {
      active: true,
      consentedAt: previo?.active ? previo.consentedAt : now,
      revokedAt: null,
      expiresAt: null,
    },
  });
  return aConsentimiento(fila);
}

/** Revoca: apaga el consentimiento y BORRA las memorias guardadas. */
export async function revocarMemoria(
  customerId: string,
  now: Date = new Date(),
  db: CozyDb = prismaDb(),
): Promise<ConsentimientoDto> {
  await db.cozyMemory.deleteMany!({ where: { customerId } });
  const fila = await db.cozyMemoryConsent.upsert!({
    where: { customerId },
    create: { customerId, active: false, consentedAt: null, revokedAt: now, expiresAt: null },
    update: { active: false, revokedAt: now },
  });
  return aConsentimiento(fila);
}

export async function listarMemorias(
  customerId: string,
  now: Date = new Date(),
  db: CozyDb = prismaDb(),
): Promise<MemoriaDto[]> {
  const filas = await db.cozyMemory.findMany({
    where: { customerId, active: true },
    orderBy: { createdAt: "desc" },
  });
  return filas
    .filter((f) => !f.expiresAt || f.expiresAt > now)
    .map(aMemoria);
}

export async function crearMemoria(
  customerId: string,
  entrada: { content: string; source?: string; expiresAt?: Date | null },
  db: CozyDb = prismaDb(),
): Promise<CozyResult<MemoriaDto>> {
  // Sin consentimiento vigente no se guarda memoria alguna (la promesa del
  // panel es literal): primero se activa, luego se guarda.
  if (!(await consentimientoVigente(customerId, new Date(), db))) {
    return {
      ok: false,
      status: 409,
      error: "Activa la memoria de Cozy antes de guardar una memoria.",
      code: "CONSENT_REQUIRED",
    };
  }
  const fila = await db.cozyMemory.create({
    data: {
      customerId,
      content: entrada.content.trim().slice(0, MEMORIA_MAX),
      source: entrada.source ?? "explicit",
      active: true,
      expiresAt: entrada.expiresAt ?? null,
    },
  });
  return { ok: true, data: aMemoria(fila) };
}

export async function editarMemoria(
  customerId: string,
  id: string,
  parche: { content?: string; active?: boolean; expiresAt?: Date | null },
  db: CozyDb = prismaDb(),
): Promise<CozyResult<MemoriaDto>> {
  const actual = await db.cozyMemory.findFirst!({
    where: { id, customerId },
  });
  if (!actual) return noExiste("memoria");
  const datos: Record<string, unknown> = {};
  if (parche.content !== undefined) datos.content = parche.content.trim().slice(0, MEMORIA_MAX);
  if (parche.active !== undefined) datos.active = parche.active;
  if (parche.expiresAt !== undefined) datos.expiresAt = parche.expiresAt;
  const fila = await db.cozyMemory.update({ where: { id }, data: datos });
  return { ok: true, data: aMemoria(fila) };
}

export async function borrarMemoria(
  customerId: string,
  id: string,
  db: CozyDb = prismaDb(),
): Promise<CozyResult<{ id: string }>> {
  const actual = await db.cozyMemory.findFirst!({
    where: { id, customerId },
  });
  if (!actual) return noExiste("memoria");
  await db.cozyMemory.delete!({ where: { id } });
  return { ok: true, data: { id } };
}

/**
 * Memorias inyectables al prompt: solo con consentimiento vigente, activas,
 * no vencidas, acotadas. Se llama solo cuando el flag de memoria está
 * encendido (el handler lo decide).
 */
export async function memoriasParaPrompt(
  customerId: string,
  now: Date = new Date(),
  db: CozyDb = prismaDb(),
): Promise<string[]> {
  if (!(await consentimientoVigente(customerId, now, db))) return [];
  const memorias = await listarMemorias(customerId, now, db);
  return memorias.slice(0, MEMORIAS_PROMPT_MAX).map((m) => m.content);
}

/* ------------------------------------- RAG ----------------------------------- */

/**
 * Búsqueda en conocimiento: stub preparado (PR D no recupera nada).
 * Se activa cuando pgvector esté verificado en Supabase (columna
 * `Unsupported("vector(N)")` + índice) y `FEATURE_DK_COZY_RAG` encendido.
 * Mientras tanto devuelve []: el prompt nunca inventa fuentes.
 */
export async function buscarEnConocimiento(
  _consulta: string,
  _db: CozyDb = prismaDb(),
): Promise<Array<{ title: string; text: string }>> {
  return [];
}

/* ----------------------------------- envío ----------------------------------- */

export interface ResultadoEnvio {
  userMessage: MensajeDto;
  assistantMessage: MensajeDto;
  /** `true` = aviso honesto de degradación (sin proveedor disponible). */
  degradado: boolean;
  provider: string;
  model: string;
  /** PR 7A · `true` = señal de crisis: respuesta plantilla, sin proveedor. */
  crisis: boolean;
  /** PR 7A · por qué Cozy respondió así (transparencia). */
  razones: CozyReason[];
}

/* ------------------------------- preferencias ------------------------------ */

/** Preferencia de personalidad (sin fila = valores por defecto, igual que antes). */
export async function obtenerPreferencia(
  customerId: string,
  db: CozyDb = prismaDb(),
): Promise<CozyPreferenceNormalized> {
  if (!db.cozyPreference) return { ...COZY_PREFERENCE_DEFAULT };
  const fila = await db.cozyPreference.findUnique({ where: { customerId } });
  return preferenceFromRow(fila);
}

/** Guarda solo los campos enviados; los valores inválidos caen al default. */
export async function guardarPreferencia(
  customerId: string,
  entrada: CozyPreferenceInput,
  db: CozyDb = prismaDb(),
): Promise<CozyPreferenceNormalized> {
  if (!db.cozyPreference?.upsert) throw new Error("cozyPreference no disponible");
  const previa = await obtenerPreferencia(customerId, db);
  const nueva = preferenceFromInput(entrada, previa);
  await db.cozyPreference.upsert({
    where: { customerId },
    create: { customerId, ...nueva },
    update: { ...nueva },
  });
  return nueva;
}

export async function enviarMensaje(
  entrada: {
    customerId: string;
    conversationId: string;
    content: string;
    provider: AIProvider | null;
    /** Memorias ya filtradas por consentimiento (vacío = sin memoria). */
    memorias: readonly string[];
    ragEnabled?: boolean;
    consultaRag?: string;
    /** Contexto de la red presencial REAL (PR 3); vacío = no se inyecta nada. */
    contextoRed?: string;
    /** PR 7A · personalidad; ausente = prompt histórico sin cambios. */
    preferencia?: CozyPreferenceNormalized | null;
    /** PR 7A · ¿se usó memoria consentida en este turno? (solo transparencia). */
    memoriaUsada?: boolean;
    /** PR 7A · ciudad del perfil holístico propio (solo transparencia). */
    ciudad?: string;
  },
  now: Date = new Date(),
  db: CozyDb = prismaDb(),
): Promise<CozyResult<ResultadoEnvio>> {
  const conversacion = await conversacionPropia(db, entrada.customerId, entrada.conversationId);
  if (!conversacion) return noExiste();

  const contenido = entrada.content.trim().slice(0, MENSAJE_MAX);
  if (!contenido) {
    return { ok: false, status: 400, error: "Escribe tu mensaje.", code: "INVALID_INPUT" };
  }

  const mensajeUsuario = await db.cozyMessage.create({
    data: {
      conversationId: conversacion.id,
      role: "user",
      content: contenido,
      provider: "",
    },
  });

  // Título automático en el primer mensaje de la conversación.
  if (!conversacion.title) {
    await db.cozyConversation.update({
      where: { id: conversacion.id },
      data: { title: tituloDesdeMensaje(contenido) },
    });
  } else if (conversacion.status === "ARCHIVED") {
    await db.cozyConversation.update({
      where: { id: conversacion.id },
      data: { status: "ACTIVE" },
    });
  }

  const historial = await db.cozyMessage.findMany({
    where: { conversationId: conversacion.id },
    orderBy: { createdAt: "asc" },
    take: 200,
  });

  /* PR 7A · filtro previo de crisis: la plantilla fija sustituye al modelo. */
  if (detectarCrisis(contenido)) {
    const assistantRow = await db.cozyMessage.create({
      data: {
        conversationId: conversacion.id,
        role: "assistant",
        content: RESPUESTA_CRISIS,
        provider: "crisis-template",
      },
    });
    return {
      ok: true,
      data: {
        userMessage: aMensaje(mensajeUsuario),
        assistantMessage: aMensaje(assistantRow),
        degradado: false,
        provider: "crisis-template",
        model: "",
        crisis: true,
        razones: razonesDeTema("crisis"),
      },
    };
  }

  const mensajesPrompt: MensajeChat[] = [
    {
      role: "system",
      content:
        systemPromptCozy(entrada.preferencia) +
        bloqueMemoria(entrada.memorias) +
        (entrada.contextoRed ? `\n${entrada.contextoRed}` : ""),
    },
  ];

  if (entrada.ragEnabled) {
    const fragmentos = await buscarEnConocimiento(entrada.consultaRag ?? contenido, db);
    if (fragmentos.length > 0) {
      const bloque = fragmentos.map((f) => `- ${f.title}: ${f.text}`).join("\n");
      mensajesPrompt[0] = {
        role: "system",
        content: `${mensajesPrompt[0].content}\n\n## Fuentes del espacio\n${bloque}`,
      };
    }
  }

  for (const m of historial.slice(-HISTORIAL_VENTANA)) {
    mensajesPrompt.push({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    });
  }

  let assistantRow: CozyMessageRow;
  let degradado = false;
  let providerNombre = "local-fallback";
  let modelo = "";
  try {
    if (!entrada.provider) throw new ErrorProveedor("no_configurado", "Sin proveedor configurado.");
    const respuesta = await entrada.provider.chat(mensajesPrompt);
    providerNombre = respuesta.provider;
    modelo = respuesta.model;
    assistantRow = await db.cozyMessage.create({
      data: {
        conversationId: conversacion.id,
        role: "assistant",
        content: respuesta.content,
        provider: respuesta.provider,
      },
    });
  } catch (error) {
    if (!(error instanceof ErrorProveedor)) throw error;
    degradado = true;
    assistantRow = await db.cozyMessage.create({
      data: {
        conversationId: conversacion.id,
        role: "assistant",
        content: AVISO_DEGRADADO,
        provider: "local-fallback",
      },
    });
  }

  return {
    ok: true,
    data: {
      userMessage: aMensaje(mensajeUsuario),
      assistantMessage: aMensaje(assistantRow),
      degradado,
      provider: providerNombre,
      model: modelo,
      crisis: false,
      razones: razonesDeTema("recomendacion", {
        memoriaUsada: entrada.memoriaUsada ?? entrada.memorias.length > 0,
        ciudad: entrada.ciudad,
        fuentes: entrada.contextoRed ? ["Red Dharma Kadabra (datos reales)"] : [],
      }),
    },
  };
}

export const AVISO_DEGRADADO_EXPORT = AVISO_DEGRADADO;
