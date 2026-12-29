/**
 * GET /api/community/feed · Fase 2 Comunidad 2027.
 *
 * Página del feed privado de la clienta. Requiere el flag
 * `FEATURE_DK_COMMUNITY`, sesión de `Customer` y `COMMUNITY_ACCESS`.
 * Nunca es público: no hay variante sin sesión ni caché compartida.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../lib/community/access";
import { listFeed } from "../../../../lib/community/feed";
import { failure, gateFailure, readFeedQuery } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { cursor, limit, group } = readFeedQuery(request);

  try {
    const page = await listFeed({
      viewerId: gate.customerId,
      cursor,
      limit,
      groupId: group,
    });
    return NextResponse.json(page, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/feed] No se pudo leer el feed:", error);
    return failure({
      status: 500,
      error: "No pudimos cargar el feed. Inténtalo de nuevo.",
      code: "FEED_UNAVAILABLE",
    });
  }
}
