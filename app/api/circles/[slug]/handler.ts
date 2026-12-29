/**
 * GET/PATCH /api/circles/[slug] · Fase lógica PR B.
 *
 * GET: detalle con sesiones y consigna del día. Lo privado ajeno responde
 * el mismo 404 que lo inexistente; el enlace de sesión y las respuestas
 * solo viajan hacia adentro.
 * PATCH: editar datos del círculo — solo staff ADMIN.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { circlesCatalogViewer, circlesFeatureEnabled } from "../../../../lib/circles/access";
import { editarCirculo, obtenerCirculo } from "../../../../lib/circles/service";
import { failure, gateFailure } from "../../../../lib/community/http";
import { prisma } from "../../../../lib/prisma";
import { getStaffPrincipal } from "../../../../lib/rbac";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

const parcheSchema = z.object({
  name: z.string().trim().min(3).max(80).optional(),
  theme: z.string().trim().max(80).optional(),
  description: z.string().trim().max(1000).optional(),
  city: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(60).optional(),
  capacity: z.number().int().min(1).max(50).optional(),
  facilitatorName: z.string().trim().max(80).optional(),
  mode: z.enum(["En línea", "Presencial"]).optional(),
  durationMinutes: z.number().int().min(5).max(480).optional(),
  isPublic: z.boolean().optional(),
  status: z.enum(["FORMING", "ACTIVE", "CLOSED"]).optional(),
});

async function adminO404() {
  const staff = await getStaffPrincipal().catch(() => null);
  if (!staff) return { ok: false as const, response: failure({ status: 401, error: "Inicia sesión como administradora.", code: "SESSION_REQUIRED" }) };
  if (staff.role !== "ADMIN") return { ok: false as const, response: failure({ status: 403, error: "Solo la administradora puede editar círculos.", code: "FORBIDDEN" }) };
  return { ok: true as const, staff };
}

export async function GET(_request: Request, context: Context) {
  const viewer = await circlesCatalogViewer();
  if (!viewer.ok) return gateFailure(viewer);
  const { slug } = await context.params;
  const staff = await getStaffPrincipal().catch(() => null);
  try {
    const resultado = await obtenerCirculo(
      { slug, viewerId: viewer.customerId, esStaff: staff?.role === "ADMIN" },
      new Date(),
      prisma as never,
    );
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[circles/:slug] No se pudo leer el círculo:", error);
    return failure({ status: 500, error: "No pudimos leer este círculo.", code: "READ_FAILED" });
  }
}

export async function PATCH(request: Request, context: Context) {
  if (!circlesFeatureEnabled()) {
    return failure({ status: 403, error: "Los círculos están desactivados por ahora.", code: "FEATURE_DISABLED" });
  }
  const admin = await adminO404();
  if (!admin.ok) return admin.response;

  const { slug } = await context.params;
  const parsed = parcheSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, error: parsed.error.issues[0]?.message ?? "Revisa los datos enviados.", code: "INVALID_INPUT" });
  }
  try {
    const resultado = await editarCirculo(slug, parsed.data, prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[circles/:slug] No se pudo editar el círculo:", error);
    return failure({ status: 500, error: "No pudimos guardar los cambios.", code: "UPDATE_FAILED" });
  }
}
