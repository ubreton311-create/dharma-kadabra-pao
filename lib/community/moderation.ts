/**
 * Bloqueos y reportes · Fase 2 Comunidad 2027.
 *
 * Dos herramientas, dos objetivos:
 *
 * - **Bloquear** es personal e inmediato: el feed deja de mostrar a esa
 *   persona en ambas direcciones (ver `buildPostWhere` / `postViewDenial`).
 * - **Reportar** es colectivo: al tercer reporte abierto de personas distintas
 *   sobre el mismo contenido, este se oculta solo (`HIDDEN`) y su autora
 *   recibe un aviso. Nadie puede reportar su propio contenido y un reporte
 *   repetido no infla el conteo (la tabla tiene único por persona y objetivo).
 */
import { resolveDb, type CommunityDb } from "./db";
import { toAuthorDto } from "./feed";
import { notify } from "./notifications";
import {
  REPORT_AUTO_HIDE_THRESHOLD,
  type BlockedMemberDto,
  type CommunityReportReason,
  type CommunityReportTarget,
} from "./types";

export type ModerationFailure = { ok: false; status: 400 | 403 | 404 | 409; error: string; code?: string };
export type ModerationResult<T> = { ok: true; data: T } | ModerationFailure;

export interface ReportResult {
  recorded: boolean;
  duplicate: boolean;
  reports: number;
  hidden: boolean;
}

/** Bloquea a otra miembro. Idempotente: bloquear dos veces no falla. */
export async function blockMember(
  input: { blockerId: string; blockedId: string },
  db?: CommunityDb,
): Promise<ModerationResult<{ blocked: true }>> {
  const client = resolveDb(db);

  if (input.blockerId === input.blockedId) {
    return {
      ok: false,
      status: 400,
      error: "No puedes bloquearte a ti misma.",
      code: "CANNOT_BLOCK_SELF",
    };
  }

  const target = await client.customer.findUnique({
    where: { id: input.blockedId },
    select: { id: true },
  });
  if (!target) {
    return { ok: false, status: 404, error: "No encontramos a esa persona.", code: "NOT_FOUND" };
  }

  const existing = await client.userBlock.findUnique({
    where: { blockerId_blockedId: { blockerId: input.blockerId, blockedId: input.blockedId } },
    select: { id: true },
  });
  if (!existing) {
    await client.userBlock.create({
      data: { blockerId: input.blockerId, blockedId: input.blockedId },
    });
  }

  return { ok: true, data: { blocked: true } };
}

/** Quita el bloqueo (idempotente). */
export async function unblockMember(
  input: { blockerId: string; blockedId: string },
  db?: CommunityDb,
): Promise<ModerationResult<{ blocked: false }>> {
  const client = resolveDb(db);
  await client.userBlock.deleteMany({
    where: { blockerId: input.blockerId, blockedId: input.blockedId },
  });
  return { ok: true, data: { blocked: false } };
}

/** Personas que quien mira tiene bloqueadas, con su nombre visible. */
export async function listBlockedMembers(
  viewerId: string,
  db?: CommunityDb,
): Promise<BlockedMemberDto[]> {
  const client = resolveDb(db);
  const rows = await client.userBlock.findMany({
    where: { blockerId: viewerId },
    orderBy: { createdAt: "desc" },
    include: {
      blocked: {
        select: {
          id: true,
          name: true,
          memberProfile: { select: { displayName: true, avatarUrl: true, visibility: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    customerId: row.blockedId,
    displayName: toAuthorDto(row.blocked, viewerId).displayName,
    blockedAt: new Date(row.createdAt).toISOString(),
  }));
}

export interface ReportInput {
  reporterId: string;
  targetType: CommunityReportTarget;
  targetId: string;
  reason: CommunityReportReason;
  details?: string;
}

/**
 * Registra un reporte y, al llegar al umbral, oculta el contenido.
 *
 * Nota de diseño: el conteo incluye solo reportes `OPEN` de personas distintas
 * (la unicidad de la tabla lo garantiza), así que reportar lo mismo dos veces
 * no acelera el ocultado.
 */
export async function reportContent(
  input: ReportInput,
  db?: CommunityDb,
): Promise<ModerationResult<ReportResult>> {
  const client = resolveDb(db);
  const details = input.details?.trim().slice(0, 500) ?? "";

  const target = await resolveTarget(client, input);
  if (!target.ok) return target;
  if (target.data.authorId === input.reporterId) {
    return {
      ok: false,
      status: 400,
      error: "No puedes reportar tu propio contenido.",
      code: "CANNOT_REPORT_OWN",
    };
  }

  const existing = await client.contentReport.findUnique({
    where: {
      reporterId_targetType_targetId: {
        reporterId: input.reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
      },
    },
    select: { id: true },
  });

  if (existing) {
    const reports = await countOpenReports(client, input);
    return { ok: true, data: { recorded: false, duplicate: true, reports, hidden: target.data.hidden } };
  }

  await client.contentReport.create({
    data: {
      reporterId: input.reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details,
    },
  });

  const reports = await countOpenReports(client, input);

  if (reports < REPORT_AUTO_HIDE_THRESHOLD || target.data.hidden) {
    return { ok: true, data: { recorded: true, duplicate: false, reports, hidden: target.data.hidden } };
  }

  await hideTarget(client, input);
  await notify(client, {
    customerId: target.data.authorId,
    type: "MODERATION",
    postId: input.targetType === "POST" ? input.targetId : null,
    body: "Tu contenido quedó oculto mientras lo revisamos.",
  });

  return { ok: true, data: { recorded: true, duplicate: false, reports, hidden: true } };
}

async function countOpenReports(client: CommunityDb, input: ReportInput): Promise<number> {
  return client.contentReport.count({
    where: { targetType: input.targetType, targetId: input.targetId, status: "OPEN" },
  });
}

async function hideTarget(client: CommunityDb, input: ReportInput): Promise<void> {
  if (input.targetType === "POST") {
    await client.post.update({ where: { id: input.targetId }, data: { status: "HIDDEN" } });
    return;
  }
  if (input.targetType === "COMMENT") {
    await client.comment.update({ where: { id: input.targetId }, data: { status: "HIDDEN" } });
  }
}

interface TargetInfo {
  authorId: string;
  hidden: boolean;
}

async function resolveTarget(
  client: CommunityDb,
  input: ReportInput,
): Promise<{ ok: true; data: TargetInfo } | ModerationFailure> {
  if (input.targetType === "POST") {
    const post = (await client.post.findUnique({
      where: { id: input.targetId },
      select: { id: true, authorId: true, status: true },
    })) as { id: string; authorId: string; status: string } | null;
    if (!post) {
      return { ok: false, status: 404, error: "No encontramos esa publicación.", code: "NOT_FOUND" };
    }
    return { ok: true, data: { authorId: post.authorId, hidden: post.status === "HIDDEN" } };
  }

  if (input.targetType === "COMMENT") {
    const comment = (await client.comment.findUnique({
      where: { id: input.targetId },
      select: { id: true, authorId: true, status: true },
    })) as { id: string; authorId: string; status: string } | null;
    if (!comment) {
      return { ok: false, status: 404, error: "No encontramos ese comentario.", code: "NOT_FOUND" };
    }
    return { ok: true, data: { authorId: comment.authorId, hidden: comment.status === "HIDDEN" } };
  }

  const member = (await client.customer.findUnique({
    where: { id: input.targetId },
    select: { id: true },
  })) as { id: string } | null;
  if (!member) {
    return { ok: false, status: 404, error: "No encontramos a esa persona.", code: "NOT_FOUND" };
  }
  // Reportar a una persona nunca «oculta» su cuenta: eso lo decide una
  // moderadora humana desde el panel, no un contador.
  return { ok: true, data: { authorId: member.id, hidden: true } };
}
