/**
 * GET /api/academia/[slug] · Fase lógica PR C.
 *
 * Detalle del curso con módulos y lecciones. El contenido de una lección
 * protegida viaja como `null`: la muestra gratuita se lee sin membresía;
 * el resto exige inscripción + curso gratuito o ACADEMIA_ACCESS.
 */
import { NextResponse } from "next/server";
import {
  academiaCatalogViewer,
  tieneAccesoAcademia,
} from "../../../../lib/academia/access";
import { obtenerCurso } from "../../../../lib/academia/service";
import { failure, gateFailure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Context) {
  const viewer = await academiaCatalogViewer();
  if (!viewer.ok) return gateFailure(viewer);
  const { slug } = await context.params;
  try {
    const tieneAcceso = await tieneAccesoAcademia(viewer.customerId);
    const resultado = await obtenerCurso({ slug, viewerId: viewer.customerId, tieneAcceso });
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[academia/:slug] No se pudo leer el curso:", error);
    return failure({ status: 500, error: "No pudimos leer este curso.", code: "READ_FAILED" });
  }
}
