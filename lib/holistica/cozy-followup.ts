/**
 * Cozy proactivo · follow-up respetuoso tras un momento real · PR 6.
 *
 * Tres momentos generan la misma pregunta cálida («¿Cómo te sentiste después
 * de…?»): una reserva **confirmada**, una sesión pasada de un círculo en el
 * que la clienta participa y una lección **completada**. Nada se inventa: cada
 * evento sale de una fila real (`ExperienceReservation` CONFIRMED,
 * `CircleSession` pasada + `CircleParticipant`, `LessonProgress` con
 * `completedAt`).
 *
 * Respeto por diseño:
 * - Un solo seguimiento pendiente a la vez: si ya hay un `COZY_FOLLOWUP` sin
 *   leer, no se crea otro hasta que la clienta lo lea.
 * - Ventana corta (14 días): un logro viejo no irrumpe meses después.
 * - Deduplicación por evento (`tipo:refId` en `targetUrl` + clave de
 *   idempotencia del correo): reabrir Cozy o reconfirmar no duplica.
 * - El correo usa la cola `EmailOutbox` existente (`category = "holistica"`):
 *   sin `RESEND_API_KEY` queda `PENDING` en el outbox, nunca un envío fingido.
 * - La memoria de Cozy sigue opt-in y apagada por defecto: este módulo no lee
 *   ni escribe memorias; solo genera el aviso interno.
 */
import {
  crearNotificacionHolistica,
  listarNotificacionesHolisticas,
  type NotificacionDb,
  type NotificacionHolisticaVista,
} from "./notifications";

export type TipoEventoCozy = "reserva" | "circulo" | "leccion";

export interface EventoCozy {
  tipo: TipoEventoCozy;
  /** Identificador estable del hecho (reserva id, sesión id, curso:lección). */
  refId: string;
  /** Nombre legible del hecho («Cena de conexión · Casa Zen»). */
  titulo: string;
  /** Cuándo ocurrió (para ordenar y para la ventana de respeto). */
  cuando: Date | string;
}

type Delegado<T extends Record<string, unknown>> = {
  findMany(args?: Record<string, unknown>): Promise<T[]>;
};

export interface FollowupDb extends NotificacionDb {
  experienceReservation?: Delegado<Record<string, unknown>>;
  holisticExperience?: {
    findMany(args?: Record<string, unknown>): Promise<Array<Record<string, unknown>>>;
    findUnique?(args: Record<string, unknown>): Promise<Record<string, unknown> | null>;
  };
  circleParticipant?: Delegado<Record<string, unknown>>;
  circleSession?: Delegado<Record<string, unknown>>;
  circle?: Delegado<Record<string, unknown>>;
  lessonProgress?: Delegado<Record<string, unknown>>;
  lesson?: Delegado<Record<string, unknown>>;
  course?: Delegado<Record<string, unknown>>;
}

export const VENTANA_SEGUIMIENTO_DIAS = 14;

const texto = (valor: unknown): string =>
  typeof valor === "string" ? valor : valor == null ? "" : String(valor);
const fecha = (valor: unknown): Date | null => {
  if (!valor) return null;
  const d = valor instanceof Date ? valor : new Date(String(valor));
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Clave estable de deduplicación de un evento de seguimiento. */
export function claveEventoCozy(evento: Pick<EventoCozy, "tipo" | "refId">): string {
  return `${evento.tipo}:${evento.refId}`;
}

/** Textos del aviso: la pregunta que abre `/mi-cuenta/cozy`. */
export function textosSeguimiento(evento: EventoCozy): { title: string; body: string } {
  const que =
    evento.tipo === "reserva"
      ? `apartar tu lugar en «${evento.titulo}»`
      : evento.tipo === "circulo"
        ? `la sesión «${evento.titulo}» de tu círculo`
        : `completar «${evento.titulo}»`;
  return {
    title: `¿Cómo te sentiste después de ${que}?`,
    body: "Soy Cozy. Cuéntame con calma cómo te quedó el cuerpo y el ánimo; si quieres, te sugiero un siguiente paso pequeño y real cerca de ti. Sin prisa y sin que esto quede guardado en mi memoria salvo que tú lo decidas.",
  };
}

async function seguro<T>(leer: () => Promise<T>,): Promise<T | null> {
  try {
    return await leer();
  } catch {
    return null;
  }
}

/**
 * Crea el aviso `COZY_FOLLOWUP` para un evento, una sola vez por evento.
 * Devuelve `{ creada }` sin lanzar: un fallo de aviso nunca rompe la acción
 * que lo origina (confirmar una reserva, guardar un avance…).
 */
export async function crearSeguimientoCozy(
  db: FollowupDb | null,
  customerId: string,
  evento: EventoCozy,
): Promise<{ creada: boolean }> {
  if (!db?.holisticNotification || !customerId || !evento.refId || !evento.titulo) {
    return { creada: false };
  }
  const clave = claveEventoCozy(evento);
  // Deduplicación por evento: si ya existe un aviso con esta clave en la URL
  // destino, no se repite (reintentos, reconfirmaciones, reaperturas).
  const previos = await seguro(() =>
    db.holisticNotification!.findMany!({
      where: { customerId, kind: "COZY_FOLLOWUP" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  );
  if (previos?.some((f) => (f.targetUrl ?? "").includes(`seguimiento=${encodeURIComponent(clave)}`))) {
    return { creada: false };
  }
  const { title, body } = textosSeguimiento(evento);
  const creada = await crearNotificacionHolistica(db, {
    customerId,
    kind: "COZY_FOLLOWUP",
    title,
    body,
    targetUrl: `/mi-cuenta/cozy?seguimiento=${encodeURIComponent(clave)}`,
    idempotencyKey: `holistica:cozy-followup:${customerId}:${clave}`,
  });
  return { creada };
}

/**
 * Detecta los hechos recientes de la clienta (reserva confirmada, sesión de
 * su círculo ya pasada, lección completada) dentro de la ventana de respeto.
 * Cada bloque degrada solo: sin delegado o sin filas, simplemente no aparece.
 */
export async function detectarEventosRecientes(
  db: FollowupDb | null,
  customerId: string,
  opciones: { ahora?: Date; dias?: number } = {},
): Promise<EventoCozy[]> {
  if (!db || !customerId) return [];
  const ahora = opciones.ahora ?? new Date();
  const desde = new Date(ahora.getTime() - (opciones.dias ?? VENTANA_SEGUIMIENTO_DIAS) * 86_400_000);
  const eventos: EventoCozy[] = [];

  // 1) Reserva confirmada recientemente.
  const reservas = await seguro(() =>
    db.experienceReservation?.findMany({
      where: { customerId, status: "CONFIRMED", updatedAt: { gte: desde } },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }) ?? Promise.resolve(null),
  );
  if (reservas && reservas.length > 0) {
    let titulos = new Map<string, string>();
    const ids = [...new Set(reservas.map((r) => texto(r.experienceId)).filter(Boolean))];
    if (ids.length > 0 && db.holisticExperience?.findMany) {
      const filas = await seguro(() =>
        db.holisticExperience!.findMany({ where: { id: { in: ids } }, take: 50 }),
      );
      titulos = new Map((filas ?? []).map((f) => [texto(f.id), texto(f.title)]));
    }
    for (const reserva of reservas) {
      const cuando = fecha(reserva.updatedAt) ?? fecha(reserva.createdAt);
      if (!cuando) continue;
      const tituloExp = titulos.get(texto(reserva.experienceId));
      eventos.push({
        tipo: "reserva",
        refId: texto(reserva.id),
        titulo: tituloExp || `tu experiencia (folio ${texto(reserva.folio) || "—"})`,
        cuando,
      });
    }
  }

  // 2) Lección completada recientemente.
  const progresos = await seguro(() =>
    db.lessonProgress?.findMany({
      where: { customerId, completedAt: { gte: desde } },
      orderBy: { completedAt: "desc" },
      take: 20,
    }) ?? Promise.resolve(null),
  );
  if (progresos && progresos.length > 0) {
    let titulos = new Map<string, string>();
    const lessonIds = [...new Set(progresos.map((p) => texto(p.lessonId)).filter(Boolean))];
    if (lessonIds.length > 0 && db.lesson?.findMany) {
      const filas = await seguro(() =>
        db.lesson!.findMany({ where: { id: { in: lessonIds } }, take: 50 }),
      );
      titulos = new Map((filas ?? []).map((f) => [texto(f.id), texto(f.title)]));
    }
    for (const progreso of progresos) {
      const cuando = fecha(progreso.completedAt);
      if (!cuando) continue;
      eventos.push({
        tipo: "leccion",
        refId: texto(progreso.lessonId) || texto(progreso.id),
        titulo: titulos.get(texto(progreso.lessonId)) || "una lección de la Academia",
        cuando,
      });
    }
  }

  // 3) Sesión ya pasada de un círculo donde la clienta participa.
  const participaciones = await seguro(() =>
    db.circleParticipant?.findMany({ where: { customerId }, take: 100 }) ?? Promise.resolve(null),
  );
  const circuloIds = [...new Set((participaciones ?? []).map((p) => texto(p.circleId)).filter(Boolean))];
  if (circuloIds.length > 0 && db.circleSession?.findMany) {
    const sesiones = await seguro(() =>
      db.circleSession!.findMany({
        where: { circleId: { in: circuloIds }, startsAt: { gte: desde, lt: ahora } },
        orderBy: { startsAt: "desc" },
        take: 20,
      }),
    );
    let nombres = new Map<string, string>();
    if (db.circle?.findMany) {
      const filas = await seguro(() => db.circle!.findMany({ where: { id: { in: circuloIds } }, take: 100 }));
      nombres = new Map((filas ?? []).map((f) => [texto(f.id), texto(f.name) || texto(f.theme)]));
    }
    for (const sesion of sesiones ?? []) {
      const cuando = fecha(sesion.startsAt);
      if (!cuando) continue;
      const nombreCirculo = nombres.get(texto(sesion.circleId)) || "tu círculo";
      eventos.push({
        tipo: "circulo",
        refId: texto(sesion.id),
        titulo: texto(sesion.title) || nombreCirculo,
        cuando,
      });
    }
  }

  return eventos
    .filter((e) => e.refId && e.titulo)
    .sort((a, b) => new Date(b.cuando).getTime() - new Date(a.cuando).getTime());
}

/** Avisos de seguimiento de la clienta (propios, más recientes primero). */
export async function listarSeguimientos(
  db: FollowupDb | null,
  customerId: string,
): Promise<NotificacionHolisticaVista[]> {
  const todas = await listarNotificacionesHolisticas(db, customerId, 60);
  return todas.filter((n) => n.kind === "COZY_FOLLOWUP");
}

/**
 * Generación perezosa al abrir Cozy: si no hay ningún seguimiento sin leer y
 * existe un hecho reciente aún no avisado, se crea el aviso del hecho más
 * reciente (uno a la vez). Es seguro llamarlo en cada apertura.
 */
export async function generarSeguimientosPendientes(
  db: FollowupDb | null,
  customerId: string,
  opciones: { ahora?: Date } = {},
): Promise<{ creada: boolean; evento?: EventoCozy }> {
  if (!db?.holisticNotification || !customerId) return { creada: false };
  const previos = await listarSeguimientos(db, customerId);
  if (previos.some((n) => !n.readAt)) return { creada: false };
  const eventos = await detectarEventosRecientes(db, customerId, opciones);
  for (const evento of eventos) {
    const clave = claveEventoCozy(evento);
    if (previos.some((n) => (n.targetUrl ?? "").includes(`seguimiento=${encodeURIComponent(clave)}`))) {
      continue;
    }
    const { creada } = await crearSeguimientoCozy(db, customerId, evento);
    if (creada) return { creada: true, evento };
  }
  return { creada: false };
}
