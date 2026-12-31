/**
 * POST /api/cozy/conversations/[id]/messages · enviar un mensaje (PR D + PR 3).
 *
 * Persiste el mensaje, arma el prompt (sistema + memoria autorizada si el
 * consentimiento está vigente + contexto REAL de la red presencial + historial
 * acotado) y llama al proveedor (DeepSeek → OpenAI). Sin proveedor disponible
 * guarda el aviso honesto de degradación y responde `degradado: true` — nunca
 * inventa una respuesta. La memoria sigue opt-in y apagada por defecto.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  COZY_MEMORY_ENTITLEMENT,
  cozyMemoryEnabled,
  cozyRagEnabled,
  cozySessionGate,
} from "../../../../../../lib/cozy/access";
import { MENSAJE_MAX, enviarMensaje, memoriasParaPrompt, obtenerPreferencia } from "../../../../../../lib/cozy/service";
import { resolverProveedor } from "../../../../../../lib/cozy/provider";
import { canAccess } from "../../../../../../lib/entitlements";
import { failure, gateFailure } from "../../../../../../lib/community/http";
import { cargarDbSugerencias } from "../../../../../../lib/holistica/match-servidor";
import {
  bloqueContextoCozy,
  buscarSugerenciasReales,
  cargaDesdeTexto,
} from "../../../../../../lib/holistica/sugerencias";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const schema = z.object({
  content: z.string().trim().min(1, "Escribe tu mensaje.").max(MENSAJE_MAX),
});

/**
 * Ciudad de la clienta según SU perfil holístico (opt-in); jamás se lee el
 * perfil de otra persona. Sin perfil, no se filtra por ciudad.
 */
async function ciudadDe(clientaId: string): Promise<string> {
  try {
    const db = (await cargarDbSugerencias()) as unknown as {
      holisticMatchProfile?: { findFirst(args: Record<string, unknown>): Promise<{ city?: string | null } | null> };
    } | null;
    const fila = await db?.holisticMatchProfile?.findFirst({ where: { customerId: clientaId } });
    return fila?.city ?? "";
  } catch {
    return "";
  }
}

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
    /* PR 3: antes de sugerir círculos/casas/experiencias se consulta la base. */
    const ciudad = await ciudadDe(gate.customerId);
    const red = await buscarSugerenciasReales(await cargarDbSugerencias(), {
      carga: cargaDesdeTexto(parsed.data.content),
      ciudad,
      limite: 3,
    });
    const contextoRed = bloqueContextoCozy(red.sugerencias, red.ciudad);
    const provider = resolverProveedor();
    /* PR 7A: personalidad propia; sin fila = prompt histórico (por defecto). */
    const preferencia = await obtenerPreferencia(gate.customerId).catch(() => null);
    const resultado = await enviarMensaje({
      customerId: gate.customerId,
      conversationId: id,
      content: parsed.data.content,
      provider,
      memorias,
      ragEnabled: cozyRagEnabled(),
      contextoRed,
      preferencia,
      memoriaUsada: memorias.length > 0,
      ciudad,
    });
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: 201 });
  } catch (error) {
    console.error("[cozy/conversations/:id/messages] Error al enviar:", error);
    return failure({ status: 500, error: "No pudimos enviar tu mensaje.", code: "SEND_FAILED" });
  }
}
