/**
 * POST /api/community/reports · Fase 2 Comunidad 2027.
 *
 * Reportar no requiere ser autora del contenido. El servicio impide reportar
 * lo propio, evita duplicados y oculta el contenido al tercer reporte abierto
 * de personas distintas.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../lib/community/access";
import { failure, firstIssue, gateFailure, readJson } from "../../../../lib/community/http";
import { reportContent } from "../../../../lib/community/moderation";
import { reportSchema } from "../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const parsed = reportSchema.safeParse(await readJson(request));
  if (!parsed.success) return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });

  try {
    const result = await reportContent({
      reporterId: gate.customerId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      details: parsed.data.details,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data, { status: result.data.recorded ? 201 : 200 });
  } catch (error) {
    console.error("[community/reports] No se pudo registrar el reporte:", error);
    return failure({ status: 500, error: "No pudimos registrar el reporte.", code: "REPORT_FAILED" });
  }
}
