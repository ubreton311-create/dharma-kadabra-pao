/**
 * GET|PATCH /api/holistica/admin/seguridad · Conversaciones / Seguridad PR 4.
 *
 * Guardia `authorize("holisticaAdmin", método)` (ADMIN/ENGINEER): lista
 * reportes, bloqueos y conversaciones activas sin exponer mensajes privados.
 */
import { errorApi, gateHolistica, leerCuerpo, okApi } from "@/lib/holistica/http";
import { authorize } from "@/lib/rbac";
import { cargarDbMensajeria } from "@/lib/holistica/mensajeria-servidor";
import {
  listarReportesSeguridad,
  resolverReporteSeguridad,
  type MensajeriaDb,
} from "@/lib/holistica/mensajeria";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const auth = await authorize("holisticaAdmin", "GET");
  if (!auth.ok) return auth.response;
  const db = await cargarDbMensajeria();
  if (!db) return errorApi(503, "La base de mensajería aún no está disponible.", "SIN_BASE");
  const [reportes, bloqueadas, activas, mensajes, notificacionesTotal, notificacionesSinLeer] = await Promise.all([
    listarReportesSeguridad(db),
    (db.matchConversation as MensajeriaDb["matchConversation"]).findMany?.({ where: { status: "BLOCKED" }, take: 100 }).catch(() => []) ?? Promise.resolve([]),
    (db.matchConversation as MensajeriaDb["matchConversation"]).findMany?.({ where: { status: "ACTIVE" }, take: 100 }).catch(() => []) ?? Promise.resolve([]),
    db.matchMessage.count?.({ where: { status: "PUBLISHED" } }).catch(() => 0) ?? Promise.resolve(0),
    /* PR 5: contador operativo de HolisticNotification (solo agregados). */
    db.holisticNotification?.count?.({}).catch(() => 0) ?? Promise.resolve(0),
    db.holisticNotification?.count?.({ where: { readAt: null } }).catch(() => 0) ?? Promise.resolve(0),
  ]);
  return okApi({
    ok: true,
    reportes,
    bloqueadas: bloqueadas.length,
    activas: activas.length,
    mensajesPublicados: mensajes,
    notificacionesTotal,
    notificacionesSinLeer,
  });
}

export async function PATCH(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const auth = await authorize("holisticaAdmin", "PATCH");
  if (!auth.ok) return auth.response;
  const cuerpo = (await leerCuerpo(request)) as { id?: unknown; status?: unknown } | null;
  const id = typeof cuerpo?.id === "string" ? cuerpo.id : "";
  const status = cuerpo?.status === "RESOLVED" || cuerpo?.status === "DISMISSED" ? cuerpo.status : null;
  if (!id || !status) return errorApi(400, "Reporte o estado no válido.", "VALIDACION");
  const db = await cargarDbMensajeria();
  if (!db) return errorApi(503, "La base de mensajería aún no está disponible.", "SIN_BASE");
  const ok = await resolverReporteSeguridad(db, id, status);
  return ok ? okApi({ ok: true }) : errorApi(404, "No encontramos ese reporte.", "NO_ENCONTRADO");
}
