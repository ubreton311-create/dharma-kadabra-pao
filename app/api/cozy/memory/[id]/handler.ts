/**
 * PATCH/DELETE /api/cozy/memory/[id] · memorias consentidas (PR D).
 * Alcance por dueña: lo ajeno es el mismo 404 que lo inexistente.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { cozyMemoryGate } from "../../../../../lib/cozy/access";
import { MEMORIA_MAX, borrarMemoria, editarMemoria } from "../../../../../lib/cozy/service";
import { failure, gateFailure } from "../../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const parcheSchema = z.object({
  content: z.string().trim().min(1).max(MEMORIA_MAX).optional(),
  active: z.boolean().optional(),
  expiresAt: z.string().datetime({ offset: true }).nullish(),
});

export async function PATCH(request: Request, context: Context) {
  const gate = await cozyMemoryGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;

  const parsed = parcheSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, error: "Revisa los datos enviados.", code: "INVALID_INPUT" });
  }
  try {
    const { expiresAt, ...resto } = parsed.data;
    const resultado = await editarMemoria(gate.customerId, id, {
      ...resto,
      ...(expiresAt !== undefined ? { expiresAt: expiresAt ? new Date(expiresAt) : null } : {}),
    });
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[cozy/memory/:id] No se pudo editar:", error);
    return failure({ status: 500, error: "No pudimos guardar los cambios.", code: "UPDATE_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const gate = await cozyMemoryGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;
  try {
    const resultado = await borrarMemoria(gate.customerId, id);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[cozy/memory/:id] No se pudo borrar:", error);
    return failure({ status: 500, error: "No pudimos borrar esa memoria.", code: "DELETE_FAILED" });
  }
}
