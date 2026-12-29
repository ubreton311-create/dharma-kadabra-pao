/**
 * Círculos reales · Fase lógica PR B (servicio de datos).
 *
 * Misma forma que `lib/community/groups.ts`: funciones que reciben la base
 * por parámetro (inyectable en pruebas) y devuelven un resultado uniforme
 * `{ ok, data } | { ok: false, status, error, code }` listo para `failure()`.
 *
 * Reglas que viven aquí (y ningún handler repite):
 * - El cupo se cuenta desde la tabla, nunca desde un contador guardado.
 * - Unirse a un círculo privado o inexistente es el mismo 404 (no se filtra
 *   qué existe). Responder una consigna sin participar también es 404.
 * - `meetingUrl` y las respuestas de consignas solo salen hacia adentro
 *   (participantes o staff); el catálogo público no los ve.
 * - Estado efectivo: CERRADO manda; luego COMPLETO por cupo; si no, el
 *   estado guardado (ACTIVO / FORMANDO→«Formando»).
 */
import { prisma } from "../prisma";
import { dateKeyEnZona, zonaUsable } from "./time";

/* ------------------------------ tipos de fila ------------------------------ */

export interface CircleRow {
  id: string;
  slug: string;
  name: string;
  theme: string;
  description: string;
  city: string;
  timezone: string;
  capacity: number;
  facilitatorName: string;
  mode: string;
  durationMinutes: number;
  isPublic: boolean;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CircleParticipantRow {
  id: string;
  circleId: string;
  customerId: string;
  role: string;
  createdAt: Date;
  updatedAt: Date;
  customer?: { name: string } | null;
}

export interface CircleSessionRow {
  id: string;
  circleId: string;
  title: string;
  notes: string;
  startsAt: Date;
  endsAt: Date | null;
  modality: string;
  meetingUrl: string;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CirclePromptRow {
  id: string;
  circleId: string;
  text: string;
  dateKey: string;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CirclePromptResponseRow {
  id: string;
  promptId: string;
  customerId: string;
  text: string;
  createdAt: Date;
  updatedAt: Date;
  customer?: { name: string } | null;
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
  groupBy?(args: any): Promise<Array<{ circleId: string; _count: { _all: number } }>>;
};

export interface CirclesDb {
  circle: Delegate<CircleRow>;
  circleParticipant: Delegate<CircleParticipantRow>;
  circleSession: Delegate<CircleSessionRow>;
  circlePrompt: Delegate<CirclePromptRow>;
  circlePromptResponse: Delegate<CirclePromptResponseRow>;
  $transaction?<T>(fn: (tx: CirclesDb) => Promise<T>): Promise<T>;
}

function prismaDb(): CirclesDb {
  return prisma as unknown as CirclesDb;
}

/** Ejecuta `fn` en transacción si la base la ofrece (Prisma real sí). */
async function enTransaccion<T>(db: CirclesDb, fn: (tx: CirclesDb) => Promise<T>): Promise<T> {
  if (typeof db.$transaction === "function") return db.$transaction(fn);
  return fn(db);
}

function esUnicoDuplicado(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/* -------------------------------- resultado -------------------------------- */

export type CirculoFailure = { ok: false; status: number; error: string; code?: string };
export type CirculoResult<T> = { ok: true; data: T } | CirculoFailure;

const noExiste = (): CirculoFailure => ({
  ok: false,
  status: 404,
  error: "Ese círculo no existe.",
  code: "NOT_FOUND",
});

/* ------------------------------ estado efectivo ----------------------------- */

export type EstadoCirculo = "FORMANDO" | "ACTIVO" | "COMPLETO" | "CERRADO";

/** Estado visible: cerrado manda, luego el cupo real, luego lo guardado. */
export function estadoEfectivo(
  circulo: { status: string; capacity: number },
  ocupantes: number,
): EstadoCirculo {
  if (circulo.status === "CLOSED") return "CERRADO";
  if (ocupantes >= circulo.capacity) return "COMPLETO";
  if (circulo.status === "ACTIVE") return "ACTIVO";
  return "FORMANDO";
}

export const ESTADO_ETIQUETA: Record<EstadoCirculo, string> = {
  FORMANDO: "En formación",
  ACTIVO: "Activo",
  COMPLETO: "Completo",
  CERRADO: "Cerrado",
};

/* ---------------------------------- DTOs ----------------------------------- */

export interface SesionDto {
  id: string;
  title: string;
  notes: string;
  startsAt: Date;
  endsAt: Date | null;
  modality: string;
  /** Solo hacia adentro: `null` para quien no participa. */
  meetingUrl: string | null;
}

export interface CirculoResumen {
  slug: string;
  name: string;
  theme: string;
  description: string;
  city: string;
  timezone: string;
  capacity: number;
  ocupantes: number;
  facilitatorName: string;
  mode: string;
  durationMinutes: number;
  isPublic: boolean;
  estado: EstadoCirculo;
  esMiembro: boolean;
  miRol: string | null;
  proximaSesion: SesionDto | null;
}

export interface PromptDelDiaDto {
  id: string;
  text: string;
  dateKey: string;
  totalRespuestas: number;
  /** Solo para participantes (o staff): las respuestas del círculo. */
  respuestas: Array<{ id: string; nombre: string; text: string; esMia: boolean; updatedAt: Date }> | null;
  miRespuesta: string | null;
}

export interface CirculoDetalle extends CirculoResumen {
  sesiones: SesionDto[];
  /** Solo para participantes (o staff). */
  participantes: Array<{ nombre: string; rol: string }> | null;
  promptDelDia: PromptDelDiaDto | null;
}

function aSesionDto(row: CircleSessionRow, conEnlace: boolean): SesionDto {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    modality: row.modality,
    meetingUrl: conEnlace ? row.meetingUrl || null : null,
  };
}

function aResumen(
  row: CircleRow,
  extra: { ocupantes: number; esMiembro: boolean; miRol: string | null; proximaSesion: SesionDto | null },
): CirculoResumen {
  return {
    slug: row.slug,
    name: row.name,
    theme: row.theme,
    description: row.description,
    city: row.city,
    timezone: zonaUsable(row.timezone),
    capacity: row.capacity,
    ocupantes: extra.ocupantes,
    facilitatorName: row.facilitatorName,
    mode: row.mode,
    durationMinutes: row.durationMinutes,
    isPublic: row.isPublic,
    estado: estadoEfectivo(row, extra.ocupantes),
    esMiembro: extra.esMiembro,
    miRol: extra.miRol,
    proximaSesion: extra.proximaSesion,
  };
}

/* --------------------------------- lecturas -------------------------------- */

async function conteoPorCirculo(db: CirclesDb, circleIds: string[]): Promise<Map<string, number>> {
  const conteo = new Map<string, number>();
  if (circleIds.length === 0) return conteo;
  if (typeof db.circleParticipant.groupBy === "function") {
    const filas = await db.circleParticipant.groupBy({
      by: ["circleId"],
      where: { circleId: { in: circleIds } },
      _count: { _all: true },
    });
    for (const fila of filas) conteo.set(fila.circleId, fila._count._all);
    return conteo;
  }
  const filas = await db.circleParticipant.findMany({
    where: { circleId: { in: circleIds } },
    select: { circleId: true },
  });
  for (const fila of filas) conteo.set(fila.circleId, (conteo.get(fila.circleId) ?? 0) + 1);
  return conteo;
}

async function participacionesDe(db: CirclesDb, customerId: string | null): Promise<Map<string, CircleParticipantRow>> {
  const mapa = new Map<string, CircleParticipantRow>();
  if (!customerId) return mapa;
  const filas = await db.circleParticipant.findMany({
    where: { customerId },
    select: { id: true, circleId: true, customerId: true, role: true, createdAt: true, updatedAt: true },
  });
  for (const fila of filas) mapa.set(fila.circleId, fila);
  return mapa;
}

/**
 * Catálogo visible: círculos públicos + los privados propios. Ordenados por
 * próxima sesión (los sin sesión al final) y luego por nombre.
 */
export async function listarCirculos(
  viewerId: string | null,
  now: Date = new Date(),
  db: CirclesDb = prismaDb(),
): Promise<CirculoResumen[]> {
  const circulos = await db.circle.findMany({
    where: { isPublic: true },
    orderBy: { name: "asc" },
  });
  const mias = await participacionesDe(db, viewerId);

  let privadosPropios: CircleRow[] = [];
  if (viewerId && mias.size > 0) {
    const ids = [...mias.keys()];
    const yaVisibles = new Set(circulos.map((c) => c.id));
    const propios = await db.circle.findMany({
      where: { id: { in: ids }, isPublic: false },
      orderBy: { name: "asc" },
    });
    privadosPropios = propios.filter((c) => !yaVisibles.has(c.id));
  }
  const todos = [...circulos, ...privadosPropios];
  if (todos.length === 0) return [];

  const ids = todos.map((c) => c.id);
  const [conteos, sesiones] = await Promise.all([
    conteoPorCirculo(db, ids),
    db.circleSession.findMany({
      where: { circleId: { in: ids }, startsAt: { gte: now } },
      orderBy: { startsAt: "asc" },
      take: 200,
    }),
  ]);
  const proximaPorCirculo = new Map<string, CircleSessionRow>();
  for (const sesion of sesiones) {
    if (!proximaPorCirculo.has(sesion.circleId)) proximaPorCirculo.set(sesion.circleId, sesion);
  }

  return todos
    .map((circulo) => {
      const participacion = mias.get(circulo.id) ?? null;
      const proxima = proximaPorCirculo.get(circulo.id) ?? null;
      return aResumen(circulo, {
        ocupantes: conteos.get(circulo.id) ?? 0,
        esMiembro: Boolean(participacion),
        miRol: participacion?.role ?? null,
        proximaSesion: proxima ? aSesionDto(proxima, Boolean(participacion)) : null,
      });
    })
    .sort((a, b) => {
      const ta = a.proximaSesion?.startsAt.getTime() ?? Number.POSITIVE_INFINITY;
      const tb = b.proximaSesion?.startsAt.getTime() ?? Number.POSITIVE_INFINITY;
      return ta - tb || a.name.localeCompare(b.name, "es");
    });
}

/** Prompt vigente de un círculo: el de hoy (zona del círculo) o el último. */
function elegirPromptDelDia(prompts: CirclePromptRow[], hoyKey: string): CirclePromptRow | null {
  if (prompts.length === 0) return null;
  const deHoy = prompts.find((p) => p.dateKey === hoyKey);
  if (deHoy) return deHoy;
  const pasados = prompts.filter((p) => p.dateKey && p.dateKey <= hoyKey);
  if (pasados.length > 0) {
    return [...pasados].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
  }
  const sinDia = prompts.filter((p) => !p.dateKey);
  if (sinDia.length > 0) return sinDia[sinDia.length - 1];
  return [...prompts].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
}

export async function obtenerCirculo(
  entrada: { slug: string; viewerId: string | null; esStaff?: boolean },
  now: Date = new Date(),
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<CirculoDetalle>> {
  const circulo = await db.circle.findUnique({ where: { slug: entrada.slug } });
  if (!circulo) return noExiste();

  const participacion = entrada.viewerId
    ? await db.circleParticipant.findFirst!({
        where: { circleId: circulo.id, customerId: entrada.viewerId },
      })
    : null;
  const esMiembro = Boolean(participacion);
  const adentro = esMiembro || Boolean(entrada.esStaff);

  // Privado y ajeno: el mismo 404 que si no existiera.
  if (!circulo.isPublic && !adentro) return noExiste();

  const [conteos, sesionesFuturas, prompts] = await Promise.all([
    conteoPorCirculo(db, [circulo.id]),
    db.circleSession.findMany({
      where: { circleId: circulo.id, startsAt: { gte: now } },
      orderBy: { startsAt: "asc" },
      take: 12,
    }),
    db.circlePrompt.findMany({
      where: { circleId: circulo.id },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const resumen = aResumen(circulo, {
    ocupantes: conteos.get(circulo.id) ?? 0,
    esMiembro,
    miRol: participacion?.role ?? null,
    proximaSesion: sesionesFuturas[0] ? aSesionDto(sesionesFuturas[0], adentro) : null,
  });

  let participantes: CirculoDetalle["participantes"] = null;
  if (adentro) {
    const filas = await db.circleParticipant.findMany({
      where: { circleId: circulo.id },
      orderBy: { createdAt: "asc" },
      select: {
        role: true,
        customer: { select: { name: true } },
        createdAt: true,
        updatedAt: true,
        id: true,
        circleId: true,
        customerId: true,
      },
    });
    participantes = filas.map((fila) => ({
      nombre: fila.customer?.name ?? "Participante",
      rol: fila.role,
    }));
  }

  const promptRow = elegirPromptDelDia(prompts, dateKeyEnZona(now, circulo.timezone));
  let promptDelDia: PromptDelDiaDto | null = null;
  if (promptRow) {
    const respuestas = await db.circlePromptResponse.findMany({
      where: { promptId: promptRow.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        promptId: true,
        customerId: true,
        text: true,
        createdAt: true,
        updatedAt: true,
        customer: { select: { name: true } },
      },
    });
    const mia = entrada.viewerId
      ? respuestas.find((r) => r.customerId === entrada.viewerId) ?? null
      : null;
    promptDelDia = {
      id: promptRow.id,
      text: promptRow.text,
      dateKey: promptRow.dateKey,
      totalRespuestas: respuestas.length,
      respuestas: adentro
        ? respuestas.map((r) => ({
            id: r.id,
            nombre: r.customer?.name ?? "Participante",
            text: r.text,
            esMia: Boolean(entrada.viewerId && r.customerId === entrada.viewerId),
            updatedAt: r.updatedAt,
          }))
        : null,
      miRespuesta: mia ? mia.text : null,
    };
  }

  return {
    ok: true,
    data: {
      ...resumen,
      sesiones: sesionesFuturas.map((s) => aSesionDto(s, adentro)),
      participantes,
      promptDelDia,
    },
  };
}

/** Rol de la persona en el círculo (para la puerta de facilitadora). */
export async function rolEnCirculo(
  db: CirclesDb,
  circleId: string,
  customerId: string,
): Promise<string | null> {
  const fila = await db.circleParticipant.findFirst!({
    where: { circleId, customerId },
    select: { role: true },
  });
  return fila?.role ?? null;
}

/** Círculo por slug con chequeo de visibilidad (para los handlers). */
export async function circuloPorSlug(
  db: CirclesDb,
  slug: string,
  customerId: string | null,
  esStaff = false,
): Promise<CirculoResult<CircleRow & { miRol: string | null }>> {
  const circulo = await db.circle.findUnique({ where: { slug } });
  if (!circulo) return noExiste();
  const miRol = customerId ? await rolEnCirculo(db, circulo.id, customerId) : null;
  if (!circulo.isPublic && !miRol && !esStaff) return noExiste();
  return { ok: true, data: { ...circulo, miRol } };
}

/* -------------------------------- unirse/salir ------------------------------ */

export async function unirse(
  entrada: { slug: string; customerId: string },
  now: Date = new Date(),
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<CirculoResumen>> {
  try {
    return await enTransaccion(db, async (tx) => {
      const circulo = await tx.circle.findUnique({ where: { slug: entrada.slug } });
      if (!circulo) return noExiste();
      if (!circulo.isPublic) return noExiste();

      const ya = await tx.circleParticipant.findFirst!({
        where: { circleId: circulo.id, customerId: entrada.customerId },
      });
      if (ya) {
        return {
          ok: false,
          status: 409,
          error: "Ya participas en este círculo.",
          code: "ALREADY_MEMBER",
        } as CirculoFailure;
      }
      if (circulo.status === "CLOSED") {
        return {
          ok: false,
          status: 409,
          error: "Este círculo está cerrado por ahora.",
          code: "CIRCLE_CLOSED",
        } as CirculoFailure;
      }

      const ocupantes = await tx.circleParticipant.findMany({
        where: { circleId: circulo.id },
        select: { id: true },
      });
      if (ocupantes.length >= circulo.capacity) {
        return {
          ok: false,
          status: 409,
          error: "Este círculo ya se llenó. Puedes guardar tu intención en otro círculo en formación.",
          code: "CIRCLE_FULL",
        } as CirculoFailure;
      }

      await tx.circleParticipant.create({
        data: { circleId: circulo.id, customerId: entrada.customerId, role: "MEMBER" },
      });

      const sesiones = await tx.circleSession.findMany({
        where: { circleId: circulo.id, startsAt: { gte: now } },
        orderBy: { startsAt: "asc" },
        take: 1,
      });
      return {
        ok: true,
        data: aResumen(circulo, {
          ocupantes: ocupantes.length + 1,
          esMiembro: true,
          miRol: "MEMBER",
          proximaSesion: sesiones[0] ? aSesionDto(sesiones[0], true) : null,
        }),
      } satisfies CirculoResult<CirculoResumen>;
    });
  } catch (error) {
    // Carrera: otra petición ocupó el lugar o ya te unió entre el chequeo y el create.
    if (esUnicoDuplicado(error)) {
      return { ok: false, status: 409, error: "Ya participas en este círculo.", code: "ALREADY_MEMBER" };
    }
    throw error;
  }
}

export async function salir(
  entrada: { slug: string; customerId: string },
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<{ slug: string; ocupantes: number; estado: EstadoCirculo }>> {
  const circulo = await db.circle.findUnique({ where: { slug: entrada.slug } });
  if (!circulo) return noExiste();

  const participacion = await db.circleParticipant.findFirst!({
    where: { circleId: circulo.id, customerId: entrada.customerId },
  });
  if (!participacion) return noExiste();

  await db.circleParticipant.delete!({ where: { id: participacion.id } });
  const restantes = await conteoPorCirculo(db, [circulo.id]);
  const ocupantes = restantes.get(circulo.id) ?? 0;
  return {
    ok: true,
    data: { slug: circulo.slug, ocupantes, estado: estadoEfectivo(circulo, ocupantes) },
  };
}

/* ----------------------------- responder consigna --------------------------- */

export const RESPUESTA_MAX = 2000;

export async function responderPrompt(
  entrada: { slug: string; promptId: string; customerId: string; text: string },
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<{ id: string; promptId: string; text: string; updatedAt: Date }>> {
  const circulo = await db.circle.findUnique({ where: { slug: entrada.slug } });
  if (!circulo) return noExiste();

  const prompt = await db.circlePrompt.findFirst!({
    where: { id: entrada.promptId, circleId: circulo.id },
  });
  if (!prompt) return noExiste();

  const participacion = await db.circleParticipant.findFirst!({
    where: { circleId: circulo.id, customerId: entrada.customerId },
  });
  if (!participacion) return noExiste();

  const respuesta = await db.circlePromptResponse.upsert!({
    where: { promptId_customerId: { promptId: prompt.id, customerId: entrada.customerId } },
    create: { promptId: prompt.id, customerId: entrada.customerId, text: entrada.text },
    update: { text: entrada.text },
  });
  return {
    ok: true,
    data: { id: respuesta.id, promptId: respuesta.promptId, text: respuesta.text, updatedAt: respuesta.updatedAt },
  };
}

/* ------------------------- sesiones y consignas (escritura) ----------------- */

export interface EntradaSesion {
  title?: string;
  notes?: string;
  startsAt: Date;
  endsAt?: Date | null;
  modality?: string;
  meetingUrl?: string;
}

export async function crearSesion(
  circleId: string,
  entrada: EntradaSesion,
  createdById: string | null,
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<SesionDto>> {
  const fila = await db.circleSession.create({
    data: {
      circleId,
      title: entrada.title ?? "",
      notes: entrada.notes ?? "",
      startsAt: entrada.startsAt,
      endsAt: entrada.endsAt ?? null,
      modality: entrada.modality ?? "",
      meetingUrl: entrada.meetingUrl ?? "",
      createdById,
    },
  });
  return { ok: true, data: aSesionDto(fila, true) };
}

export async function editarSesion(
  circleId: string,
  sessionId: string,
  parche: Partial<EntradaSesion>,
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<SesionDto>> {
  const actual = await db.circleSession.findFirst!({
    where: { id: sessionId, circleId },
  });
  if (!actual) {
    return { ok: false, status: 404, error: "Esa sesión no existe.", code: "NOT_FOUND" };
  }
  const fila = await db.circleSession.update({
    where: { id: sessionId },
    data: parche,
  });
  return { ok: true, data: aSesionDto(fila, true) };
}

export async function borrarSesion(
  circleId: string,
  sessionId: string,
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<{ id: string }>> {
  const actual = await db.circleSession.findFirst!({
    where: { id: sessionId, circleId },
  });
  if (!actual) {
    return { ok: false, status: 404, error: "Esa sesión no existe.", code: "NOT_FOUND" };
  }
  await db.circleSession.delete!({ where: { id: sessionId } });
  return { ok: true, data: { id: sessionId } };
}

export async function crearPrompt(
  circleId: string,
  entrada: { text: string; dateKey?: string },
  createdById: string | null,
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<{ id: string; text: string; dateKey: string }>> {
  const fila = await db.circlePrompt.create({
    data: { circleId, text: entrada.text, dateKey: entrada.dateKey ?? "", createdById },
  });
  return { ok: true, data: { id: fila.id, text: fila.text, dateKey: fila.dateKey } };
}

export async function editarPrompt(
  circleId: string,
  promptId: string,
  parche: { text?: string; dateKey?: string },
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<{ id: string; text: string; dateKey: string }>> {
  const actual = await db.circlePrompt.findFirst!({
    where: { id: promptId, circleId },
  });
  if (!actual) {
    return { ok: false, status: 404, error: "Esa consigna no existe.", code: "NOT_FOUND" };
  }
  const fila = await db.circlePrompt.update({ where: { id: promptId }, data: parche });
  return { ok: true, data: { id: fila.id, text: fila.text, dateKey: fila.dateKey } };
}

/* ------------------------------- círculos (staff) --------------------------- */

export interface EntradaCirculo {
  slug: string;
  name: string;
  theme?: string;
  description?: string;
  city?: string;
  timezone?: string;
  capacity: number;
  facilitatorName?: string;
  mode?: string;
  durationMinutes?: number;
  isPublic?: boolean;
  status?: string;
}

export async function crearCirculo(
  entrada: EntradaCirculo,
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<CirculoResumen>> {
  try {
    const fila = await db.circle.create({
      data: {
        slug: entrada.slug,
        name: entrada.name,
        theme: entrada.theme ?? "",
        description: entrada.description ?? "",
        city: entrada.city ?? "",
        timezone: zonaUsable(entrada.timezone),
        capacity: entrada.capacity,
        facilitatorName: entrada.facilitatorName ?? "",
        mode: entrada.mode ?? "En línea",
        durationMinutes: entrada.durationMinutes ?? 60,
        isPublic: entrada.isPublic ?? true,
        status: entrada.status ?? "FORMING",
      },
    });
    return {
      ok: true,
      data: aResumen(fila, { ocupantes: 0, esMiembro: false, miRol: null, proximaSesion: null }),
    };
  } catch (error) {
    if (esUnicoDuplicado(error)) {
      return {
        ok: false,
        status: 409,
        error: `Ya existe un círculo con el slug «${entrada.slug}».`,
        code: "SLUG_TAKEN",
      };
    }
    throw error;
  }
}

export async function editarCirculo(
  slug: string,
  parche: Partial<Omit<EntradaCirculo, "slug">>,
  db: CirclesDb = prismaDb(),
): Promise<CirculoResult<CirculoResumen>> {
  const actual = await db.circle.findUnique({ where: { slug } });
  if (!actual) return noExiste();
  const fila = await db.circle.update({
    where: { id: actual.id },
    data: {
      ...parche,
      timezone: parche.timezone ? zonaUsable(parche.timezone) : undefined,
    },
  });
  const conteos = await conteoPorCirculo(db, [fila.id]);
  return {
    ok: true,
    data: aResumen(fila, {
      ocupantes: conteos.get(fila.id) ?? 0,
      esMiembro: false,
      miRol: null,
      proximaSesion: null,
    }),
  };
}
