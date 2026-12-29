/**
 * GET/POST /api/cozy/memory · memorias consentidas de Cozy (PR D).
 *
 * Listar y crear memorias propias. Exige flag de memoria + sesión +
 * capacidad COZY_MEMORY; el uso en el prompt además exige consentimiento
 * activo (lo comprueba el servicio).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { cozyMemoryGate } from "../../../../lib/cozy/access";
import { MEMORIA_MAX, crearMemoria, listarMemorias, obtenerConsentimiento } from "../../../../lib/cozy/service";
import { failure, gateFailure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const crearSchema = z.object({
  content: z.string().trim().min(1, "Escribe la memoria.").max(MEMORIA_MAX),
  source: z.enum(["explicit", "conversation"]).optional().default("explicit"),
  expiresAt: z.string().datetime({ offset: true }).nullish(),
});

export async function GET() {
  const gate = await cozyMemoryGate();
  if (!gate.ok) return gateFailure(gate);
  try {
    const [memorias, consentimiento] = await Promise.all([
      listarMemorias(gate.customerId),
      obtenerConsentimiento(gate.customerId),
    ]);
    return NextResponse.json({ memorias, consentimiento });
  } catch (error) {
    console.error("[cozy/memory] No se pudo listar:", error);
    return failure({ status: 500, error: "No pudimos leer tus memorias.", code: "LIST_FAILED" });
  }
}

export async function POST(request: Request) {
  const gate = await cozyMemoryGate();
  if (!gate.ok) return gateFailure(gate);
  const parsed = crearSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Escribe la memoria.",
      code: "INVALID_INPUT",
    });
  }
  try {
    const memoria = await crearMemoria(gate.customerId, {
      content: parsed.data.content,
      source: parsed.data.source,
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
    });
    if (!memoria.ok) return failure(memoria);
    return NextResponse.json(memoria.data, { status: 201 });
  } catch (error) {
    console.error("[cozy/memory] No se pudo guardar la memoria:", error);
    return failure({ status: 500, error: "No pudimos guardar la memoria.", code: "CREATE_FAILED" });
  }
}
