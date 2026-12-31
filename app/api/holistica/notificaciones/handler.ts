/**
 * GET|PATCH /api/holistica/notificaciones · avisos de la Red Holística (PR 4).
 *
 * Solo la clienta autenticada lee y marca sus propios `HolisticNotification`.
 * Nunca toca `CommunityNotification` ni el digest del feed.
 */
import { errorApi, gateHolistica, leerCuerpo, okApi } from "@/lib/holistica/http";
import { SIN_SESION, sesionMatch } from "@/lib/holistica/match-http";
import { cargarDbNotificaciones } from "@/lib/holistica/mensajeria-servidor";
import {
  contarNoLeidasHolisticas,
  listarNotificacionesHolisticas,
  marcarNotificacionesHolisticas,
} from "@/lib/holistica/notifications";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const db = await cargarDbNotificaciones();
  if (!db) return errorApi(503, "Los avisos de la red aún no están disponibles.", "SIN_BASE");
  const [notificaciones, noLeidas] = await Promise.all([
    listarNotificacionesHolisticas(db, customerId),
    contarNoLeidasHolisticas(db, customerId),
  ]);
  return okApi({ ok: true, notificaciones, noLeidas });
}

export async function PATCH(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const db = await cargarDbNotificaciones();
  if (!db) return errorApi(503, "Los avisos de la red aún no están disponibles.", "SIN_BASE");
  const cuerpo = (await leerCuerpo(request)) as { id?: unknown } | null;
  const id = typeof cuerpo?.id === "string" && cuerpo.id ? cuerpo.id : undefined;
  const marcados = await marcarNotificacionesHolisticas(db, customerId, id);
  return okApi({ ok: true, marcados });
}
