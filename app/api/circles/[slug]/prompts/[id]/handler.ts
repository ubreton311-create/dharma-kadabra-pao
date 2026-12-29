/**
 * PATCH /api/circles/[slug]/prompts/[id] · editar una consigna.
 * Solo facilitadora del círculo o ADMIN; la consigna se busca dentro del
 * círculo del slug (un id ajeno responde 404).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAutoriaCirculo } from "../../../../../../lib/circles/guard-write";
import { editarPrompt } from "../../../../../../lib/circles/service";
import { failure } from "../../../../../../lib/community/http";
import { prisma } from "../../../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string; id: string }> };

const parcheSchema = z.object({
  text: z.string().trim().min(3).max(500).optional(),
  dateKey: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "La fecha debe ser YYYY-MM-DD.")
    .optional(),
});

export async function PATCH(request: Request, context: Context) {
  const { slug, id } = await context.params;
  const autoria = await resolveAutoriaCirculo(slug).catch(() => null);
  if (!autoria?.ok) {
    return autoria?.ok === false
      ? autoria.response
      : failure({ status: 500, error: "No pudimos verificar tu acceso.", code: "AUTH_FAILED" });
  }

  const parsed = parcheSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos enviados.",
      code: "INVALID_INPUT",
    });
  }
  try {
    const resultado = await editarPrompt(autoria.circleId, id, parsed.data, prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[circles/:slug/prompts/:id] No se pudo editar la consigna:", error);
    return failure({ status: 500, error: "No pudimos guardar los cambios.", code: "UPDATE_FAILED" });
  }
}
