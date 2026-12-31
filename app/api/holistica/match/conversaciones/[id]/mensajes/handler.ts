/**
 * GET|POST /api/holistica/match/conversaciones/[id]/mensajes · PR 4.
 *
 * GET pagina el historial publicado (`?cursor=&take=`). POST valida MUTUAL,
 * ritmo y filtro previo de PII/amenazas antes de guardar y notificar.
 */
import { z } from "zod";
import { errorApi, gateHolistica, leerCuerpo, okApi } from "@/lib/holistica/http";
import { SIN_SESION, sesionMatch } from "@/lib/holistica/match-http";
import { cargarDbMensajeria } from "@/lib/holistica/mensajeria-servidor";
import {
  enviarMensaje,
  listarMensajes,
  MENSAJE_MAX_CARACTERES,
} from "@/lib/holistica/mensajeria";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const enviarSchema = z.object({
  body: z.string().trim().min(1, "Escribe un mensaje.").max(MENSAJE_MAX_CARACTERES, `Máximo ${MENSAJE_MAX_CARACTERES} caracteres.`),
});

const HTTP_ERROR: Record<string, number> = {
  SIN_MUTUAL: 403,
  NO_PARTICIPANTE: 403,
  BLOQUEADA: 409,
  ARCHIVADA: 409,
  NO_ENCONTRADA: 404,
  LIMITE: 429,
  VALIDACION: 400,
};

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const { id } = await context.params;
  const db = await cargarDbMensajeria();
  if (!db) return errorApi(503, "La mensajería consciente aún no está disponible.", "SIN_BASE");
  const url = new URL(request.url);
  const take = Number(url.searchParams.get("take") ?? 30);
  const res = await listarMensajes(db, customerId, id, {
    cursor: url.searchParams.get("cursor"),
    take: Number.isFinite(take) ? take : 30,
  });
  if (!res.ok) return errorApi(HTTP_ERROR[res.code] ?? 503, res.error, res.code);
  return okApi({ ok: true, mensajes: res.mensajes, nextCursor: res.nextCursor });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const { id } = await context.params;
  const datos = enviarSchema.safeParse(await leerCuerpo(request));
  if (!datos.success) return errorApi(400, datos.error.issues[0]?.message ?? "Revisa el mensaje.", "VALIDACION");
  const db = await cargarDbMensajeria();
  if (!db) return errorApi(503, "La mensajería consciente aún no está disponible.", "SIN_BASE");
  const res = await enviarMensaje(db, customerId, id, datos.data.body);
  if (!res.ok) return errorApi(HTTP_ERROR[res.code] ?? 503, res.error, res.code);
  return okApi({ ok: true, mensaje: res.mensaje }, 201);
}
