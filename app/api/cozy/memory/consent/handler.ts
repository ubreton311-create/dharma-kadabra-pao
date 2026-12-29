/**
 * GET/POST /api/cozy/memory/consent · consentimiento de memoria (PR D).
 *
 * GET: estado actual. POST {action: "activate"|"revoke"}: activar registra
 * `consentedAt`; revocar apaga el consentimiento y BORRA las memorias
 * guardadas (deja de usarse al instante).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { cozyMemoryGate } from "../../../../../lib/cozy/access";
import { activarMemoria, obtenerConsentimiento, revocarMemoria } from "../../../../../lib/cozy/service";
import { failure, gateFailure } from "../../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  action: z.enum(["activate", "revoke"]),
});

export async function GET() {
  const gate = await cozyMemoryGate();
  if (!gate.ok) return gateFailure(gate);
  try {
    const consentimiento = await obtenerConsentimiento(gate.customerId);
    return NextResponse.json({ consentimiento });
  } catch (error) {
    console.error("[cozy/memory/consent] No se pudo leer el consentimiento:", error);
    return failure({ status: 500, error: "No pudimos leer tu consentimiento.", code: "READ_FAILED" });
  }
}

export async function POST(request: Request) {
  const gate = await cozyMemoryGate();
  if (!gate.ok) return gateFailure(gate);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, error: "Acción no válida.", code: "INVALID_INPUT" });
  }
  try {
    const consentimiento =
      parsed.data.action === "activate"
        ? await activarMemoria(gate.customerId)
        : await revocarMemoria(gate.customerId);
    return NextResponse.json({ consentimiento });
  } catch (error) {
    console.error("[cozy/memory/consent] No se pudo guardar el consentimiento:", error);
    return failure({ status: 500, error: "No pudimos guardar tu decisión.", code: "CONSENT_FAILED" });
  }
}
