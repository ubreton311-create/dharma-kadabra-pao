/**
 * GET/PATCH /api/community/notifications · Fase 2 Comunidad 2027.
 *
 * Campanita del feed: avisos de comentarios, reacciones, uniones a grupos y
 * moderación. `PATCH` marca como leídos todos los avisos (o los `ids` que
 * lleguen).
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../lib/community/access";
import { failure, gateFailure, readJson } from "../../../../lib/community/http";
import { listNotifications, markNotificationsRead } from "../../../../lib/community/notifications";
import { notificationsPatchSchema } from "../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const url = new URL(request.url);
  const onlyUnread = url.searchParams.get("unread") === "1";

  try {
    const result = await listNotifications(gate.customerId, { onlyUnread });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/notifications] No se pudieron leer:", error);
    return failure({ status: 500, error: "No pudimos cargar tus avisos.", code: "NOTIFICATIONS_UNAVAILABLE" });
  }
}

export async function PATCH(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const parsed = notificationsPatchSchema.safeParse((await readJson(request)) ?? {});
  if (!parsed.success) return failure({ status: 400, error: "Revisa los avisos seleccionados.", code: "INVALID" });

  try {
    const result = await markNotificationsRead(gate.customerId, parsed.data.ids);
    return NextResponse.json({ updated: result.updated });
  } catch (error) {
    console.error("[community/notifications] No se pudieron marcar como leídos:", error);
    return failure({ status: 500, error: "No pudimos marcar los avisos.", code: "NOTIFICATIONS_FAILED" });
  }
}
