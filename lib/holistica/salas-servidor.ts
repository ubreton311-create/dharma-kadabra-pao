/**
 * Puente servidor → salas de comunidad (PR 6).
 *
 * Prisma solo se carga si hay `DATABASE_URL`; sin base, las páginas muestran
 * el estado honesto «aún no disponible» y las APIs responden 503. Aquí vive
 * también la resolución del `ContextoSala` (ciudad del perfil holístico y
 * círculos de la clienta) que alimenta `puedeVerSala`.
 */
import {
  entrarASala,
  listarMensajesSala,
  listarSalasVisibles,
  type ContextoSala,
  type ErrorSala,
  type MensajeSalaVista,
  type SalaVista,
  type SalasDb,
} from "./salas";

export type { ContextoSala, ErrorSala, MensajeSalaVista, SalaVista };

/** Prisma solo se carga si hay base configurada; nunca en el build. */
export async function cargarDbSalas(): Promise<SalasDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../prisma");
    return prisma as unknown as SalasDb;
  } catch (error) {
    console.warn("[holistica/salas] Prisma no disponible:", error);
    return null;
  }
}

type DbContexto = SalasDb & {
  holisticMatchProfile?: {
    findUnique?(args: Record<string, unknown>): Promise<{ city?: string | null } | null>;
  };
  circleParticipant?: {
    findMany?(args: Record<string, unknown>): Promise<Array<{ circleId?: string | null }>>;
  };
};

/** Ciudad del perfil holístico + círculos de la clienta (degrada a vacío). */
export async function contextoDeSala(
  db: SalasDb | null,
  customerId: string,
): Promise<ContextoSala> {
  const ctx: ContextoSala = { customerId, ciudad: "", circuloIds: [] };
  if (!db || !customerId) return ctx;
  const extendido = db as DbContexto;
  try {
    const perfil = await extendido.holisticMatchProfile?.findUnique?.({
      where: { customerId },
      select: { city: true },
    });
    ctx.ciudad = perfil?.city ?? "";
  } catch {
    /* Sin perfil o sin tabla: las salas privadas de ciudad no se ofrecen. */
  }
  try {
    const filas = await extendido.circleParticipant?.findMany?.({
      where: { customerId },
      select: { circleId: true },
      take: 100,
    });
    ctx.circuloIds = [...new Set((filas ?? []).map((f) => f.circleId ?? "").filter(Boolean))];
  } catch {
    /* Sin lectura de círculos: solo salas públicas. */
  }
  return ctx;
}

export type SalasComunidad = {
  disponible: boolean;
  salas: SalaVista[];
};

/** Listado para `/mi-cuenta/comunidad/salas` (primera pintura en servidor). */
export async function cargarSalasComunidad(customerId: string): Promise<SalasComunidad> {
  const db = await cargarDbSalas();
  if (!db) return { disponible: false, salas: [] };
  const ctx = await contextoDeSala(db, customerId);
  const salas = await listarSalasVisibles(db, ctx);
  return { disponible: true, salas };
}

export type DetalleSala =
  | { ok: true; sala: SalaVista; mensajes: MensajeSalaVista[]; nextCursor: string | null }
  | ({ ok: false } & ErrorSala);

/** Detalle + primera página de mensajes para `/mi-cuenta/comunidad/salas/[slug]`. */
export async function cargarDetalleSala(customerId: string, slug: string): Promise<DetalleSala> {
  const db = await cargarDbSalas();
  if (!db) return { ok: false, code: "ERROR_BD", error: "Las salas aún no están disponibles." };
  const ctx = await contextoDeSala(db, customerId);
  const res = await listarMensajesSala(db, ctx, slug, { take: 30 });
  if (!res.ok) return res;
  return { ok: true, sala: res.sala, mensajes: res.mensajes, nextCursor: res.nextCursor };
}

export { entrarASala, listarMensajesSala, listarSalasVisibles } from "./salas";
