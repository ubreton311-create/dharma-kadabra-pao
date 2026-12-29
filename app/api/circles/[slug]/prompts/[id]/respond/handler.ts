/**
 * POST /api/circles/[slug]/prompts/[id]/respond · responder una consigna.
 *
 * La respuesta es privada del círculo: solo la ven las participantes y
 * nunca sale al feed general ni a Cozy. Exige sesión + membresía y ser
 * participante; sin participación responde el mismo 404 que una consigna
 * inexistente. Responder de nuevo actualiza tu propia respuesta.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { circlesMemberGate } from "../../../../../../../lib/circles/access";
import { RESPUESTA_MAX, responderPrompt } from "../../../../../../../lib/circles/service";
import { failure, gateFailure } from "../../../../../../../lib/community/http";
import { prisma } from "../../../../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string; id: string }> };

const schema = z.object({
  text: z.string().trim().min(1, "Escribe tu respuesta.").max(RESPUESTA_MAX),
});

export async function POST(request: Request, context: Context) {
  const gate = await circlesMemberGate();
  if (!gate.ok) return gateFailure(gate);

  const { slug, id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Escribe tu respuesta.",
      code: "INVALID_INPUT",
    });
  }
  try {
    const resultado = await responderPrompt(
      { slug, promptId: id, customerId: gate.customerId, text: parsed.data.text },
      prisma as never,
    );
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: 201 });
  } catch (error) {
    console.error("[circles/:slug/prompts/:id/respond] No se pudo guardar la respuesta:", error);
    return failure({ status: 500, error: "No pudimos guardar tu respuesta.", code: "RESPOND_FAILED" });
  }
}
