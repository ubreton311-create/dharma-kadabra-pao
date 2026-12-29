/**
 * POST /api/academia/[slug]/enroll · Fase lógica PR C.
 *
 * Inscribirse exige sesión; en cursos de pago además `ACADEMIA_ACCESS`.
 * Repetir la inscripción es idempotente (200 con el estado actual).
 */
import { NextResponse } from "next/server";
import {
  academiaSessionGate,
  tieneAccesoAcademia,
  ACADEMIA_DENIALS,
} from "../../../../../lib/academia/access";
import { cursoPublicado, inscribirse } from "../../../../../lib/academia/service";
import { failure, gateFailure } from "../../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

export async function POST(_request: Request, context: Context) {
  const gate = await academiaSessionGate();
  if (!gate.ok) return gateFailure(gate);

  const { slug } = await context.params;
  try {
    const publicado = await cursoPublicado(slug);
    if (!publicado.ok) return failure(publicado);
    if (!publicado.data.isFree) {
      const acceso = await tieneAccesoAcademia(gate.customerId);
      if (!acceso) {
        return failure({
          status: ACADEMIA_DENIALS.MEMBERSHIP_REQUIRED.status,
          error: ACADEMIA_DENIALS.MEMBERSHIP_REQUIRED.error,
          code: "MEMBERSHIP_REQUIRED",
        });
      }
    }
    const resultado = await inscribirse({ slug, customerId: gate.customerId });
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: resultado.data.yaEstaba ? 200 : 201 });
  } catch (error) {
    console.error("[academia/:slug/enroll] No se pudo inscribir:", error);
    return failure({ status: 500, error: "No pudimos inscribirte.", code: "ENROLL_FAILED" });
  }
}
