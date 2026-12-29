/**
 * PATCH/DELETE /api/circles/[slug]/sessions/[id] · editar/borrar una sesión.
 * Solo facilitadora del círculo o ADMIN. La sesión se busca siempre dentro
 * del círculo del slug: un id de otro círculo responde 404.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAutoriaCirculo } from "../../../../../../lib/circles/guard-write";
import { borrarSesion, editarSesion } from "../../../../../../lib/circles/service";
import { failure } from "../../../../../../lib/community/http";
import { prisma } from "../../../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string; id: string }> };

const parcheSchema = z.object({
  title: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
  startsAt: z.string().datetime({ offset: true }).optional(),
  endsAt: z.string().datetime({ offset: true }).nullish(),
  modality: z.enum(["En línea", "Presencial", ""]).optional(),
  meetingUrl: z.string().trim().max(500).optional(),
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
  const { startsAt, endsAt, ...resto } = parsed.data;
  const parche = {
    ...resto,
    ...(startsAt ? { startsAt: new Date(startsAt) } : {}),
    ...(endsAt !== undefined ? { endsAt: endsAt ? new Date(endsAt) : null } : {}),
  };
  try {
    const resultado = await editarSesion(autoria.circleId, id, parche, prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[circles/:slug/sessions/:id] No se pudo editar la sesión:", error);
    return failure({ status: 500, error: "No pudimos guardar los cambios.", code: "UPDATE_FAILED" });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const { slug, id } = await context.params;
  const autoria = await resolveAutoriaCirculo(slug).catch(() => null);
  if (!autoria?.ok) {
    return autoria?.ok === false
      ? autoria.response
      : failure({ status: 500, error: "No pudimos verificar tu acceso.", code: "AUTH_FAILED" });
  }
  try {
    const resultado = await borrarSesion(autoria.circleId, id, prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[circles/:slug/sessions/:id] No se pudo borrar la sesión:", error);
    return failure({ status: 500, error: "No pudimos borrar la sesión.", code: "DELETE_FAILED" });
  }
}
