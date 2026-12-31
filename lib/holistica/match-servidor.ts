/**
 * Puente servidor → Match holístico real (PR 3).
 *
 * `MemberProfile` y `Circle` del esquema ya existen y NO se duplican. Aquí
 * solo se usa Prisma de forma dinámica; sin `DATABASE_URL` o con las tablas
 * nuevas sin aplicar, el mazo cae a las cuatro semillas «Ejemplo / Semilla»
 * y se declara `datosReales: false`. Nunca se inventa una clienta.
 */
import { ciudadesBase, type Intencion } from "../../components/red-holistica/landing-data";
import {
  aPerfilMatch,
  combinarMazo,
  guardarPerfilHolistico,
  listarMisIntereses,
  listarMutuos,
  listarPerfilesPublicos,
  metricasMatch,
  perfilPropio,
  registrarInteres,
  type InteresInput,
  type MatchDb,
  type MetricaMatch,
  type MutuoMatch,
  type PerfilHolisticoInput,
  type PerfilMatch,
  type ResultadoInteres,
  type ResultadoPerfil,
} from "./match";
import { crearNotificacionHolistica, type NotificacionDb } from "./notifications";
import type { SugerenciasDb } from "./sugerencias";

export { perfilPropio } from "./match";

export type { PerfilMatch, MetricaMatch, InteresInput, PerfilHolisticoInput, ResultadoInteres, ResultadoPerfil };

/** Prisma solo se carga si hay base configurada; nunca en el build. */
export async function cargarDbMatch(): Promise<MatchDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../prisma");
    return prisma as unknown as MatchDb;
  } catch (error) {
    console.warn("[holistica/match] Prisma no disponible:", error);
    return null;
  }
}

/** Cozy usa los mismos delegados, con forma estrecha y solo lectura. */
export async function cargarDbSugerencias(): Promise<SugerenciasDb | null> {
  return (await cargarDbMatch()) as unknown as SugerenciasDb | null;
}

const zona = (nombre: string): string => ciudadesBase.find((c) => c.nombre === nombre)?.zona ?? "America/Mexico_City";
const demo = (
  id: string,
  displayName: string,
  city: string,
  country: string,
  intentions: Intencion[],
  practices: string[],
  lifeMoment: string,
  frase: string,
  compat: NonNullable<PerfilMatch["compat"]>,
): PerfilMatch => ({
  id, displayName, ageRange: null, city, stateRegion: "", country, timezone: zona(city),
  intentions, practices, lifeMoment, frase, isDemo: true, showCity: true, compat,
});

/**
 * Cuatro semillas de CÓDIGO (no filas de BD): no representan clientas reales,
 * no tienen `customerId` y por eso no se puede guardar interés sobre ellas.
 * Se etiquetan «Ejemplo / Semilla» y solo aparecen si faltan perfiles reales.
 */
export const PERFILES_SEMILLA: readonly PerfilMatch[] = [
  demo("semilla-valeria", "Valeria", "Tijuana", "México", ["amor", "sanacion"], ["Meditación", "Yoga"],
    "Reconstruyendo con calma", "Busco a alguien con quien el silencio también sea hogar.",
    { valores: 3, practicas: 2, ciudad: 3, ritmo: 2 }),
  demo("semilla-andres", "Andrés", "Guadalajara", "México", ["amor", "tribu"], ["Respiración", "Senderismo"],
    "Nuevo ciclo", "Creo en el amor que se cultiva, no en el que se persigue.",
    { valores: 3, practicas: 3, ciudad: 1, ritmo: 2 }),
  demo("semilla-camila", "Camila", "Ciudad de México", "México", ["proposito", "tribu"], ["Escritura", "Círculos"],
    "Sanando y abriendo", "Quiero compartir el camino, no llenar el vacío.",
    { valores: 2, practicas: 2, ciudad: 1, ritmo: 3 }),
  demo("semilla-joaquin", "Joaquín", "Mérida", "México", ["sanacion", "amor"], ["Cacao", "Círculos"],
    "Volviendo al centro", "Me enamora la gente que sabe escuchar.",
    { valores: 2, practicas: 3, ciudad: 2, ritmo: 2 }),
];

export type MazoMatch = {
  /** `true` solo cuando hubo lectura real de `HolisticMatchProfile`. */
  datosReales: boolean;
  perfiles: PerfilMatch[];
  ciudades: string[];
  perfilPropio: PerfilMatch | null;
  /** Estados propios para no repetir; ajenos jamás se listan. */
  excluidos: string[];
  /** Solo MUTUAL: la otra parte ya dio su consentimiento. */
  mutuos: MutuoMatch[];
  metricas: MetricaMatch | null;
};

/**
 * Mazo real + semillas. Los `DECLINED`/`BLOCKED` propios se excluyen; los
 * MUTUAL se entregan con el nombre público de la otra persona y un enlace al
 * círculo/experiencia de su ciudad (nunca datos de contacto).
 */
export async function leerMazoMatch(
  opciones: { intencion?: Intencion; ciudad?: string; customerId?: string | null } = {},
): Promise<MazoMatch> {
  const { intencion = "amor", ciudad = "", customerId = null } = opciones;
  const db = await cargarDbMatch();
  const reales = await listarPerfilesPublicos(db);
  const datosReales = Boolean(db) && reales.length > 0;
  const propios = customerId ? await listarMisIntereses(db, customerId) : [];
  const excluidos = propios
    .filter((fila) => fila.fromCustomerId === customerId && ["DECLINED", "BLOCKED", "PENDING", "MUTUAL"].includes(fila.status))
    .map((fila) => fila.toProfileId);

  const mutuos = customerId ? await listarMutuos(db, customerId) : [];

  const ciudades = [...new Set([...reales.map((p) => p.city), ...PERFILES_SEMILLA.map((p) => p.city)].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es"));

  return {
    datosReales,
    perfiles: combinarMazo(reales, PERFILES_SEMILLA, { intencion, ciudad, excluidos }),
    ciudades,
    perfilPropio: customerId ? await perfilPropio(db, customerId) : null,
    excluidos,
    mutuos,
    metricas: await metricasMatch(db),
  };
}

export async function guardarMiPerfil(customerId: string, datos: PerfilHolisticoInput) {
  return guardarPerfilHolistico(await cargarDbMatch(), customerId, datos);
}

export async function registrarMiInteres(customerId: string, datos: InteresInput) {
  const db = await cargarDbMatch();
  if (!db) return { ok: false, code: "ERROR_BD", error: "El match real aún no está disponible. Puedes explorar los ejemplos mientras tanto." } as ResultadoInteres;
  const resultado = await registrarInteres(db, customerId, datos);
  /* Idempotente: avisamos MATCH_MUTUAL solo cuando ESTA llamada transicionó a
     MUTUAL, y solo si aún no existe un aviso del mismo par (actor) para esta
     intención. Reintentos y dobles clics no duplican los 2 avisos. */
  if (resultado.ok && resultado.estado === "MUTUAL" && resultado.recienMutuo) {
    const perfil = await db.holisticMatchProfile.findUnique({ where: { id: datos.toProfileId } }).catch(() => null);
    const otraId = perfil?.customerId;
    if (otraId && otraId !== customerId) {
      const notif = db as unknown as NotificacionDb;
      /* ¿Ya avisamos a alguna de las dos personas por esta misma transición? */
      const yaAvisados = notif.holisticNotification?.findMany
        ? await notif.holisticNotification.findMany({
            where: {
              kind: "MATCH_MUTUAL",
              OR: [
                { customerId, actorId: otraId },
                { customerId: otraId, actorId: customerId },
              ],
            },
            take: 4,
          }).catch(() => [] as { customerId: string; actorId: string | null }[])
        : [];
      const avisados = new Set(yaAvisados.map((n) => `${n.customerId}:${n.actorId ?? ""}`));
      const mutuoKey = `holistica:mutual:${[customerId, otraId].sort().join(":")}:${datos.intention}`;
      const aviso = (destinoId: string, actorId: string) =>
        avisados.has(`${destinoId}:${actorId}`)
          ? Promise.resolve(false)
          : crearNotificacionHolistica(notif, {
              customerId: destinoId,
              kind: "MATCH_MUTUAL",
              title: "Coincidieron · match consciente",
              body: `Ahora pueden conversar con consentimiento mutuo en la intención «${datos.intention}».`,
              targetUrl: "/mi-cuenta/conversaciones",
              actorId,
              idempotencyKey: `${mutuoKey}:${destinoId}`,
            });
      await Promise.all([aviso(customerId, otraId), aviso(otraId, customerId)]);
    }
  }
  return resultado;
}

/** Panel ADMIN: perfiles (sin datos de contacto) y métricas agregadas. */
export type PanelMatch = {
  disponible: boolean;
  perfiles: Array<PerfilMatch & { customerId: string; isDiscoverable: boolean; creadoEn: string }>;
  metricas: MetricaMatch | null;
};

export async function leerPanelMatch(): Promise<PanelMatch> {
  const db = await cargarDbMatch();
  if (!db) return { disponible: false, perfiles: [], metricas: null };
  try {
    const filas = await db.holisticMatchProfile.findMany({ take: 300 });
    return {
      disponible: true,
      perfiles: filas.map((fila) => ({
        ...aPerfilMatch(fila),
        customerId: fila.customerId,
        isDiscoverable: Boolean(fila.isDiscoverable),
        creadoEn: typeof fila.createdAt === "string" || fila.createdAt instanceof Date
          ? new Date(fila.createdAt).toISOString()
          : "",
      })),
      metricas: await metricasMatch(db),
    };
  } catch (error) {
    console.warn("[holistica/match] Sin lectura del panel:", error);
    return { disponible: false, perfiles: [], metricas: null };
  }
}

const ACCIONES_ADMIN = ["marcar-demo", "desmarcar-demo", "bloquear", "desbloquear"] as const;

/**
 * Moderación del panel. ADMIN/ENGINEER por `holisticaAdmin`; nunca borra
 * perfiles ni expone datos privados. `bloquear` apaga la visibilidad y marca
 * los intereses relacionados como BLOCKED.
 */
export async function ejecutarAccionMatch(
  accion: string,
  perfilId: string,
): Promise<{ ok: true; mensaje: string } | { ok: false; code: string; error: string }> {
  if (!(ACCIONES_ADMIN as readonly string[]).includes(accion)) {
    return { ok: false, code: "VALIDACION", error: "Acción no permitida." };
  }
  const db = await cargarDbMatch();
  if (!db) return { ok: false, code: "SIN_BASE", error: "La base del match aún no está disponible." };
  try {
    const perfil = await db.holisticMatchProfile.findUnique({ where: { id: perfilId } });
    if (!perfil) return { ok: false, code: "NO_ENCONTRADA", error: "No encontramos ese perfil." };
    if (accion === "marcar-demo" || accion === "desmarcar-demo") {
      await db.holisticMatchProfile.update({
        where: { id: perfilId },
        data: { isDemo: accion === "marcar-demo" },
      });
      return { ok: true, mensaje: accion === "marcar-demo" ? "Perfil marcado como Ejemplo / Semilla." : "Perfil marcado como real." };
    }
    await db.holisticMatchProfile.update({ where: { id: perfilId }, data: { isDiscoverable: false } });
    await db.matchInterest.updateMany?.({
      where: { OR: [{ toProfileId: perfilId }, { toCustomerId: perfil.customerId }] },
      data: { status: accion === "bloquear" ? "BLOCKED" : "DECLINED" },
    });
    return {
      ok: true,
      mensaje: accion === "bloquear" ? "Perfil ocultado del mazo e intereses bloqueados." : "Intereses desbloqueados; la visibilidad sigue apagada.",
    };
  } catch (error) {
    console.warn("[holistica/match] Acción de panel fallida:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos aplicar la acción." };
  }
}
