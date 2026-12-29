/**
 * Grupos de la comunidad · Fase 2 Comunidad 2027.
 *
 * Tres visibilidades, tres comportamientos:
 *
 * - `PUBLIC`: cualquiera con `COMMUNITY_ACCESS` lee el grupo sin unirse.
 * - `MEMBERS`: hay que unirse para leer y publicar dentro.
 * - `PRIVATE`: no aparece en el listado ni en la URL si no eres miembro; la
 *   unión directa se rechaza (`GROUP_PRIVATE`) porque se entra por invitación.
 *
 * Quien crea el grupo queda como `MODERATOR` y no puede abandonarlo: alguien
 * tiene que poder moderarlo. `memberCount` se mantiene denormalizado para que
 * el listado no agregue membresías por fila.
 */
import { resolveDb, type CommunityDb } from "./db";
import { notify } from "./notifications";
import type { CommunityGroupDto, CommunityGroupVisibility } from "./types";

export type GroupFailure = { ok: false; status: 400 | 403 | 404 | 409; error: string; code?: string };
export type GroupResult<T> = { ok: true; data: T } | GroupFailure;

export const GROUP_NAME_MAX = 60;
export const GROUP_DESCRIPTION_MAX = 400;
export const GROUP_SLUG_MIN = 3;
export const GROUP_SLUG_MAX = 48;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** `nombre` → `slug`: sin acentos, minúsculas y guiones simples. */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, GROUP_SLUG_MAX)
    .replace(/-+$/g, "");
}

export function isValidSlug(slug: string): boolean {
  return (
    slug.length >= GROUP_SLUG_MIN && slug.length <= GROUP_SLUG_MAX && SLUG_PATTERN.test(slug)
  );
}

interface GroupRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  coverUrl: string | null;
  visibility: CommunityGroupVisibility;
  memberCount: number;
  createdById: string;
  createdAt: Date;
  memberships?: Array<{ id: string }>;
}

export function toGroupDto(group: GroupRow, viewerId: string): CommunityGroupDto {
  return {
    id: group.id,
    slug: group.slug,
    name: group.name,
    description: group.description,
    coverUrl: group.coverUrl ?? null,
    visibility: group.visibility,
    memberCount: group.memberCount,
    isMember: (group.memberships?.length ?? 0) > 0,
    isOwner: group.createdById === viewerId,
    createdAt: new Date(group.createdAt).toISOString(),
  };
}

/**
 * Grupos visibles para quien mira: los `PUBLIC` y `MEMBERS` siempre, y los
 * `PRIVATE` solo si ya pertenece.
 */
export async function listGroups(viewerId: string, db?: CommunityDb): Promise<CommunityGroupDto[]> {
  const client = resolveDb(db);
  const rows: GroupRow[] = await client.communityGroup.findMany({
    where: {
      OR: [
        { visibility: { in: ["PUBLIC", "MEMBERS"] } },
        { memberships: { some: { customerId: viewerId } } },
      ],
    },
    include: { memberships: { where: { customerId: viewerId }, select: { id: true } } },
    orderBy: [{ name: "asc" }],
  });
  return rows.map((row) => toGroupDto(row, viewerId));
}

async function findGroup(
  client: CommunityDb,
  by: { id?: string; slug?: string },
  viewerId: string,
): Promise<GroupRow | null> {
  const row = (await client.communityGroup.findUnique({
    where: by.id ? { id: by.id } : { slug: by.slug },
    include: { memberships: { where: { customerId: viewerId }, select: { id: true } } },
  })) as GroupRow | null;
  if (!row) return null;
  // Un grupo privado del que no eres miembro se comporta como inexistente: no
  // se filtra ni su nombre ni su existencia.
  if (row.visibility === "PRIVATE" && (row.memberships?.length ?? 0) === 0) return null;
  return row;
}

export async function getGroup(
  by: { id?: string; slug?: string },
  viewerId: string,
  db?: CommunityDb,
): Promise<GroupResult<CommunityGroupDto>> {
  const client = resolveDb(db);
  const row = await findGroup(client, by, viewerId);
  if (!row) {
    return { ok: false, status: 404, error: "No encontramos ese grupo.", code: "NOT_FOUND" };
  }
  return { ok: true, data: toGroupDto(row, viewerId) };
}

/**
 * Acepta tanto el `id` (cuid) como el `slug` en el segmento `[id]` de la URL:
 * primero se busca por id y, si no existe, por slug. Así
 * `/api/community/groups/lunas-nuevas` y `.../groups/<cuid>` funcionan igual.
 */
export async function getGroupByKey(
  key: string,
  viewerId: string,
  db?: CommunityDb,
): Promise<GroupResult<CommunityGroupDto>> {
  const client = resolveDb(db);
  const row = (await findGroup(client, { id: key }, viewerId)) ?? (await findGroup(client, { slug: key }, viewerId));
  if (!row) {
    return { ok: false, status: 404, error: "No encontramos ese grupo.", code: "NOT_FOUND" };
  }
  return { ok: true, data: toGroupDto(row, viewerId) };
}

/** Grupo por id para los handlers que reciben `[id]` y luego leen su feed. */
export async function requireGroup(
  groupId: string,
  viewerId: string,
  db?: CommunityDb,
): Promise<GroupResult<{ group: GroupRow; canRead: boolean }>> {
  const client = resolveDb(db);
  const row = await findGroup(client, { id: groupId }, viewerId);
  if (!row) {
    return { ok: false, status: 404, error: "No encontramos ese grupo.", code: "NOT_FOUND" };
  }
  const isMember = (row.memberships?.length ?? 0) > 0;
  if (row.visibility === "MEMBERS" && !isMember) {
    return {
      ok: false,
      status: 403,
      error: "Únete al grupo para ver sus publicaciones.",
      code: "JOIN_REQUIRED",
    };
  }
  return { ok: true, data: { group: row, canRead: true } };
}

export interface JoinResult {
  joined: boolean;
  alreadyMember: boolean;
  memberCount: number;
}

/** Une a la clienta al grupo. Idempotente: unirse dos veces no duplica. */
export async function joinGroup(
  input: { groupId: string; customerId: string },
  db?: CommunityDb,
): Promise<GroupResult<JoinResult>> {
  const client = resolveDb(db);
  const group = (await client.communityGroup.findUnique({
    where: { id: input.groupId },
    select: { id: true, name: true, visibility: true, createdById: true, memberCount: true },
  })) as
    | { id: string; name: string; visibility: CommunityGroupVisibility; createdById: string; memberCount: number }
    | null;

  if (!group) {
    return { ok: false, status: 404, error: "No encontramos ese grupo.", code: "NOT_FOUND" };
  }
  if (group.visibility === "PRIVATE") {
    return {
      ok: false,
      status: 403,
      error: "Este grupo es por invitación. Escríbenos para entrar.",
      code: "GROUP_PRIVATE",
    };
  }

  const existing = await client.groupMembership.findUnique({
    where: { groupId_customerId: { groupId: input.groupId, customerId: input.customerId } },
    select: { id: true },
  });

  if (existing) {
    return { ok: true, data: { joined: true, alreadyMember: true, memberCount: group.memberCount } };
  }

  await client.groupMembership.create({
    data: { groupId: input.groupId, customerId: input.customerId, role: "MEMBER" },
  });
  const updated = await client.communityGroup.update({
    where: { id: input.groupId },
    data: { memberCount: { increment: 1 } },
    select: { memberCount: true },
  });

  await notify(client, {
    customerId: group.createdById,
    actorId: input.customerId,
    type: "GROUP_JOIN",
    groupId: input.groupId,
    body: `se unió a ${group.name}`,
  });

  return { ok: true, data: { joined: true, alreadyMember: false, memberCount: updated.memberCount } };
}

/** Saca a la clienta del grupo. Quien lo creó no puede irse. */
export async function leaveGroup(
  input: { groupId: string; customerId: string },
  db?: CommunityDb,
): Promise<GroupResult<{ joined: false; memberCount: number }>> {
  const client = resolveDb(db);
  const group = (await client.communityGroup.findUnique({
    where: { id: input.groupId },
    select: { id: true, createdById: true, memberCount: true },
  })) as { id: string; createdById: string; memberCount: number } | null;

  if (!group) {
    return { ok: false, status: 404, error: "No encontramos ese grupo.", code: "NOT_FOUND" };
  }
  if (group.createdById === input.customerId) {
    return {
      ok: false,
      status: 409,
      error: "Quien creó el grupo no puede salir: alguien tiene que moderarlo.",
      code: "OWNER_CANNOT_LEAVE",
    };
  }

  const removed = await client.groupMembership.deleteMany({
    where: { groupId: input.groupId, customerId: input.customerId },
  });
  if (removed.count === 0) {
    return { ok: true, data: { joined: false, memberCount: group.memberCount } };
  }

  const updated = await client.communityGroup.update({
    where: { id: input.groupId },
    data: { memberCount: { decrement: 1 } },
    select: { memberCount: true },
  });

  return { ok: true, data: { joined: false, memberCount: Math.max(0, updated.memberCount) } };
}

export interface CreateGroupInput {
  creatorId: string;
  name: string;
  description?: string;
  visibility?: CommunityGroupVisibility;
  slug?: string;
  coverUrl?: string | null;
}

/** Crea un grupo y deja a su creadora dentro como moderadora. */
export async function createGroup(
  input: CreateGroupInput,
  db?: CommunityDb,
): Promise<GroupResult<CommunityGroupDto>> {
  const client = resolveDb(db);
  const name = input.name?.trim() ?? "";
  if (name.length < 3) {
    return { ok: false, status: 400, error: "El nombre del grupo es demasiado corto.", code: "INVALID_NAME" };
  }
  if (name.length > GROUP_NAME_MAX) {
    return { ok: false, status: 400, error: `El nombre no puede pasar de ${GROUP_NAME_MAX} caracteres.`, code: "INVALID_NAME" };
  }

  const description = input.description?.trim() ?? "";
  if (description.length > GROUP_DESCRIPTION_MAX) {
    return {
      ok: false,
      status: 400,
      error: `La descripción no puede pasar de ${GROUP_DESCRIPTION_MAX} caracteres.`,
      code: "INVALID_DESCRIPTION",
    };
  }

  const slug = (input.slug?.trim() ? slugify(input.slug) : slugify(name)) || "";
  if (!isValidSlug(slug)) {
    return {
      ok: false,
      status: 400,
      error: "La dirección del grupo debe tener entre 3 y 48 letras, números o guiones.",
      code: "INVALID_SLUG",
    };
  }

  const taken = await client.communityGroup.findUnique({ where: { slug }, select: { id: true } });
  if (taken) {
    return { ok: false, status: 409, error: "Ya existe un grupo con esa dirección.", code: "SLUG_TAKEN" };
  }

  const created = (await client.communityGroup.create({
    data: {
      slug,
      name,
      description,
      coverUrl: input.coverUrl ?? null,
      visibility: input.visibility ?? "MEMBERS",
      createdById: input.creatorId,
      memberCount: 1,
      memberships: { create: { customerId: input.creatorId, role: "MODERATOR" } },
    },
    include: { memberships: { where: { customerId: input.creatorId }, select: { id: true } } },
  })) as GroupRow;

  return { ok: true, data: toGroupDto(created, input.creatorId) };
}
