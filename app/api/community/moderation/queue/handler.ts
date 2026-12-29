/**
 * GET /api/community/moderation/queue · Fase 2 Comunidad 2027.
 *
 * Cola de moderación: contenido en revisión, oculto y apelaciones abiertas.
 * La ven las moderadoras de la comunidad (permiso acotado) y el equipo ADMIN.
 * Nunca incluye la identidad de quien reportó.
 */
import { NextResponse } from "next/server";
import { requireModerator } from "../../../../../lib/community/authorization";
import { failure } from "../../../../../lib/community/http";
import { listModerationQueue } from "../../../../../lib/community/moderation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireModerator();
  if (!auth.ok) return auth.response;

  const limitRaw = new URL(request.url).searchParams.get("limit");
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 20;

  try {
    const items = await listModerationQueue({ limit: Number.isFinite(limit) ? limit : 20 });
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/moderation] No se pudo leer la cola:", error);
    return failure({
      status: 500,
      error: "No pudimos cargar la cola de moderación.",
      code: "QUEUE_UNAVAILABLE",
    });
  }
}
