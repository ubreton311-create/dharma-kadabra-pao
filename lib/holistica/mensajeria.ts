/**
 * Mensajería consciente · núcleo puro PR 4 (comprobable sin Postgres).
 *
 * Regla de oro: **solo existe conversación si ambas clientas declararon el
 * mismo interés y ambas filas `MatchInterest` están en `MUTUAL`**. El guard se
 * comprueba en cada operación (crear, leer, escribir, marcar leído, archivar,
 * bloquear y reportar). Ningún DTO expone correo, teléfono ni `customerId`
 * ajeno: solo el nombre público y la ciudad visible del perfil holístico.
 *
 * El filtro previo reutiliza `reviewContent` de la política de moderación de la
 * comunidad: PII o amenazas → `HIDDEN` (nunca se muestra a la otra persona);
 * señales blandas → `PENDING`; texto limpio → `PUBLISHED`.
 */
import { COMMENT_FREQUENCY_LIMIT, reviewContent, verdictStatus } from "../community/moderation-policy";
import { crearNotificacionHolistica, type NotificacionDb } from "./notifications";

export const MOTIVOS_REPORTE = [
  "ACOSO",
  "AMENAZAS",
  "DATOS_PERSONALES",
  "SPAM",
  "CONTENIDO_INAPROPIADO",
  "OTRO",
] as const;
export type MotivoReporte = (typeof MOTIVOS_REPORTE)[number];

export const LIMITE_MENSAJES_POR_MINUTO = 8;
export const LIMITE_MENSAJES_POR_HORA = 40;
export const MENSAJE_MAX_CARACTERES = 800;
export const PAGINA_MENSAJES = 30;

export type EstadoConversacion = "ACTIVE" | "ARCHIVED" | "BLOCKED";
export type EstadoMensaje = "PUBLISHED" | "PENDING" | "HIDDEN";

export interface FilaInteresMutuo {
  fromCustomerId: string;
  toCustomerId: string;
  intention: string;
  status: string;
}

export interface FilaPerfilPublico {
  id: string;
  customerId: string;
  displayName: string;
  city?: string | null;
  showCity?: boolean;
  isDemo?: boolean;
}

export interface FilaConversacion {
  id: string;
  matchKey: string;
  participantAId: string;
  participantBId: string;
  intention: string;
  status: string;
  lastMessageAt?: Date | string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface FilaMensaje {
  id: string;
  conversationId: string;
  senderCustomerId: string;
  body: string;
  status: string;
  moderationSignals?: string[] | null;
  readAt?: Date | string | null;
  createdAt: Date | string;
}

export interface FilaReporteMatch {
  id: string;
  reporterId: string;
  reportedCustomerId: string;
  conversationId: string | null;
  messageId: string | null;
  reason: string;
  details: string;
  status: string;
  createdAt: Date | string;
}

/** Interfaz estructural: la satisface `PrismaClient` y los dobles de pruebas. */
export interface MensajeriaDb extends NotificacionDb {
  matchInterest: {
    findMany(args?: Record<string, unknown>): Promise<FilaInteresMutuo[]>;
    updateMany?(args: Record<string, unknown>): Promise<{ count: number }>;
  };
  holisticMatchProfile?: {
    findMany(args?: Record<string, unknown>): Promise<FilaPerfilPublico[]>;
  };
  matchConversation: {
    findUnique(args: Record<string, unknown>): Promise<FilaConversacion | null>;
    findFirst?(args: Record<string, unknown>): Promise<FilaConversacion | null>;
    create(args: Record<string, unknown>): Promise<FilaConversacion>;
    update(args: Record<string, unknown>): Promise<FilaConversacion>;
    findMany?(args?: Record<string, unknown>): Promise<FilaConversacion[]>;
  };
  matchMessage: {
    create(args: Record<string, unknown>): Promise<FilaMensaje>;
    findMany(args?: Record<string, unknown>): Promise<FilaMensaje[]>;
    findUnique?(args: Record<string, unknown>): Promise<FilaMensaje | null>;
    update?(args: Record<string, unknown>): Promise<FilaMensaje>;
    updateMany?(args: Record<string, unknown>): Promise<{ count: number }>;
    count?(args?: Record<string, unknown>): Promise<number>;
  };
  matchReport: {
    create(args: Record<string, unknown>): Promise<FilaReporteMatch>;
    findMany?(args?: Record<string, unknown>): Promise<FilaReporteMatch[]>;
    update?(args: Record<string, unknown>): Promise<FilaReporteMatch>;
    count?(args?: Record<string, unknown>): Promise<number>;
  };
}

export type ErrorMensajeria = {
  ok: false;
  code:
    | "SIN_MUTUAL"
    | "NO_PARTICIPANTE"
    | "NO_ENCONTRADA"
    | "BLOQUEADA"
    | "ARCHIVADA"
    | "LIMITE"
    | "VALIDACION"
    | "ERROR_BD";
  error: string;
};

export type Exito<T> = { ok: true } & T;

export interface ConversacionVista {
  id: string;
  intention: string;
  status: EstadoConversacion;
  lastMessageAt: string | null;
  createdAt: string;
  /** Solo datos públicos de la otra persona; nunca email/teléfono/customerId. */
  otraPersona: { perfilId: string; displayName: string; city: string } | null;
  ultimoMensaje: { id: string; body: string; senderIsMe: boolean; createdAt: string } | null;
  noLeidos: number;
}

export interface MensajeVista {
  id: string;
  conversationId: string;
  senderIsMe: boolean;
  body: string;
  status: EstadoMensaje;
  moderationSignals: string[];
  readAt: string | null;
  createdAt: string;
}

export interface ReporteSeguridadVista {
  id: string;
  reporterId: string;
  reportedCustomerId: string;
  conversationId: string | null;
  messageId: string | null;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
}

const iso = (valor: Date | string | null | undefined): string | null =>
  valor ? (valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString()) : null;

/** Clave estable e independiente del orden de las participantes. */
export function claveMatch(a: string, b: string, intention: string): string {
  return `${[a, b].sort().join("::")}::${intention}`;
}

/** Prueba estricta de reciprocidad: dos filas MUTUAL en direcciones opuestas. */
export function esMutuo(intereses: readonly FilaInteresMutuo[], a: string, b: string, intention?: string): boolean {
  const mutuos = intereses.filter((f) => f.status === "MUTUAL");
  const hayAB = mutuos.some(
    (f) => f.fromCustomerId === a && f.toCustomerId === b && (!intention || f.intention === intention),
  );
  const hayBA = mutuos.some(
    (f) => f.fromCustomerId === b && f.toCustomerId === a && (!intention || f.intention === intention),
  );
  return hayAB && hayBA;
}

export function intencionesMutuas(intereses: readonly FilaInteresMutuo[], a: string, b: string): string[] {
  const intenciones = new Set<string>();
  for (const f of intereses) {
    if (f.status !== "MUTUAL") continue;
    if (f.fromCustomerId === a && f.toCustomerId === b) intenciones.add(f.intention);
    if (f.fromCustomerId === b && f.toCustomerId === a) intenciones.add(f.intention);
  }
  return [...intenciones].filter((intention) =>
    intereses.some((g) => g.status === "MUTUAL" && g.fromCustomerId === b && g.toCustomerId === a && g.intention === intention) &&
    intereses.some((g) => g.status === "MUTUAL" && g.fromCustomerId === a && g.toCustomerId === b && g.intention === intention),
  );
}

async function leerIntereses(db: MensajeriaDb): Promise<FilaInteresMutuo[]> {
  try {
    return await db.matchInterest.findMany({ where: { status: "MUTUAL" }, take: 2000 });
  } catch {
    return [];
  }
}

export function otraParte(conv: FilaConversacion, customerId: string): string {
  return conv.participantAId === customerId ? conv.participantBId : conv.participantAId;
}

export function esParticipante(conv: FilaConversacion, customerId: string): boolean {
  return conv.participantAId === customerId || conv.participantBId === customerId;
}

/** Abre (o recupera) la conversación **solo** si hay MUTUAL en esa intención. */
export async function abrirConversacion(
  db: MensajeriaDb,
  a: string,
  b: string,
  intention: string,
): Promise<Exito<{ conversacion: FilaConversacion; creada: boolean }> | ErrorMensajeria> {
  if (!a || !b || a === b || !intention) return { ok: false, code: "VALIDACION", error: "Datos de conversación inválidos." };
  const intereses = await leerIntereses(db);
  if (!esMutuo(intereses, a, b, intention)) {
    return { ok: false, code: "SIN_MUTUAL", error: "El mensaje solo está disponible cuando ambas personas declaran la misma intención (Match consciente)." };
  }
  const matchKey = claveMatch(a, b, intention);
  const [participantAId, participantBId] = [a, b].sort();
  try {
    const previa = await db.matchConversation.findUnique({ where: { matchKey } });
    if (previa) {
      if (previa.status === "BLOCKED") return { ok: false, code: "BLOQUEADA", error: "Esta conversación está bloqueada." };
      return { ok: true, conversacion: previa, creada: false };
    }
    const conversacion = await db.matchConversation.create({
      data: { matchKey, participantAId, participantBId, intention, status: "ACTIVE" },
    });
    return { ok: true, conversacion, creada: true };
  } catch (error) {
    const previa = await db.matchConversation.findUnique({ where: { matchKey } }).catch(() => null);
    if (previa) return { ok: true, conversacion: previa, creada: false };
    console.error("[holistica/mensajeria] No se pudo abrir la conversación:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos abrir la conversación." };
  }
}

function aMensajeVista(fila: FilaMensaje, customerId: string): MensajeVista {
  return {
    id: fila.id,
    conversationId: fila.conversationId,
    senderIsMe: fila.senderCustomerId === customerId,
    body: fila.body,
    status: (fila.status as EstadoMensaje) ?? "PUBLISHED",
    moderationSignals: Array.isArray(fila.moderationSignals) ? fila.moderationSignals : [],
    readAt: iso(fila.readAt),
    createdAt: iso(fila.createdAt) ?? "",
  };
}

/** Verifica participación + MUTUAL vigente + estado de la conversación. */
async function autorizarConversacion(
  db: MensajeriaDb,
  customerId: string,
  conversationId: string,
): Promise<Exito<{ conversacion: FilaConversacion; intereses: FilaInteresMutuo[] }> | ErrorMensajeria> {
  const conversacion = await db.matchConversation.findUnique({ where: { id: conversationId } });
  if (!conversacion) return { ok: false, code: "NO_ENCONTRADA", error: "No encontramos esa conversación." };
  if (!esParticipante(conversacion, customerId)) {
    return { ok: false, code: "NO_PARTICIPANTE", error: "No tienes acceso a esta conversación." };
  }
  const intereses = await leerIntereses(db);
  if (!esMutuo(intereses, conversacion.participantAId, conversacion.participantBId, conversacion.intention)) {
    return { ok: false, code: "SIN_MUTUAL", error: "La conversación requiere un Match consciente vigente." };
  }
  if (conversacion.status === "BLOCKED") {
    return { ok: false, code: "BLOQUEADA", error: "Esta conversación está bloqueada." };
  }
  return { ok: true, conversacion, intereses };
}

async function contarMensajesRecientes(db: MensajeriaDb, senderCustomerId: string, desde: Date): Promise<number> {
  if (db.matchMessage.count) {
    try {
      return await db.matchMessage.count({ where: { senderCustomerId, createdAt: { gte: desde } } });
    } catch { /* cae al conteo en memoria */ }
  }
  const filas = await db.matchMessage.findMany({
    where: { senderCustomerId, createdAt: { gte: desde } },
    select: { createdAt: true },
    take: 200,
  }).catch(() => [] as FilaMensaje[]);
  return filas.filter((f) => new Date(f.createdAt) >= desde).length;
}

/**
 * Envía un mensaje tras validar MUTUAL, participación, ritmo y filtro previo.
 * Devuelve el DTO propio (si quedó retenido, solo su autora ve el estado).
 */
export async function enviarMensaje(
  db: MensajeriaDb,
  senderCustomerId: string,
  conversationId: string,
  texto: string,
  opciones: { ahora?: Date } = {},
): Promise<Exito<{ mensaje: MensajeVista }> | ErrorMensajeria> {
  const body = (texto ?? "").trim();
  if (!body || body.length > MENSAJE_MAX_CARACTERES) {
    return { ok: false, code: "VALIDACION", error: `Escribe entre 1 y ${MENSAJE_MAX_CARACTERES} caracteres.` };
  }
  const autorizacion = await autorizarConversacion(db, senderCustomerId, conversationId);
  if (!autorizacion.ok) return autorizacion;
  if (autorizacion.conversacion.status === "ARCHIVED") {
    return { ok: false, code: "ARCHIVADA", error: "La conversación está archivada; restaúrala para escribir." };
  }
  const ahora = opciones.ahora ?? new Date();
  const [ultimoMinuto, ultimaHora] = await Promise.all([
    contarMensajesRecientes(db, senderCustomerId, new Date(ahora.getTime() - 60_000)),
    contarMensajesRecientes(db, senderCustomerId, new Date(ahora.getTime() - 3_600_000)),
  ]);
  if (ultimoMinuto >= LIMITE_MENSAJES_POR_MINUTO || ultimaHora >= LIMITE_MENSAJES_POR_HORA) {
    return { ok: false, code: "LIMITE", error: "Vas muy rápido. Espera unos minutos antes de enviar otro mensaje." };
  }

  const recientes = await db.matchMessage.findMany({
    where: { senderCustomerId },
    orderBy: { createdAt: "desc" },
    take: 5,
  }).catch(() => [] as FilaMensaje[]);
  const duplicado = recientes.some((m) => m.body.trim() === body && ahora.getTime() - new Date(m.createdAt).getTime() < 60_000);
  const veredicto = reviewContent({ body, recentCount: ultimaHora, frequencyLimit: LIMITE_MENSAJES_POR_HORA, duplicate: duplicado });
  const status = verdictStatus(veredicto);

  try {
    const fila = await db.matchMessage.create({
      data: {
        conversationId,
        senderCustomerId,
        body,
        status,
        moderationSignals: veredicto.signals,
      },
    });
    await db.matchConversation.update({ where: { id: conversationId }, data: { lastMessageAt: ahora } });

    // Aviso a la otra persona SOLO si el mensaje fue publicado: nunca se filtra
    // contenido retenido ni se envía el texto del mensaje por correo.
    if (status === "PUBLISHED") {
      const destinatario = otraParte(autorizacion.conversacion, senderCustomerId);
      await crearNotificacionHolistica(db, {
        customerId: destinatario,
        kind: "NEW_MESSAGE",
        title: "Tienes un mensaje nuevo",
        body: "Entró a tu bandeja de la Red Holística. Solo tú y la otra persona pueden verlo.",
        targetUrl: `/mi-cuenta/conversaciones?c=${encodeURIComponent(conversationId)}`,
        actorId: senderCustomerId,
        conversationId,
        idempotencyKey: `holistica:message:${fila.id}`,
      });
    }
    return { ok: true, mensaje: aMensajeVista(fila, senderCustomerId) };
  } catch (error) {
    console.error("[holistica/mensajeria] No se pudo enviar el mensaje:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos enviar tu mensaje. Inténtalo de nuevo." };
  }
}

/** Bandeja: solo conversaciones con MUTUAL vigente y datos públicos ajenos. */
export async function listarConversaciones(db: MensajeriaDb, customerId: string): Promise<ConversacionVista[]> {
  if (!customerId) return [];
  const conversaciones = db.matchConversation.findMany
    ? await db.matchConversation.findMany({ where: { OR: [{ participantAId: customerId }, { participantBId: customerId }] }, take: 200 }).catch(() => [] as FilaConversacion[])
    : [];
  const intereses = await leerIntereses(db);
  const validas = conversaciones.filter((c) => esMutuo(intereses, c.participantAId, c.participantBId, c.intention));
  const otros = [...new Set(validas.map((c) => otraParte(c, customerId)))];
  let perfiles: FilaPerfilPublico[] = [];
  if (db.holisticMatchProfile?.findMany && otros.length > 0) {
    try {
      perfiles = await db.holisticMatchProfile.findMany({ where: { customerId: { in: otros } }, take: 200 });
    } catch { perfiles = []; }
  }
  const perfilDe = new Map(perfiles.map((p) => [p.customerId, p]));
  const mensajes = await db.matchMessage.findMany({
    where: { conversationId: { in: validas.map((c) => c.id) }, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    take: 1000,
  }).catch(() => [] as FilaMensaje[]);

  return validas.map((conv) => {
    const perfil = perfilDe.get(otraParte(conv, customerId));
    const propios = mensajes.filter((m) => m.conversationId === conv.id);
    const ultimo = propios[0] ?? null;
    return {
      id: conv.id,
      intention: conv.intention,
      status: (conv.status as EstadoConversacion) ?? "ACTIVE",
      lastMessageAt: iso(conv.lastMessageAt ?? ultimo?.createdAt),
      createdAt: iso(conv.createdAt) ?? "",
      otraPersona: perfil
        ? {
            perfilId: perfil.id,
            displayName: perfil.displayName,
            city: perfil.showCity === false ? "" : perfil.city ?? "",
          }
        : { perfilId: "", displayName: "Persona de la red", city: "" },
      ultimoMensaje: ultimo
        ? {
            id: ultimo.id,
            body: ultimo.body,
            senderIsMe: ultimo.senderCustomerId === customerId,
            createdAt: iso(ultimo.createdAt) ?? "",
          }
        : null,
      noLeidos: propios.filter((m) => m.senderCustomerId !== customerId && !m.readAt).length,
    };
  }).sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt));
}

/** Historial paginado de una conversación; el cursor es el `id` del último mensaje. */
export async function listarMensajes(
  db: MensajeriaDb,
  customerId: string,
  conversationId: string,
  opciones: { cursor?: string | null; take?: number } = {},
): Promise<Exito<{ mensajes: MensajeVista[]; nextCursor: string | null }> | ErrorMensajeria> {
  const autorizacion = await autorizarConversacion(db, customerId, conversationId);
  if (!autorizacion.ok) return autorizacion;
  const take = Math.min(Math.max(opciones.take ?? PAGINA_MENSAJES, 1), 60);
  const filas = await db.matchMessage.findMany({
    where: { conversationId, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    take: 200,
  }).catch(() => [] as FilaMensaje[]);
  const ordenadas = [...filas].sort((a, b) => iso(b.createdAt)!.localeCompare(iso(a.createdAt)!));
  const indice = opciones.cursor ? ordenadas.findIndex((m) => m.id === opciones.cursor) : -1;
  const desde = indice >= 0 ? indice + 1 : 0;
  const pagina = ordenadas.slice(desde, desde + take);
  const nextCursor = desde + take < ordenadas.length ? pagina[pagina.length - 1]?.id ?? null : null;
  return {
    ok: true,
    mensajes: pagina.reverse().map((m) => aMensajeVista(m, customerId)),
    nextCursor,
  };
}

/** Marca como leídos únicamente los mensajes recibidos en esa conversación. */
export async function marcarLeidos(
  db: MensajeriaDb,
  customerId: string,
  conversationId: string,
): Promise<Exito<{ marcados: number }> | ErrorMensajeria> {
  const autorizacion = await autorizarConversacion(db, customerId, conversationId);
  if (!autorizacion.ok) return autorizacion;
  const ahora = new Date();
  const where = { conversationId, senderCustomerId: { not: customerId }, readAt: null, status: "PUBLISHED" };
  try {
    if (db.matchMessage.updateMany) {
      const res = await db.matchMessage.updateMany({ where, data: { readAt: ahora } });
      return { ok: true, marcados: res.count };
    }
    const pendientes = await db.matchMessage.findMany({ where }).catch(() => [] as FilaMensaje[]);
    for (const m of pendientes) {
      await db.matchMessage.update?.({ where: { id: m.id }, data: { readAt: ahora } });
    }
    return { ok: true, marcados: pendientes.length };
  } catch (error) {
    console.error("[holistica/mensajeria] No se pudo marcar la lectura:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos actualizar la lectura." };
  }
}

/** Archiva o restaura la conversación (no bloquea ni borra mensajes). */
export async function archivarConversacion(
  db: MensajeriaDb,
  customerId: string,
  conversationId: string,
  archivar: boolean,
): Promise<Exito<{ status: EstadoConversacion }> | ErrorMensajeria> {
  const autorizacion = await autorizarConversacion(db, customerId, conversationId);
  if (!autorizacion.ok) return autorizacion;
  const status: EstadoConversacion = archivar ? "ARCHIVED" : "ACTIVE";
  await db.matchConversation.update({ where: { id: conversationId }, data: { status } });
  return { ok: true, status };
}

/** Bloquea la conversación y los intereses MUTUAL en ambas direcciones. */
export async function bloquearConversacion(
  db: MensajeriaDb,
  customerId: string,
  conversationId: string,
): Promise<Exito<{ status: "BLOCKED" }> | ErrorMensajeria> {
  const conversacion = await db.matchConversation.findUnique({ where: { id: conversationId } });
  if (!conversacion) return { ok: false, code: "NO_ENCONTRADA", error: "No encontramos esa conversación." };
  if (!esParticipante(conversacion, customerId)) {
    return { ok: false, code: "NO_PARTICIPANTE", error: "No tienes acceso a esta conversación." };
  }
  const a = conversacion.participantAId;
  const b = conversacion.participantBId;
  const intereses = await leerIntereses(db);
  if (!esMutuo(intereses, a, b, conversacion.intention)) {
    return { ok: false, code: "SIN_MUTUAL", error: "La conversación requiere un Match consciente vigente." };
  }
  await db.matchConversation.update({ where: { id: conversationId }, data: { status: "BLOCKED" } });
  if (db.matchInterest.updateMany) {
    await db.matchInterest.updateMany({
      where: {
        intention: conversacion.intention,
        OR: [
          { fromCustomerId: a, toCustomerId: b },
          { fromCustomerId: b, toCustomerId: a },
        ],
      },
      data: { status: "BLOCKED" },
    });
  }
  return { ok: true, status: "BLOCKED" };
}

/** Reporta una conversación o un mensaje; nunca borra contenido. */
export async function reportarConversacion(
  db: MensajeriaDb,
  reporterId: string,
  entrada: {
    reportedCustomerId: string;
    conversationId?: string | null;
    messageId?: string | null;
    reason: string;
    details?: string;
  },
): Promise<Exito<{ id: string }> | ErrorMensajeria> {
  if (!(MOTIVOS_REPORTE as readonly string[]).includes(entrada.reason)) {
    return { ok: false, code: "VALIDACION", error: "Elige un motivo de reporte válido." };
  }
  const detalles = (entrada.details ?? "").trim().slice(0, 500);
  let reportedCustomerId = entrada.reportedCustomerId;
  if (entrada.conversationId) {
    const autorizacion = await autorizarConversacion(db, reporterId, entrada.conversationId);
    if (!autorizacion.ok) return autorizacion;
    const contraparte = otraParte(autorizacion.conversacion, reporterId);
    if (!reportedCustomerId || reportedCustomerId === "auto") reportedCustomerId = contraparte;
    if (contraparte !== reportedCustomerId) {
      return { ok: false, code: "VALIDACION", error: "La persona reportada no pertenece a esa conversación." };
    }
    if (entrada.messageId) {
      const mensaje = await db.matchMessage.findUnique?.({ where: { id: entrada.messageId } });
      if (!mensaje || mensaje.conversationId !== entrada.conversationId) {
        return { ok: false, code: "NO_ENCONTRADA", error: "El mensaje reportado no existe en esa conversación." };
      }
    }
  } else {
    const intereses = await leerIntereses(db);
    if (!esMutuo(intereses, reporterId, entrada.reportedCustomerId)) {
      return { ok: false, code: "SIN_MUTUAL", error: "Solo puedes reportar a personas con las que tienes un Match consciente." };
    }
  }
  const fila = await db.matchReport.create({
    data: {
      reporterId,
      reportedCustomerId,
      conversationId: entrada.conversationId ?? null,
      messageId: entrada.messageId ?? null,
      reason: entrada.reason,
      details: detalles,
      status: "PENDING",
    },
  });
  return { ok: true, id: fila.id };
}

/** Cola de seguridad del panel (solo metadatos y motivo; sin texto privado). */
export async function listarReportesSeguridad(db: MensajeriaDb): Promise<ReporteSeguridadVista[]> {
  if (!db.matchReport.findMany) return [];
  try {
    const filas = await db.matchReport.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    return filas.map((f) => ({
      id: f.id,
      reporterId: f.reporterId,
      reportedCustomerId: f.reportedCustomerId,
      conversationId: f.conversationId,
      messageId: f.messageId,
      reason: f.reason,
      details: f.details ?? "",
      status: f.status,
      createdAt: iso(f.createdAt) ?? "",
    }));
  } catch {
    return [];
  }
}

/** Resuelve un reporte desde el panel (ADMIN/ENGINEER). */
export async function resolverReporteSeguridad(
  db: MensajeriaDb,
  id: string,
  status: "RESOLVED" | "DISMISSED",
): Promise<boolean> {
  if (!db.matchReport.update) return false;
  try {
    await db.matchReport.update({ where: { id }, data: { status } });
    return true;
  } catch {
    return false;
  }
}
