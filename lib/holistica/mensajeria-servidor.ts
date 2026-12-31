/** Puente servidor → mensajería consciente (PR 4). Prisma solo si hay DATABASE_URL. */
import type { MensajeriaDb } from "./mensajeria";
import type { NotificacionDb } from "./notifications";

export async function cargarDbMensajeria(): Promise<MensajeriaDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../prisma");
    return prisma as unknown as MensajeriaDb;
  } catch (error) {
    console.warn("[holistica/mensajeria] Prisma no disponible:", error);
    return null;
  }
}

export async function cargarDbNotificaciones(): Promise<NotificacionDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../prisma");
    return prisma as unknown as NotificacionDb;
  } catch (error) {
    console.warn("[holistica/notifications] Prisma no disponible:", error);
    return null;
  }
}
