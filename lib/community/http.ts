/**
 * Utilidades HTTP de los `handler.ts` · Fase 2 Comunidad 2027.
 *
 * Todo pasa por `NextResponse.json` (nada más), así los tests pueden sustituir
 * `next/server` con un doble mínimo igual que en `tests/member-profile.test.mjs`.
 */
import { NextResponse } from "next/server";
import type { CommunityGate } from "./access";

export interface FailureShape {
  status: number;
  error: string;
  code?: string;
}

/** Error de negocio → respuesta JSON uniforme `{ error, code }`. */
export function failure(fail: FailureShape): NextResponse {
  return NextResponse.json({ error: fail.error, code: fail.code ?? null }, { status: fail.status });
}

/** Respuesta de la guardia (`communityGate`) sin ejecutar nada más. */
export function gateFailure(gate: Extract<CommunityGate, { ok: false }>): NextResponse {
  return NextResponse.json({ error: gate.error, code: gate.code }, { status: gate.status });
}

/** Lee `limit`/`cursor`/`group` de la query sin confiar en el cliente. */
export function readFeedQuery(request: Request): {
  cursor: string | null;
  limit: number | null;
  group: string | null;
  author: string | null;
} {
  const url = new URL(request.url);
  const limitRaw = url.searchParams.get("limit");
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : null;
  return {
    cursor: url.searchParams.get("cursor"),
    limit: Number.isFinite(limit) ? limit : null,
    group: url.searchParams.get("group"),
    author: url.searchParams.get("author"),
  };
}

/** Cuerpo JSON tolerante: `null` si no es JSON válido. */
export async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}

/** Primer mensaje de error de un `safeParse` fallido. */
export function firstIssue(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? "Revisa los datos enviados.";
}
