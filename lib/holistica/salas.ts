/**
 * Salas de comunidad · núcleo puro PR 6 (comprobable sin Postgres).
 *
 * Salas de chat por ciudad, casa, círculo o tema dentro de la comunidad
 * privada. Reglas duras:
 * - Solo entran clientas con acceso a la comunidad (la puerta HTTP exige
 *   `COMMUNITY_ACCESS`; con `FEATURE_DK_OPEN_BETA` cualquier `Customer` con
 *   sesión lo tiene, sin membresía de pago).
 * - Sala `ARCHIVED` o privada sin pertenencia ⇒ invisible (404/403 según el
 *   caso, nunca filtrada en listados).
 * - Envío con el **mismo** filtro previo y ritmo que `MatchMessage`
 *   (`reviewContent` + 8/min y 40/hora): PII o amenaza ⇒ `HIDDEN`, sin
 *   notificar a nadie; señal blanda ⇒ `PENDING` (solo su autora la ve);
 *   limpio ⇒ `PUBLISHED`.
 * - Los DTO nunca exponen correo, teléfono ni `customerId` ajeno: solo el
 *   nombre público de la autora y la hora local de la sala.
 * - Enviar a una sala **no** crea notificaciones (ni siquiera de acierto):
 *   «HIDDEN sin notificar» se cumple por construcción.
 */
import { normalizar } from "../../components/red-holistica/landing-data";
import { reviewContent, verdictStatus } from "../community/moderation-policy";

/**
 * Mismos topes que `MatchMessage` (`lib/holistica/mensajeria.ts`): se declaran
 * aquí —en vez de importarlos— para que la isla cliente del chat pueda leer
 * el máximo sin arrastrar la cadena de servidor de la mensajería. La prueba
 * PR 6 exige que ambos pares de constantes coincidan.
 */
export const LIMITE_MENSAJES_POR_MINUTO = 8;
export const LIMITE_MENSAJES_POR_HORA = 40;
export const MENSAJE_MAX_CARACTERES = 800;
export const PAGINA_MENSAJES_SALA = 30;

export type SalaKind = "CIUDAD" | "CASA" | "CIRCULO" | "TEMA";
export type SalaStatus = "ACTIVE" | "ARCHIVED";
export type EstadoMensajeSala = "PUBLISHED" | "PENDING" | "HIDDEN";

export const SALA_KIND_LABEL: Record<SalaKind, string> = {
  CIUDAD: "Sala de ciudad",
  CASA: "Sala de casa",
  CIRCULO: "Sala de círculo",
  TEMA: "Sala por tema",
};

export interface FilaSala {
  id: string;
  slug: string;
  name: string;
  kind: string;
  cityHubId?: string | null;
  houseId?: string | null;
  circleId?: string | null;
  isPrivate?: boolean | null;
  status?: string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  cityHub?: { city?: string | null; timezone?: string | null } | null;
  house?: { name?: string | null; timezone?: string | null; city?: string | null } | null;
  circle?: { name?: string | null; theme?: string | null; timezone?: string | null; city?: string | null } | null;
}

export interface FilaMensajeSala {
  id: string;
  roomId: string;
  senderCustomerId: string;
  body: string;
  status: string;
  moderationReason?: string | null;
  moderationSignals?: string[] | null;
  createdAt: Date | string;
}

export interface FilaAutorSala {
  id?: string;
  customerId: string;
  name?: string | null;
  displayName?: string | null;
}

/** Delegados mínimos: encajan `PrismaClient` y los dobles de pruebas. */
export interface SalasDb {
  communityRoom?: {
    findMany(args?: Record<string, unknown>): Promise<FilaSala[]>;
    findUnique(args: Record<string, unknown>): Promise<FilaSala | null>;
  };
  roomMessage?: {
    create(args: Record<string, unknown>): Promise<FilaMensajeSala>;
    findMany(args?: Record<string, unknown>): Promise<FilaMensajeSala[]>;
    count?(args?: Record<string, unknown>): Promise<number>;
  };
  customer?: {
    findMany(args?: Record<string, unknown>): Promise<FilaAutorSala[]>;
  };
  memberProfile?: {
    findMany(args?: Record<string, unknown>): Promise<FilaAutorSala[]>;
  };
}

/** Contexto de visibilidad de una clienta (se resuelve en el servidor). */
export interface ContextoSala {
  customerId: string;
  /** Ciudad del perfil holístico (para salas privadas de ciudad). */
  ciudad?: string;
  /** Círculos en los que participa (para salas privadas de círculo). */
  circuloIds?: readonly string[];
}

export type ErrorSala = {
  ok: false;
  code: "NO_ENCONTRADA" | "SIN_ACCESO" | "ARCHIVADA" | "LIMITE" | "VALIDACION" | "ERROR_BD";
  error: string;
};
export type ExitoSala<T> = { ok: true } & T;

export interface SalaVista {
  id: string;
  slug: string;
  name: string;
  kind: SalaKind;
  kindLabel: string;
  isPrivate: boolean;
  ciudad: string;
  zona: string;
  casaNombre: string;
  circuloNombre: string;
  /** Último mensaje publicado (ISO) o `null` si la sala está vacía. */
  ultimoMensajeAt: string | null;
}

export interface MensajeSalaVista {
  id: string;
  body: string;
  status: EstadoMensajeSala;
  /** Solo visible para su autora cuando el mensaje quedó retenido. */
  moderationReason: string | null;
  autorDisplayName: string;
  senderIsMe: boolean;
  createdAt: string;
}

const iso = (valor: Date | string | null | undefined): string | null =>
  valor ? (valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString()) : null;

const texto = (valor: unknown): string =>
  typeof valor === "string" ? valor : valor == null ? "" : String(valor);

/** Ciudad legible de la sala según su clase (hub, casa o círculo). */
export function ciudadDeSala(sala: FilaSala): string {
  return texto(sala.cityHub?.city) || texto(sala.house?.city) || texto(sala.circle?.city);
}

/** Zona IANA de la sala; «» = por confirmar (la UI usa la del navegador). */
export function zonaDeSala(sala: FilaSala): string {
  return texto(sala.cityHub?.timezone) || texto(sala.house?.timezone) || texto(sala.circle?.timezone);
}

/**
 * ¿Puede esta clienta ver la sala?
 * - `ARCHIVED` ⇒ nadie.
 * - Pública ⇒ cualquier clienta con acceso a la comunidad.
 * - Privada de círculo ⇒ solo participantes del círculo.
 * - Privada de ciudad ⇒ solo si la ciudad de su perfil holístico coincide
 *   (sin acentos) con la ciudad de la sala.
 * - Privada de casa/tema ⇒ sin membresía de sala en el modelo, queda fuera
 *   del listado común (se abrirá cuando exista `RoomMember`); honesto antes
 *   que permeable.
 */
export function puedeVerSala(sala: FilaSala, ctx: ContextoSala): boolean {
  if ((sala.status ?? "ACTIVE") !== "ACTIVE") return false;
  if (!sala.isPrivate) return true;
  const kind = (sala.kind ?? "TEMA") as SalaKind;
  if (kind === "CIRCULO") {
    return Boolean(sala.circleId && ctx.circuloIds?.includes(sala.circleId));
  }
  if (kind === "CIUDAD") {
    const ciudadSala = normalizar(ciudadDeSala(sala));
    const ciudadCtx = normalizar(ctx.ciudad ?? "");
    return Boolean(ciudadSala && ciudadCtx && ciudadSala === ciudadCtx);
  }
  return false;
}

function aSalaVista(sala: FilaSala, ultimoMensajeAt: string | null): SalaVista {
  const kind = ((sala.kind ?? "TEMA") as SalaKind) in SALA_KIND_LABEL ? (sala.kind as SalaKind) : "TEMA";
  return {
    id: sala.id,
    slug: sala.slug,
    name: sala.name,
    kind,
    kindLabel: SALA_KIND_LABEL[kind],
    isPrivate: Boolean(sala.isPrivate),
    ciudad: ciudadDeSala(sala),
    zona: zonaDeSala(sala),
    casaNombre: texto(sala.house?.name),
    circuloNombre: texto(sala.circle?.name) || texto(sala.circle?.theme),
    ultimoMensajeAt,
  };
}

/** Agrupa las salas visibles por clase para la página de comunidad. */
export function agruparSalasPorKind(salas: readonly SalaVista[]): Record<SalaKind, SalaVista[]> {
  const salida: Record<SalaKind, SalaVista[]> = { CIUDAD: [], CASA: [], CIRCULO: [], TEMA: [] };
  for (const sala of salas) salida[sala.kind]?.push(sala);
  return salida;
}

async function leerUltimosPorSala(db: SalasDb, roomIds: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (!db.roomMessage?.findMany || roomIds.length === 0) return mapa;
  try {
    const filas = await db.roomMessage.findMany({
      where: { roomId: { in: roomIds }, status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    for (const fila of filas) {
      if (!mapa.has(fila.roomId)) {
        const cuando = iso(fila.createdAt);
        if (cuando) mapa.set(fila.roomId, cuando);
      }
    }
  } catch {
    /* Sin lectura de mensajes la sala se muestra sin fecha, nunca inventada. */
  }
  return mapa;
}

/** Salas visibles para la clienta, agrupables por clase en la UI. */
export async function listarSalasVisibles(
  db: SalasDb | null,
  ctx: ContextoSala,
): Promise<SalaVista[]> {
  if (!db?.communityRoom?.findMany || !ctx.customerId) return [];
  let filas: FilaSala[] = [];
  try {
    filas = await db.communityRoom.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      take: 200,
      include: {
        cityHub: { select: { city: true, timezone: true } },
        house: { select: { name: true, timezone: true, city: true } },
        circle: { select: { name: true, theme: true, timezone: true, city: true } },
      },
    });
  } catch (error) {
    console.warn("[holistica/salas] Sin lectura de salas:", error);
    return [];
  }
  const visibles = filas.filter((sala) => puedeVerSala(sala, ctx));
  const ultimos = await leerUltimosPorSala(db, visibles.map((s) => s.id));
  return visibles.map((sala) => aSalaVista(sala, ultimos.get(sala.id) ?? null));
}

async function resolverSala(
  db: SalasDb,
  slugOId: string,
): Promise<FilaSala | null> {
  if (!db.communityRoom?.findUnique || !slugOId) return null;
  const porSlug = await db.communityRoom.findUnique({
    where: { slug: slugOId },
    include: {
      cityHub: { select: { city: true, timezone: true } },
      house: { select: { name: true, timezone: true, city: true } },
      circle: { select: { name: true, theme: true, timezone: true, city: true } },
    },
  }).catch(() => null);
  if (porSlug) return porSlug;
  return db.communityRoom
    .findUnique({ where: { id: slugOId } })
    .catch(() => null);
}

async function autorizarSala(
  db: SalasDb,
  ctx: ContextoSala,
  slugOId: string,
): Promise<ExitoSala<{ sala: FilaSala }> | ErrorSala> {
  const sala = await resolverSala(db, slugOId);
  if (!sala) return { ok: false, code: "NO_ENCONTRADA", error: "No encontramos esa sala." };
  if ((sala.status ?? "ACTIVE") === "ARCHIVED") {
    return { ok: false, code: "ARCHIVADA", error: "Esta sala está archivada." };
  }
  if (!puedeVerSala(sala, ctx)) {
    return { ok: false, code: "SIN_ACCESO", error: "Esta sala es privada. Solo entra quien pertenece a ella." };
  }
  return { ok: true, sala };
}

/** «Entrar» a la sala: valida visibilidad y devuelve su vista pública. */
export async function entrarASala(
  db: SalasDb | null,
  ctx: ContextoSala,
  slugOId: string,
): Promise<ExitoSala<{ sala: SalaVista }> | ErrorSala> {
  if (!db?.communityRoom) return { ok: false, code: "ERROR_BD", error: "Las salas aún no están disponibles." };
  const autorizacion = await autorizarSala(db, ctx, slugOId);
  if (!autorizacion.ok) return autorizacion;
  const ultimos = await leerUltimosPorSala(db, [autorizacion.sala.id]);
  return { ok: true, sala: aSalaVista(autorizacion.sala, ultimos.get(autorizacion.sala.id) ?? null) };
}

async function nombresDeAutores(
  db: SalasDb,
  customerIds: string[],
): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const ids = [...new Set(customerIds)].filter(Boolean);
  if (ids.length === 0) return mapa;
  let perfiles: FilaAutorSala[] = [];
  if (db.memberProfile?.findMany) {
    perfiles = await db.memberProfile
      .findMany({ where: { customerId: { in: ids } }, take: 200 })
      .catch(() => []);
  }
  for (const p of perfiles) {
    if (p.displayName?.trim()) mapa.set(p.customerId, p.displayName.trim());
  }
  const faltan = ids.filter((id) => !mapa.has(id));
  if (faltan.length > 0 && db.customer?.findMany) {
    const clientes = await db.customer
      .findMany({ where: { id: { in: faltan } }, take: 200 })
      .catch(() => []);
    for (const c of clientes) {
      const nombre = (c.name ?? "").trim().split(/\s+/)[0];
      if (c.id && nombre) mapa.set(c.id, nombre);
    }
  }
  return mapa;
}

function aMensajeVista(
  fila: FilaMensajeSala,
  customerId: string,
  nombres: ReadonlyMap<string, string>,
): MensajeSalaVista {
  const esMio = fila.senderCustomerId === customerId;
  return {
    id: fila.id,
    body: fila.body,
    status: (fila.status as EstadoMensajeSala) ?? "PUBLISHED",
    moderationReason: esMio ? fila.moderationReason ?? null : null,
    autorDisplayName: nombres.get(fila.senderCustomerId) ?? (esMio ? "Tú" : "Compañera de la sala"),
    senderIsMe: esMio,
    createdAt: iso(fila.createdAt) ?? "",
  };
}

/**
 * Mensajes paginados de la sala (orden cronológico en la página). Visibles:
 * los `PUBLISHED` de todas y los `PENDING` propios. Un `HIDDEN` jamás sale
 * en un listado, ni siquiera para su autora.
 */
export async function listarMensajesSala(
  db: SalasDb | null,
  ctx: ContextoSala,
  slugOId: string,
  opciones: { cursor?: string | null; take?: number } = {},
): Promise<ExitoSala<{ sala: SalaVista; mensajes: MensajeSalaVista[]; nextCursor: string | null }> | ErrorSala> {
  if (!db?.communityRoom || !db.roomMessage?.findMany) {
    return { ok: false, code: "ERROR_BD", error: "Las salas aún no están disponibles." };
  }
  const autorizacion = await autorizarSala(db, ctx, slugOId);
  if (!autorizacion.ok) return autorizacion;
  const sala = autorizacion.sala;
  const take = Math.min(Math.max(opciones.take ?? PAGINA_MENSAJES_SALA, 1), 100);

  let filas: FilaMensajeSala[] = [];
  try {
    filas = await db.roomMessage.findMany({
      where: { roomId: sala.id },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
  } catch (error) {
    console.warn("[holistica/salas] Sin lectura de mensajes:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos leer los mensajes de la sala." };
  }
  const visibles = filas.filter(
    (m) => m.status === "PUBLISHED" || (m.status === "PENDING" && m.senderCustomerId === ctx.customerId),
  );
  const indice = opciones.cursor ? visibles.findIndex((m) => m.id === opciones.cursor) : -1;
  const desde = indice >= 0 ? indice + 1 : 0;
  const pagina = visibles.slice(desde, desde + take);
  const nextCursor = desde + take < visibles.length ? pagina[pagina.length - 1]?.id ?? null : null;
  const nombres = await nombresDeAutores(db, pagina.map((m) => m.senderCustomerId));

  return {
    ok: true,
    sala: aSalaVista(sala, iso(visibles[0]?.createdAt)),
    mensajes: [...pagina].reverse().map((m) => aMensajeVista(m, ctx.customerId, nombres)),
    nextCursor,
  };
}

async function contarRecientes(db: SalasDb, senderCustomerId: string, desde: Date): Promise<number> {
  if (db.roomMessage?.count) {
    try {
      return await db.roomMessage.count({ where: { senderCustomerId, createdAt: { gte: desde } } });
    } catch {
      /* cae al conteo en memoria */
    }
  }
  const filas = await db.roomMessage!.findMany({
    where: { senderCustomerId, createdAt: { gte: desde } },
    select: { createdAt: true },
    take: 200,
  }).catch(() => [] as FilaMensajeSala[]);
  return filas.filter((f) => new Date(f.createdAt) >= desde).length;
}

/**
 * Envía un mensaje a la sala tras validar visibilidad, ritmo y filtro previo.
 * PII/amenaza ⇒ `HIDDEN` y **sin notificar a nadie** (las salas no emiten
 * avisos por mensaje). Devuelve la vista propia para que la autora sepa si
 * su mensaje quedó en revisión u oculto.
 */
export async function enviarMensajeSala(
  db: SalasDb | null,
  ctx: ContextoSala,
  slugOId: string,
  textoEntrada: string,
  opciones: { ahora?: Date } = {},
): Promise<ExitoSala<{ mensaje: MensajeSalaVista }> | ErrorSala> {
  const body = (textoEntrada ?? "").trim();
  if (!body || body.length > MENSAJE_MAX_CARACTERES) {
    return { ok: false, code: "VALIDACION", error: `Escribe entre 1 y ${MENSAJE_MAX_CARACTERES} caracteres.` };
  }
  if (!db?.communityRoom || !db.roomMessage?.create) {
    return { ok: false, code: "ERROR_BD", error: "Las salas aún no están disponibles." };
  }
  const autorizacion = await autorizarSala(db, ctx, slugOId);
  if (!autorizacion.ok) return autorizacion;
  const sala = autorizacion.sala;

  const ahora = opciones.ahora ?? new Date();
  const [ultimoMinuto, ultimaHora] = await Promise.all([
    contarRecientes(db, ctx.customerId, new Date(ahora.getTime() - 60_000)),
    contarRecientes(db, ctx.customerId, new Date(ahora.getTime() - 3_600_000)),
  ]);
  if (ultimoMinuto >= LIMITE_MENSAJES_POR_MINUTO || ultimaHora >= LIMITE_MENSAJES_POR_HORA) {
    return { ok: false, code: "LIMITE", error: "Vas muy rápido. Espera unos minutos antes de enviar otro mensaje." };
  }

  const recientes = await db.roomMessage.findMany({
    where: { senderCustomerId: ctx.customerId },
    orderBy: { createdAt: "desc" },
    take: 5,
  }).catch(() => [] as FilaMensajeSala[]);
  const duplicado = recientes.some(
    (m) => m.body.trim() === body && ahora.getTime() - new Date(m.createdAt).getTime() < 60_000,
  );
  const veredicto = reviewContent({
    body,
    recentCount: ultimaHora,
    frequencyLimit: LIMITE_MENSAJES_POR_HORA,
    duplicate: duplicado,
  });
  const status = verdictStatus(veredicto);

  try {
    const fila = await db.roomMessage.create({
      data: {
        roomId: sala.id,
        senderCustomerId: ctx.customerId,
        body,
        status,
        moderationReason: veredicto.reason,
        moderationSignals: veredicto.signals,
      },
    });
    const nombres = await nombresDeAutores(db, [ctx.customerId]);
    return { ok: true, mensaje: aMensajeVista(fila, ctx.customerId, nombres) };
  } catch (error) {
    console.error("[holistica/salas] No se pudo enviar el mensaje de sala:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos enviar tu mensaje. Inténtalo de nuevo." };
  }
}
