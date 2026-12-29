/**
 * GET /api/journal/export · Fase lógica PR C.
 *
 * Descarga JSON con TODAS las entradas de la dueña (y solo las suyas).
 * Es la única salida masiva de la bitácora: la pide la persona en su
 * espacio, con sesión y capacidad, y queda fuera de cualquier panel.
 */
import { NextResponse } from "next/server";
import { journalGate } from "../../../../lib/journal/access";
import { exportarEntradas } from "../../../../lib/journal/service";
import { failure, gateFailure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = await journalGate();
  if (!gate.ok) return gateFailure(gate);
  try {
    const datos = await exportarEntradas(gate.customerId);
    const cuerpo = JSON.stringify(datos, null, 2);
    return new NextResponse(cuerpo, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="mi-bitacora.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[journal/export] No se pudo exportar:", error);
    return failure({ status: 500, error: "No pudimos preparar tu exportación.", code: "EXPORT_FAILED" });
  }
}
