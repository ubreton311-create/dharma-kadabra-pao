/**
 * Invitaciones de un solo uso · Fase 2 Comunidad 2027 (Apéndice §3).
 *
 * Cada invitación está atada a **un correo** y vence a los 7 días. De la base
 * solo se guarda el hash SHA-256 del token: el valor en claro se devuelve una
 * única vez, al crearla, y el panel lo muestra en ese momento para copiarlo.
 * Así, quien lea la base no puede canjear invitaciones ajenas.
 *
 * Reglas de canje:
 * - El correo de la invitación debe coincidir con el de la sesión que canjea.
 * - Una invitación usada no se puede volver a usar (`usedAt` no nulo).
 * - Una invitación vencida no se puede canjear, aunque no se haya usado.
 */
import { createHash, randomBytes } from "node:crypto";
import { resolveDb, type CommunityDb } from "./db";
import type { CommunityInviteDto } from "./types";

/** Vigencia de la invitación, en días (§3). */
export const INVITE_TTL_DAYS = 7;

export type InviteFailure = {
  ok: false;
  status: 400 | 403 | 404 | 409;
  error: string;
  code: "INVALID_EMAIL" | "NOT_FOUND" | "EMAIL_MISMATCH" | "EXPIRED" | "ALREADY_USED";
};

export type InviteResult<T> = { ok: true; data: T } | InviteFailure;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export function normalizeEmail(raw: string | null | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

export function isValidEmail(raw: string | null | undefined): boolean {
  const email = normalizeEmail(raw);
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

/** Hash guardado en la base. Determinista y sin sal: el token ya es aleatorio. */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Token de 32 bytes en base64url (43 caracteres, sin signos raros en URL). */
export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

function toDto(row: {
  id: string;
  email: string;
  expiresAt: Date | string;
  usedAt?: Date | string | null;
  createdAt: Date | string;
}): CommunityInviteDto {
  return {
    id: row.id,
    email: row.email,
    expiresAt: new Date(row.expiresAt).toISOString(),
    usedAt: row.usedAt ? new Date(row.usedAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

export interface CreateInviteInput {
  email: string;
  /** Id del `User` del panel que la emite. */
  createdBy: string;
}

export interface CreateInviteDeps {
  now?: Date;
  token?: string;
}

/**
 * Crea la invitación. Devuelve el token en claro **una sola vez** junto con el
 * enlace listo para compartir; la base queda con el hash.
 */
export async function createInvite(
  input: CreateInviteInput,
  db?: CommunityDb,
  deps: CreateInviteDeps = {},
): Promise<InviteResult<{ invite: CommunityInviteDto; token: string; path: string }>> {
  const client = resolveDb(db);
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    return { ok: false, status: 400, error: "Escribe un correo válido.", code: "INVALID_EMAIL" };
  }

  const token = deps.token ?? generateInviteToken();
  const now = deps.now ?? new Date();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_DAYS * 86_400_000);

  const row = await client.communityInvite.create({
    data: {
      email,
      tokenHash: hashInviteToken(token),
      createdBy: input.createdBy,
      expiresAt,
    },
  });

  return {
    ok: true,
    data: {
      invite: toDto(row),
      token,
      path: `/mi-cuenta/comunidad/entrar?invitacion=${token}`,
    },
  };
}

export type InviteStatus = "VALID" | "EXPIRED" | "USED" | "EMAIL_MISMATCH" | "NOT_FOUND";

export interface InviteCheck {
  status: InviteStatus;
  invite: CommunityInviteDto | null;
}

/**
 * Comprueba una invitación sin consumirla (para pintar la pantalla antes de
 * aceptar). Nunca revela si el token existe cuando el correo no coincide.
 */
export async function checkInvite(
  input: { token: string; email?: string | null },
  db?: CommunityDb,
  deps: { now?: Date } = {},
): Promise<InviteCheck> {
  const client = resolveDb(db);
  const token = (input.token ?? "").trim();
  if (!token) return { status: "NOT_FOUND", invite: null };

  const row = (await client.communityInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
  })) as
    | { id: string; email: string; expiresAt: Date | string; usedAt?: Date | string | null; createdAt: Date | string }
    | null;
  if (!row) return { status: "NOT_FOUND", invite: null };

  const invite = toDto(row);
  if (row.usedAt) return { status: "USED", invite };
  const now = deps.now ?? new Date();
  if (new Date(row.expiresAt).getTime() <= now.getTime()) return { status: "EXPIRED", invite };

  const email = normalizeEmail(input.email);
  if (email && normalizeEmail(row.email) !== email) {
    return { status: "EMAIL_MISMATCH", invite: null };
  }
  return { status: "VALID", invite };
}

/**
 * Canjea la invitación: valida y marca `usedAt` en el mismo paso. Si el canje
 * falla, la invitación queda intacta (no se «quema» por un error de tecleo).
 */
export async function redeemInvite(
  input: { token: string; email: string },
  db?: CommunityDb,
  deps: { now?: Date } = {},
): Promise<InviteResult<{ invite: CommunityInviteDto; customerId?: string }>> {
  const client = resolveDb(db);
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    return { ok: false, status: 400, error: "Escribe un correo válido.", code: "INVALID_EMAIL" };
  }

  const check = await checkInvite({ token: input.token, email }, client, deps);
  if (check.status === "NOT_FOUND") {
    return { ok: false, status: 404, error: "Esa invitación no existe.", code: "NOT_FOUND" };
  }
  if (check.status === "EMAIL_MISMATCH") {
    return {
      ok: false,
      status: 403,
      error: "Esta invitación es para otro correo. Entra con la cuenta invitada.",
      code: "EMAIL_MISMATCH",
    };
  }
  if (check.status === "EXPIRED") {
    return {
      ok: false,
      status: 409,
      error: `La invitación venció (dura ${INVITE_TTL_DAYS} días). Pide una nueva.`,
      code: "EXPIRED",
    };
  }
  if (check.status === "USED") {
    return {
      ok: false,
      status: 409,
      error: "Esta invitación ya se usó. Cada enlace sirve una sola vez.",
      code: "ALREADY_USED",
    };
  }

  const now = deps.now ?? new Date();
  const updated = await client.communityInvite.update({
    where: { tokenHash: hashInviteToken((input.token ?? "").trim()) },
    data: { usedAt: now },
  });

  return { ok: true, data: { invite: toDto(updated) } };
}

/** Invitaciones emitidas, más recientes primero (panel administrativo). */
export async function listInvites(
  options: { limit?: number } = {},
  db?: CommunityDb,
): Promise<CommunityInviteDto[]> {
  const client = resolveDb(db);
  const rows = (await client.communityInvite.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(options.limit ?? 25, 1), 100),
  })) as Array<{
    id: string;
    email: string;
    expiresAt: Date | string;
    usedAt?: Date | string | null;
    createdAt: Date | string;
  }>;
  return rows.map(toDto);
}
