/**
 * POST /api/circles/[slug]/prompts · crear una consigna del círculo.
 * Solo facilitadora del círculo o ADMIN. `dateKey` es el día local de la
 * consigna en la zona del círculo (`YYYY-MM-DD`); sin él, la consigna no
 * tiene día fijo y el detalle muestra la más reciente.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAutoriaCirculo } from "../../../../../lib/circles/guard-write";
import { crearPrompt } from "../../../../../lib/circles/service";
import { failure } from "../../../../../lib/community/http";
import { prisma } from "../../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

const schema = z.object({
  text: z.string().trim().min(3).max(500),
  dateKey: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe ser YYYY-MM-DD.")
    .optional()
    .default(""),
});

export async function POST(request: Request, context: Context) {
  const { slug } = await context.params;
  const autoria = await resolveAutoriaCirculo(slug).catch(() => null);
  if (!autoria?.ok) {
    return autoria?.ok === false
      ? autoria.response
      : failure({ status: 500, error: "No pudimos verificar tu acceso.", code: "AUTH_FAILED" });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Escribe la consigna.",
      code: "INVALID_INPUT",
    });
  }
  try {
    const resultado = await crearPrompt(autoria.circleId, parsed.data, autoria.actorId, prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: 201 });
  } catch (error) {
    console.error("[circles/:slug/prompts] No se pudo crear la consigna:", error);
    return failure({ status: 500, error: "No pudimos crear la consigna.", code: "CREATE_FAILED" });
  }
}
