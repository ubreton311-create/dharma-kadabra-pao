/**
 * POST|PATCH /api/holistica/match/conversaciones/[id]/acciones · PR 4.
 *
 * Acciones de bandeja y seguridad: `leer`, `archivar`, `restaurar`, `bloquear`
 * y `reportar`. Todas verifican participación + Match MUTUAL en el servidor.
 */
import { z } from "zod";
import { errorApi, gateHolistica, leerCuerpo, okApi } from "@/lib/holistica/http";
import { SIN_SESION, sesionMatch } from "@/lib/holistica/match-http";
import { cargarDbMensajeria } from "@/lib/holistica/mensajeria-servidor";
import {
  archivarConversacion,
  bloquearConversacion,
  marcarLeidos,
  MOTIVOS_REPORTE,
  reportarConversacion,
} from "@/lib/holistica/mensajeria";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const accionSchema = z.object({
  accion: z.enum(["leer", "archivar", "restaurar", "bloquear", "reportar"]),
  reportedCustomerId: z.string().trim().optional(),
  messageId: z.string().trim().optional(),
  reason: z.string().trim().optional(),
  details: z.string().trim().max(500).optional(),
});

const HTTP_ERROR: Record<string, number> = {
  SIN_MUTUAL: 403,
  NO_PARTICIPANTE: 403,
  BLOQUEADA: 409,
  ARCHIVADA: 409,
  NO_ENCONTRADA: 404,
  VALIDACION: 400,
};

async function ejecutar(request: Request, context: { params: Promise<{ id: string }> }) {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const { id } = await context.params;
  const datos = accionSchema.safeParse(await leerCuerpo(request));
  if (!datos.success) return errorApi(400, "Acción no válida.", "VALIDACION");
  const db = await cargarDbMensajeria();
  if (!db) return errorApi(503, "La mensajería consciente aún no está disponible.", "SIN_BASE");

  const a = datos.data;
  let res;
  switch (a.accion) {
    case "leer":
      res = await marcarLeidos(db, customerId, id);
      break;
    case "archivar":
      res = await archivarConversacion(db, customerId, id, true);
      break;
    case "restaurar":
      res = await archivarConversacion(db, customerId, id, false);
      break;
    case "bloquear":
      res = await bloquearConversacion(db, customerId, id);
      break;
    case "reportar": {
      if (!a.reason || !(MOTIVOS_REPORTE as readonly string[]).includes(a.reason)) {
        return errorApi(400, "Elige un motivo válido para reportar.", "VALIDACION");
      }
      res = await reportarConversacion(db, customerId, {
        reportedCustomerId: a.reportedCustomerId ?? "auto",
        conversationId: id,
        messageId: a.messageId ?? null,
        reason: a.reason,
        details: a.details,
      });
      break;
    }
  }
  if (!res.ok) return errorApi(HTTP_ERROR[res.code] ?? 503, res.error, res.code);
  return okApi({ ...res });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return ejecutar(request, context);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return ejecutar(request, context);
}
