/**
 * Permisos de moderación acotados · Fase 2 Comunidad 2027 (Apéndice §3 y §8).
 *
 * Moderar **no** es ser administradora. Quien modera es una `Customer` de la
 * comunidad marcada en `CommunityModerator`, con un permiso que se puede
 * revocar sin tocar su membresía ni su cuenta.
 *
 * Puede:
 * - ver la cola de moderación (contenido en revisión, oculto, apelaciones y
 *   reportes agregados),
 * - ocultar, mandar a revisión o volver a publicar contenido,
 * - resolver apelaciones.
 *
 * No puede:
 * - ver quién reportó (los reportes llegan sin datos de la persona),
 * - cambiar planes, membresías, cobros ni reembolsos,
 * - eliminar cuentas, exportar datos ni entrar al dashboard administrativo,
 * - otorgarse permisos a sí misma (solo `ADMIN` del panel los concede).
 */
import { resolveDb, type CommunityDb } from "./db";
import type { CommunityModeratorDto } from "./types";

/** Acciones permitidas al permiso de moderación (se citan en la UI y el panel). */
export const MODERATOR_PERMISSIONS = [
  "ver_cola_moderacion",
  "ocultar_contenido",
  "restaurar_contenido",
  "resolver_apelaciones",
] as const;

/** Acciones **prohibidas** a propósito, documentadas para auditoría. */
export const MODERATOR_FORBIDDEN = [
  "ver_identidad_de_quien_reporta",
  "cambiar_planes_o_membresias",
  "cobros_y_reembolsos",
  "eliminar_cuentas",
  "acceder_al_panel_administrativo",
  "conceder_permisos_de_moderacion",
] as const;

export type ModeratorResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 404 | 409; error: string; code: string };

function toDto(row: {
  id: string;
  customerId: string;
  grantedBy: string;
  grantedAt: Date | string;
  revokedAt?: Date | string | null;
  reason?: string | null;
  customer?: { name: string } | null;
}): CommunityModeratorDto {
  return {
    id: row.id,
    customerId: row.customerId,
    displayName: row.customer?.name ?? "",
    grantedBy: row.grantedBy,
    grantedAt: new Date(row.grantedAt).toISOString(),
    revokedAt: row.revokedAt ? new Date(row.revokedAt).toISOString() : null,
    reason: row.reason ?? "",
  };
}

/**
 * Concede el permiso. Idempotente: si ya lo tenía (o se le había revocado) se
 * reactiva en vez de crear una segunda fila (el `customerId` es único).
 */
export async function grantModerator(
  input: { customerId: string; grantedBy: string; reason?: string },
  db?: CommunityDb,
): Promise<ModeratorResult<{ moderator: CommunityModeratorDto; reactivated: boolean }>> {
  const client = resolveDb(db);
  const customer = (await client.customer.findUnique({
    where: { id: input.customerId },
    select: { id: true, name: true },
  })) as { id: string; name: string } | null;
  if (!customer) {
    return { ok: false, status: 404, error: "No encontramos a esa persona.", code: "NOT_FOUND" };
  }

  const reason = (input.reason ?? "").trim().slice(0, 240);
  const existing = (await client.communityModerator.findUnique({
    where: { customerId: input.customerId },
  })) as {
    id: string;
    customerId: string;
    grantedBy: string;
    grantedAt: Date | string;
    revokedAt?: Date | null;
    reason?: string | null;
  } | null;

  if (existing && !existing.revokedAt) {
    return {
      ok: true,
      data: { moderator: toDto({ ...existing, customer }), reactivated: false },
    };
  }

  const row = existing
    ? await client.communityModerator.update({
        where: { customerId: input.customerId },
        data: { grantedBy: input.grantedBy, grantedAt: new Date(), revokedAt: null, reason },
      })
    : await client.communityModerator.create({
        data: { customerId: input.customerId, grantedBy: input.grantedBy, reason },
      });

  return { ok: true, data: { moderator: toDto({ ...row, customer }), reactivated: Boolean(existing) } };
}

/** Revoca el permiso (baja lógica: se conserva cuándo y por qué). */
export async function revokeModerator(
  input: { customerId: string },
  db?: CommunityDb,
): Promise<ModeratorResult<{ revoked: boolean }>> {
  const client = resolveDb(db);
  const existing = (await client.communityModerator.findUnique({
    where: { customerId: input.customerId },
    select: { id: true, revokedAt: true },
  })) as { id: string; revokedAt?: Date | null } | null;
  if (!existing) {
    return { ok: false, status: 404, error: "Esa persona no es moderadora.", code: "NOT_FOUND" };
  }
  if (existing.revokedAt) return { ok: true, data: { revoked: false } };

  await client.communityModerator.update({
    where: { customerId: input.customerId },
    data: { revokedAt: new Date() },
  });
  return { ok: true, data: { revoked: true } };
}

/** ¿Esta clienta puede moderar ahora mismo? (`revokedAt` nulo). */
export async function isCommunityModerator(
  customerId: string,
  db?: CommunityDb,
): Promise<boolean> {
  if (!customerId) return false;
  const client = resolveDb(db);
  const row = (await client.communityModerator.findUnique({
    where: { customerId },
    select: { revokedAt: true },
  })) as { revokedAt?: Date | null } | null;
  return Boolean(row && !row.revokedAt);
}

/** Moderadoras vigentes (más recientes primero). */
export async function listModerators(
  options: { includeRevoked?: boolean } = {},
  db?: CommunityDb,
): Promise<CommunityModeratorDto[]> {
  const client = resolveDb(db);
  const rows = (await client.communityModerator.findMany({
    where: options.includeRevoked ? {} : { revokedAt: null },
    orderBy: { grantedAt: "desc" },
    include: { customer: { select: { name: true } } },
  })) as Array<Parameters<typeof toDto>[0]>;
  return rows.map(toDto);
}
