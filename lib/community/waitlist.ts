/**
 * Lista de espera · Fase 2 Comunidad 2027 (Apéndice §3).
 *
 * Para quien quiere entrar a la comunidad y todavía no tiene invitación. Se
 * pide solo el correo (y una nota opcional): ni nombre, ni teléfono, ni
 * diagnóstico. Apuntarse dos veces es idempotente — el correo es único — para
 * que un doble clic no ensucie el panel.
 *
 * La lista no da acceso por sí sola: una administradora emite la invitación
 * (`invites.ts`) y marca el registro como `INVITED`.
 */
import { resolveDb, isUniqueViolation, type CommunityDb } from "./db";
import { isValidEmail, normalizeEmail } from "./invites";
import type { CommunityWaitlistDto } from "./types";

export const WAITLIST_NOTE_MAX = 240;

export type WaitlistStatus = "PENDING" | "INVITED" | "REJECTED" | "ARCHIVED";

export type WaitlistResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 409; error: string; code: "INVALID_EMAIL" | "DUPLICATE" };

function toDto(row: {
  id: string;
  email: string;
  note?: string | null;
  status: WaitlistStatus;
  invitedAt?: Date | string | null;
  createdAt: Date | string;
}): CommunityWaitlistDto {
  return {
    id: row.id,
    email: row.email,
    note: row.note ?? "",
    status: row.status,
    invitedAt: row.invitedAt ? new Date(row.invitedAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/**
 * Apunta un correo. Si ya estaba, devuelve `DUPLICATE` sin error de servidor y
 * sin duplicar la fila; la UI muestra «ya estás en la lista».
 */
export async function joinWaitlist(
  input: { email: string; note?: string },
  db?: CommunityDb,
): Promise<WaitlistResult<{ entry: CommunityWaitlistDto; duplicate: boolean }>> {
  const client = resolveDb(db);
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    return { ok: false, status: 400, error: "Escribe un correo válido.", code: "INVALID_EMAIL" };
  }
  const note = (input.note ?? "").trim().slice(0, WAITLIST_NOTE_MAX);

  try {
    const row = await client.communityWaitlist.create({ data: { email, note } });
    return { ok: true, data: { entry: toDto(row), duplicate: false } };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = (await client.communityWaitlist.findUnique({ where: { email } })) as
      | Parameters<typeof toDto>[0]
      | null;
    return {
      ok: true,
      data: {
        entry: existing
          ? toDto(existing)
          : { id: "", email, note, status: "PENDING", invitedAt: null, createdAt: new Date().toISOString() },
        duplicate: true,
      },
    };
  }
}

/** Registros de la lista, opcionalmente filtrados por estado. */
export async function listWaitlist(
  options: { status?: WaitlistStatus; limit?: number } = {},
  db?: CommunityDb,
): Promise<CommunityWaitlistDto[]> {
  const client = resolveDb(db);
  const rows = (await client.communityWaitlist.findMany({
    where: options.status ? { status: options.status } : {},
    orderBy: { createdAt: "asc" },
    take: Math.min(Math.max(options.limit ?? 50, 1), 200),
  })) as Array<Parameters<typeof toDto>[0]>;
  return rows.map(toDto);
}

/** Marca un registro como invitado (después de emitir la invitación). */
export async function markWaitlistInvited(
  input: { email: string; status?: WaitlistStatus },
  db?: CommunityDb,
): Promise<WaitlistResult<{ entry: CommunityWaitlistDto }>> {
  const client = resolveDb(db);
  const email = normalizeEmail(input.email);
  const existing = (await client.communityWaitlist.findUnique({ where: { email } })) as
    | Parameters<typeof toDto>[0]
    | null;
  if (!existing) {
    return { ok: false, status: 400, error: "Ese correo no está en la lista.", code: "INVALID_EMAIL" };
  }

  const status: WaitlistStatus = input.status ?? "INVITED";
  const row = await client.communityWaitlist.update({
    where: { email },
    data: { status, invitedAt: status === "INVITED" ? new Date() : null },
  });
  return { ok: true, data: { entry: toDto(row) } };
}
