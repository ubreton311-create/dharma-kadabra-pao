/**
 * GET/PATCH/DELETE /api/journal/[id] · Fase lógica PR C.
 *
 * Una entrada propia. Ajena o inexistente: el mismo 404 (`NOT_FOUND`) —
 * la existencia de entradas de otras personas no se revela jamás.
 * PATCH es el autosave de la editora.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { journalGate } from "../../../../lib/journal/access";
import {
  CONTENIDO_MAX,
  MOODS,
  PROMPT_MAX,
  TITULO_MAX,
  actualizarEntrada,
  borrarEntrada,
  obtenerEntrada,
} from "../../../../lib/journal/service";
import { failure, gateFailure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const parcheSchema = z.object({
  title: z.string().trim().max(TITULO_MAX).optional(),
  prompt: z.string().trim().max(PROMPT_MAX).optional(),
  content: z.string().trim().min(1, "El contenido no puede quedar vacío.").max(CONTENIDO_MAX).optional(),
  mood: z.enum([...MOODS, ""]).optional(),
  tags: z.union([z.array(z.string().max(80)).max(30), z.string().max(600)]).optional(),
});

const noExiste = () =>
  failure({ status: 404, error: "Esa entrada no existe.", code: "NOT_FOUND" });

export async function GET(_request: Request, context: Context) {
  const gate = await journalGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;
  try {
    const entry = await obtenerEntrada(gate.customerId, id);
    if (!entry) return noExiste();
    return NextResponse.json(entry);
  } catch (error) {
    console.error("[journal/:id] No se pudo leer la entrada:", error);
    return failure({ status: 500, error: "No pudimos leer esa entrada.", code: "READ_FAILED" });
  }
}

export async function PATCH(request: Request, context: Context) {
  const gate = await journalGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;

  const parsed = parcheSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Revisa lo que estás guardando.",
      code: "INVALID_INPUT",
    });
  }
  try {
    const resultado = await actualizarEntrada(gate.customerId, id, parsed.data);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[journal/:id] No se pudo guardar la entrada:", error);
    return failure({ status: 500, error: "No pudimos guardar los cambios.", code: "UPDATE_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const gate = await journalGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;
  try {
    const resultado = await borrarEntrada(gate.customerId, id);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[journal/:id] No se pudo borrar la entrada:", error);
    return failure({ status: 500, error: "No pudimos borrar esa entrada.", code: "DELETE_FAILED" });
  }
}
