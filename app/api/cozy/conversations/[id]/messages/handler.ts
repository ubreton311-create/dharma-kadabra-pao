/**
 * POST /api/cozy/conversations/[id]/messages · enviar un mensaje (PR D).
 *
 * Persiste el mensaje, arma el prompt (sistema + memoria autorizada si el
 * consentimiento está vigente + historial acotado) y llama al proveedor
 * (DeepSeek → OpenAI). Sin proveedor disponible guarda el aviso honesto
 * de degradación y responde `degradado: true` — nunca inventa una
 * respuesta.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  COZY_MEMORY_ENTITLEMENT,
  cozyMemoryEnabled,
  cozyRagEnabled,
  cozySessionGate,
} from "../../../../../../lib/cozy/access";
import { MENSAJE_MAX, enviarMensaje, memoriasParaPrompt } from "../../../../../../lib/cozy/service";
import { resolverProveedor } from "../../../../../../lib/cozy/provider";
import { canAccess } from "../../../../../../lib/entitlements";
import { failure, gateFailure } from "../../../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const schema = z.object({
  content: z.string().trim().min(1, "Escribe tu mensaje.").max(MENSAJE_MAX),
});

export async function POST(request: Request, context: Context) {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  const { id } = await context.params;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Escribe tu mensaje.",
      code: "INVALID_INPUT",
    });
  }

  try {
    const memorias = cozyMemoryEnabled()
      ? await canAccess(gate.customerId, COZY_MEMORY_ENTITLEMENT).catch(() => false)
        ? await memoriasParaPrompt(gate.customerId).catch(() => [])
        : []
      : [];
    const provider = resolverProveedor();
    const resultado = await enviarMensaje({
      customerId: gate.customerId,
      conversationId: id,
      content: parsed.data.content,
      provider,
      memorias,
      ragEnabled: cozyRagEnabled(),
    });
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: 201 });
  } catch (error) {
    console.error("[cozy/conversations/:id/messages] Error al enviar:", error);
    return failure({ status: 500, error: "No pudimos enviar tu mensaje.", code: "SEND_FAILED" });
  }
}
