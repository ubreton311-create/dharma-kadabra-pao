/**
 * GET/POST /api/cozy/conversations · Cozy de miembro (PR D).
 *
 * Conversaciones persistidas de la clienta (solo las suyas). No confundir
 * con el legacy POST /api/cozy de la tienda, que queda intacto.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { cozySessionGate } from "../../../../lib/cozy/access";
import { TITULO_MAX, crearConversacion, listarConversaciones } from "../../../../lib/cozy/service";
import { failure, gateFailure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const crearSchema = z.object({
  title: z.string().trim().max(TITULO_MAX).optional().default(""),
});

export async function GET(request: Request) {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  const incluirArchivadas = new URL(request.url).searchParams.get("archived") === "1";
  try {
    const conversaciones = await listarConversaciones(gate.customerId, { includeArchived: incluirArchivadas });
    return NextResponse.json({ conversaciones });
  } catch (error) {
    console.error("[cozy/conversations] No se pudo listar:", error);
    return failure({ status: 500, error: "No pudimos leer tus conversaciones.", code: "LIST_FAILED" });
  }
}

export async function POST(request: Request) {
  const gate = await cozySessionGate();
  if (!gate.ok) return gateFailure(gate);
  const parsed = crearSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return failure({ status: 400, error: "Revisa el título.", code: "INVALID_INPUT" });
  }
  try {
    const conversacion = await crearConversacion(gate.customerId, parsed.data);
    return NextResponse.json(conversacion, { status: 201 });
  } catch (error) {
    console.error("[cozy/conversations] No se pudo crear:", error);
    return failure({ status: 500, error: "No pudimos crear la conversación.", code: "CREATE_FAILED" });
  }
}
