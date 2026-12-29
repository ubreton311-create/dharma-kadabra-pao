/**
 * POST /api/circles/[slug]/sessions · crear una sesión del círculo.
 * Solo facilitadora del círculo o ADMIN (ver `lib/circles/guard-write.ts`).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAutoriaCirculo } from "../../../../../lib/circles/guard-write";
import { crearSesion } from "../../../../../lib/circles/service";
import { failure } from "../../../../../lib/community/http";
import { prisma } from "../../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

const schema = z.object({
  title: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullish(),
  modality: z.enum(["En línea", "Presencial", ""]).optional().default(""),
  meetingUrl: z.string().trim().max(500).optional().default(""),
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
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de la sesión.",
      code: "INVALID_INPUT",
    });
  }
  const { startsAt, endsAt, ...resto } = parsed.data;
  try {
    const resultado = await crearSesion(
      autoria.circleId,
      { ...resto, startsAt: new Date(startsAt), endsAt: endsAt ? new Date(endsAt) : null },
      autoria.actorId,
      prisma as never,
    );
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: 201 });
  } catch (error) {
    console.error("[circles/:slug/sessions] No se pudo crear la sesión:", error);
    return failure({ status: 500, error: "No pudimos crear la sesión.", code: "CREATE_FAILED" });
  }
}
