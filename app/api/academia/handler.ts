/**
 * GET /api/academia · Fase lógica PR C.
 *
 * Catálogo de cursos publicados con avance real de la alumna si hay
 * sesión. Sin flag encendido responde FEATURE_DISABLED.
 */
import { NextResponse } from "next/server";
import {
  academiaCatalogViewer,
  tieneAccesoAcademia,
} from "../../../lib/academia/access";
import { listarCursos } from "../../../lib/academia/service";
import { failure, gateFailure } from "../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const viewer = await academiaCatalogViewer();
  if (!viewer.ok) return gateFailure(viewer);
  try {
    const [cursos, tieneAcceso] = await Promise.all([
      listarCursos({ viewerId: viewer.customerId }),
      tieneAccesoAcademia(viewer.customerId),
    ]);
    return NextResponse.json({ cursos, tieneAcceso });
  } catch (error) {
    console.error("[academia] No se pudo leer el catálogo:", error);
    return failure({ status: 500, error: "No pudimos leer los cursos.", code: "LIST_FAILED" });
  }
}
