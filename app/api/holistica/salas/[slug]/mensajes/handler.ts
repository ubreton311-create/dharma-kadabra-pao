/**
 * GET|POST /api/holistica/salas/[slug]/mensajes · chat de sala · PR 6.
 *
 * GET pagina el historial visible (`?cursor=&take=`). POST valida visibilidad,
 * ritmo (8/min, 40/h) y el filtro previo de PII/amenazas antes de guardar:
 * si detecta riesgo alto el mensaje queda `HIDDEN` y **no se notifica a
 * nadie**; las señales blandas quedan `PENDING` solo para su autora.
 */
import { z } from "zod";
import { communityGate } from "../../../../../../lib/community/access";
import { errorApi, gateHolistica, leerCuerpo, okApi } from "../../../../../../lib/holistica/http";
import { cargarDbSalas, contextoDeSala } from "../../../../../../lib/holistica/salas-servidor";
import {
  enviarMensajeSala,
  listarMensajesSala,
  MENSAJE_MAX_CARACTERES,
  PAGINA_MENSAJES_SALA,
} from "../../../../../../lib/holistica/salas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const enviarSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Escribe un mensaje.")
    .max(MENSAJE_MAX_CARACTERES, `Máximo ${MENSAJE_MAX_CARACTERES} caracteres.`),
});

const HTTP_ERROR: Record<string, number> = {
  SIN_ACCESO: 403,
  ARCHIVADA: 409,
  NO_ENCONTRADA: 404,
  LIMITE: 429,
  VALIDACION: 400,
};

async function puerta() {
  const gate = gateHolistica();
  if (gate) return { gate };
  const acceso = await communityGate();
  if (!acceso.ok) return { gate: errorApi(acceso.status, acceso.error, acceso.code) };
  return { customerId: acceso.customerId };
}

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { gate, customerId } = await puerta();
  if (gate) return gate;
  const { slug } = await context.params;
  const db = await cargarDbSalas();
  if (!db) return errorApi(503, "Las salas aún no están disponibles.", "SIN_BASE");
  const ctx = await contextoDeSala(db, customerId!);
  const url = new URL(request.url);
  const take = Number(url.searchParams.get("take") ?? PAGINA_MENSAJES_SALA);
  const res = await listarMensajesSala(db, ctx, slug, {
    cursor: url.searchParams.get("cursor"),
    take: Number.isFinite(take) ? take : PAGINA_MENSAJES_SALA,
  });
  if (!res.ok) return errorApi(HTTP_ERROR[res.code] ?? 503, res.error, res.code);
  return okApi({ ok: true, sala: res.sala, mensajes: res.mensajes, nextCursor: res.nextCursor });
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { gate, customerId } = await puerta();
  if (gate) return gate;
  const { slug } = await context.params;
  const datos = enviarSchema.safeParse(await leerCuerpo(request));
  if (!datos.success) {
    return errorApi(400, datos.error.issues[0]?.message ?? "Revisa el mensaje.", "VALIDACION");
  }
  const db = await cargarDbSalas();
  if (!db) return errorApi(503, "Las salas aún no están disponibles.", "SIN_BASE");
  const ctx = await contextoDeSala(db, customerId!);
  const res = await enviarMensajeSala(db, ctx, slug, datos.data.body);
  if (!res.ok) return errorApi(HTTP_ERROR[res.code] ?? 503, res.error, res.code);
  return okApi({ ok: true, mensaje: res.mensaje }, 201);
}
