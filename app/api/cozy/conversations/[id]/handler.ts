/**
 * GET/PATCH/DELETE /api/cozy/conversations/[id] · Cozy de miembro (PR D).
 *
 * Detalle con mensajes, renombrar/archivar y borrar. Todo con alcance de
 * la dueña: lo ajeno es el mismo 404 que lo inexistente.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { cozySessionGate } from "../../../../../lib/cozy/access";
import {
  TITULO_MAX,
  archivarConversacion,
  borrarConversacion,
  obtenerConversacion,
  renombrarConversacion,
} from "../../../../../lib/cozy/service";
import { failure, gateFailure } from "../../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const parcheSchema = z.object({
  title: z.string().trim().min(1).max(TITULO_MAX).optional(),
  archived: z.boolean().optional(),
});

export async function GET(_request: Request, context: Context) {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;
  try {
    const resultado = await obtenerConversacion(gate.customerId, id);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[cozy/conversations/:id] No se pudo leer:", error);
    return failure({ status: 500, error: "No pudimos abrir esa conversación.", code: "READ_FAILED" });
  }
}

export async function PATCH(request: Request, context: Context) {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;

  const parsed = parcheSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, error: "Revisa los datos enviados.", code: "INVALID_INPUT" });
  }
  try {
    if (parsed.data.title !== undefined) {
      const resultado = await renombrarConversacion(gate.customerId, id, parsed.data.title);
      if (!resultado.ok) return failure(resultado);
      return NextResponse.json(resultado.data);
    }
    if (parsed.data.archived !== undefined) {
      const resultado = await archivarConversacion(gate.customerId, id, parsed.data.archived);
      if (!resultado.ok) return failure(resultado);
      return NextResponse.json(resultado.data);
    }
    return failure({ status: 400, error: "Nada que actualizar.", code: "INVALID_INPUT" });
  } catch (error) {
    console.error("[cozy/conversations/:id] No se pudo actualizar:", error);
    return failure({ status: 500, error: "No pudimos guardar los cambios.", code: "UPDATE_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;
  try {
    const resultado = await borrarConversacion(gate.customerId, id);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[cozy/conversations/:id] No se pudo borrar:", error);
    return failure({ status: 500, error: "No pudimos borrar esa conversación.", code: "DELETE_FAILED" });
  }
}
