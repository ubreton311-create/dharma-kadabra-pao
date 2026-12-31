/**
 * GET/PUT /api/cozy/preferences · personalidad de Cozy (PR 7A).
 *
 * Tono, concisión, idioma y follow-ups (opt-in, apagado por defecto). Sin fila
 * guardada, GET devuelve los valores por defecto: el comportamiento previo.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { cozySessionGate } from "../../../../lib/cozy/access";
import { guardarPreferencia, obtenerPreferencia } from "../../../../lib/cozy/service";
import { COZY_CONCISENESS, COZY_LANGUAGES, COZY_TONES } from "../../../../lib/cozy/preferences";
import { failure, gateFailure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z
  .object({
    tone: z.enum(COZY_TONES).optional(),
    conciseness: z.enum(COZY_CONCISENESS).optional(),
    language: z.enum(COZY_LANGUAGES).optional(),
    followupEnabled: z.boolean().optional(),
  })
  .strict();

export async function GET() {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  try {
    const preferencia = await obtenerPreferencia(gate.customerId);
    return NextResponse.json({ preferencia });
  } catch (error) {
    console.error("[cozy/preferences] No se pudo leer:", error);
    return failure({ status: 500, error: "No pudimos leer tus preferencias.", code: "READ_FAILED" });
  }
}

export async function PUT(request: Request) {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, error: "Preferencia no válida.", code: "INVALID_INPUT" });
  }
  try {
    const preferencia = await guardarPreferencia(gate.customerId, parsed.data);
    return NextResponse.json({ preferencia });
  } catch (error) {
    console.error("[cozy/preferences] No se pudo guardar:", error);
    return failure({ status: 500, error: "No pudimos guardar tus preferencias.", code: "SAVE_FAILED" });
  }
}
