/**
 * GET|POST /api/holistica/match/conversaciones · bandeja y apertura PR 4.
 *
 * `POST` abre la conversación solo desde un `MatchInterest` en `MUTUAL` (el
 * cliente envía `toProfileId` + `intention`; el servidor resuelve la clienta
 * detrás del perfil y valida reciprocidad antes de crear nada).
 */
import { z } from "zod";
import { errorApi, gateHolistica, leerCuerpo, okApi } from "@/lib/holistica/http";
import { SIN_SESION, sesionMatch } from "@/lib/holistica/match-http";
import { cargarDbMensajeria } from "@/lib/holistica/mensajeria-servidor";
import { abrirConversacion, listarConversaciones, listarMensajes } from "@/lib/holistica/mensajeria";
import { ORDEN_INTENCIONES } from "@/components/red-holistica/landing-data";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const abrirSchema = z.object({
  toProfileId: z.string().trim().min(2),
  intention: z.enum(ORDEN_INTENCIONES),
});

const HTTP_ERROR: Record<string, number> = {
  SIN_MUTUAL: 403,
  NO_PARTICIPANTE: 403,
  BLOQUEADA: 409,
  ARCHIVADA: 409,
  NO_ENCONTRADA: 404,
  VALIDACION: 400,
};

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const db = await cargarDbMensajeria();
  if (!db) return errorApi(503, "La mensajería consciente aún no está disponible.", "SIN_BASE");
  const conversaciones = await listarConversaciones(db, customerId);
  return okApi({ ok: true, conversaciones });
}

export async function POST(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const datos = abrirSchema.safeParse(await leerCuerpo(request));
  if (!datos.success) return errorApi(400, "Revisa el perfil y la intención.", "VALIDACION");
  const db = await cargarDbMensajeria();
  if (!db) return errorApi(503, "La mensajería consciente aún no está disponible.", "SIN_BASE");

  const perfil = await db.holisticMatchProfile?.findMany({
    where: { id: datos.data.toProfileId },
    take: 1,
  }).catch(() => []);
  const otro = perfil?.[0];
  if (!otro || otro.customerId === customerId) {
    return errorApi(404, "No encontramos ese perfil.", "NO_ENCONTRADA");
  }
  const res = await abrirConversacion(db, customerId, otro.customerId, datos.data.intention);
  if (!res.ok) return errorApi(HTTP_ERROR[res.code] ?? 503, res.error, res.code);
  const historial = await listarMensajes(db, customerId, res.conversacion.id);
  return okApi(
    {
      ok: true,
      conversacionId: res.conversacion.id,
      creada: res.creada,
      mensajes: historial.ok ? historial.mensajes : [],
      nextCursor: historial.ok ? historial.nextCursor : null,
    },
    res.creada ? 201 : 200,
  );
}
