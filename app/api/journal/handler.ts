/**
 * GET/POST/DELETE /api/journal · Fase lógica PR C.
 *
 * La colección completa de la dueña: listar (resumen con contenido),
 * crear y borrar todo. Todo pasa por `journalGate` (flag + sesión +
 * JOURNAL_PRIVATE) y todo se filtra por `customerId` en el servicio.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { journalGate } from "../../../lib/journal/access";
import {
  CONTENIDO_MAX,
  MOODS,
  PROMPT_MAX,
  TITULO_MAX,
  borrarTodas,
  crearEntrada,
  listarEntradas,
} from "../../../lib/journal/service";
import { failure, gateFailure } from "../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const crearSchema = z.object({
  title: z.string().trim().max(TITULO_MAX).optional().default(""),
  prompt: z.string().trim().max(PROMPT_MAX).optional().default(""),
  content: z.string().trim().min(1, "Escribe algo primero.").max(CONTENIDO_MAX),
  mood: z.enum([...MOODS, ""]).optional().default(""),
  tags: z.union([z.array(z.string().max(80)).max(30), z.string().max(600)]).optional(),
});

export async function GET() {
  const gate = await journalGate();
  if (!gate.ok) return gateFailure(gate);
  try {
    const entries = await listarEntradas(gate.customerId);
    return NextResponse.json({ entries });
  } catch (error) {
    console.error("[journal] No se pudo leer la bitácora:", error);
    return failure({ status: 500, error: "No pudimos abrir tu bitácora.", code: "LIST_FAILED" });
  }
}

export async function POST(request: Request) {
  const gate = await journalGate();
  if (!gate.ok) return gateFailure(gate);

  const parsed = crearSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Revisa tu entrada.",
      code: "INVALID_INPUT",
    });
  }
  try {
    const entry = await crearEntrada(gate.customerId, parsed.data);
    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    console.error("[journal] No se pudo guardar la entrada:", error);
    return failure({ status: 500, error: "No pudimos guardar tu entrada.", code: "CREATE_FAILED" });
  }
}

/** Borra TODAS las entradas propias (la UI lo confirma antes). */
export async function DELETE() {
  const gate = await journalGate();
  if (!gate.ok) return gateFailure(gate);
  try {
    const resultado = await borrarTodas(gate.customerId);
    return NextResponse.json(resultado);
  } catch (error) {
    console.error("[journal] No se pudo vaciar la bitácora:", error);
    return failure({ status: 500, error: "No pudimos vaciar tu bitácora.", code: "DELETE_FAILED" });
  }
}
