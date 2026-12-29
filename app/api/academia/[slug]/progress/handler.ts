/**
 * PUT /api/academia/[slug]/progress · Fase lógica PR C.
 *
 * Guarda el avance de UNA lección (`LessonProgress`) y devuelve el
 * porcentaje del curso calculado en el servidor. Acepta `completed`
 * (marca/desmarca) o `percent` parcial; el servidor acota a 0–100.
 * En curso gratuito o con acceso, el avance inscribe automáticamente;
 * sin eso responde 403 antes de tocar la base.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  academiaSessionGate,
  tieneAccesoAcademia,
} from "../../../../../lib/academia/access";
import { registrarProgreso } from "../../../../../lib/academia/service";
import { failure, gateFailure } from "../../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

const schema = z.object({
  lessonId: z.string().trim().min(1, "Falta la lección.").max(120),
  completed: z.boolean().optional(),
  percent: z.number().min(0).max(100).optional(),
});

export async function PUT(request: Request, context: Context) {
  const gate = await academiaSessionGate();
  if (!gate.ok) return gateFailure(gate);

  const { slug } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Revisa el avance enviado.",
      code: "INVALID_INPUT",
    });
  }
  try {
    const tieneAcceso = await tieneAccesoAcademia(gate.customerId);
    const resultado = await registrarProgreso({
      slug,
      customerId: gate.customerId,
      lessonRef: parsed.data.lessonId,
      tieneAcceso,
      completed: parsed.data.completed,
      percent: parsed.data.percent,
    });
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[academia/:slug/progress] No se pudo guardar el avance:", error);
    return failure({ status: 500, error: "No pudimos guardar tu avance.", code: "PROGRESS_FAILED" });
  }
}
