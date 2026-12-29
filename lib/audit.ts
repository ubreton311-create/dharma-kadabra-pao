/**
 * Auditoría de acciones sensibles del dashboard · Fase lógica PR A.
 *
 * Cada alta, revocación o decisión manual deja una fila en `AuditLog`:
 * quién (staff id + correo), cuándo, sobre qué (`targetType`/`targetId`,
 * `customerId` cuando aplica), por qué (`reason` libre) y un `metadata`
 * opcional para el detalle (duración, clave, fechas).
 *
 * Escribe en modo best-effort: si la tabla aún no existe (despliegue antes
 * que `prisma db push`) el error se anota en el log y la acción principal
 * NO se cae: auditar nunca debe bloquear una operación válida.
 */
import { prisma } from "./prisma";

export type EntradaAuditoria = {
  actorKind?: string;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  customerId?: string | null;
  reason?: string;
  metadata?: Record<string, unknown>;
};

/** Base estructural: encaja el cliente Prisma y también un doble de test. */
export interface AuditDb {
  auditLog?: {
    create(args: { data: EntradaAuditoria & { metadata: Record<string, unknown> } }): Promise<unknown>;
  };
}

export async function registrarAuditoria(
  entrada: EntradaAuditoria,
  db: AuditDb = prisma as unknown as AuditDb,
): Promise<boolean> {
  try {
    if (typeof db.auditLog?.create !== "function") return false;
    await db.auditLog.create({
      data: {
        actorKind: entrada.actorKind ?? "staff",
        actorId: entrada.actorId ?? null,
        actorEmail: entrada.actorEmail ?? null,
        action: entrada.action,
        targetType: entrada.targetType,
        targetId: entrada.targetId ?? null,
        customerId: entrada.customerId ?? null,
        reason: (entrada.reason ?? "").slice(0, 500),
        metadata: entrada.metadata ?? {},
      },
    });
    return true;
  } catch (error) {
    console.warn("[audit] No se pudo registrar la acción (¿falta db push?):", error);
    return false;
  }
}
