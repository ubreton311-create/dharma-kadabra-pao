/**
 * GET/POST /api/circles · Fase lógica PR B.
 *
 * GET: catálogo visible (públicos + privados propios) con cupo y estado
 * reales. Sin membresía se lee como anónima; el flag manda.
 * POST: crear un círculo — solo staff ADMIN.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { circlesCatalogViewer, circlesFeatureEnabled } from "../../../lib/circles/access";
import { crearCirculo, listarCirculos } from "../../../lib/circles/service";
import { failure, gateFailure } from "../../../lib/community/http";
import { prisma } from "../../../lib/prisma";
import { getStaffPrincipal } from "../../../lib/rbac";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const crearSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "El slug solo lleva minúsculas, números y guiones.").min(3).max(48),
  name: z.string().trim().min(3).max(80),
  theme: z.string().trim().max(80).optional().default(""),
  description: z.string().trim().max(1000).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  timezone: z.string().trim().max(60).optional().default("America/Tijuana"),
  capacity: z.number().int().min(1).max(50),
  facilitatorName: z.string().trim().max(80).optional().default(""),
  mode: z.enum(["En línea", "Presencial"]).optional().default("En línea"),
  durationMinutes: z.number().int().min(5).max(480).optional().default(60),
  isPublic: z.boolean().optional().default(true),
  status: z.enum(["FORMING", "ACTIVE", "CLOSED"]).optional().default("FORMING"),
});

export async function GET() {
  const viewer = await circlesCatalogViewer();
  if (!viewer.ok) return gateFailure(viewer);
  try {
    const circulos = await listarCirculos(viewer.customerId, new Date(), prisma as never);
    return NextResponse.json({ circulos });
  } catch (error) {
    console.error("[circles] No se pudo listar el catálogo:", error);
    return failure({ status: 500, error: "No pudimos leer los círculos.", code: "LIST_FAILED" });
  }
}

export async function POST(request: Request) {
  if (!circlesFeatureEnabled()) {
    return failure({ status: 403, error: "Los círculos están desactivados por ahora.", code: "FEATURE_DISABLED" });
  }
  const staff = await getStaffPrincipal().catch(() => null);
  if (!staff) return failure({ status: 401, error: "Inicia sesión como administradora.", code: "SESSION_REQUIRED" });
  if (staff.role !== "ADMIN") return failure({ status: 403, error: "Solo la administradora puede crear círculos.", code: "FORBIDDEN" });

  const parsed = crearSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, error: parsed.error.issues[0]?.message ?? "Revisa los datos del círculo.", code: "INVALID_INPUT" });
  }
  try {
    const resultado = await crearCirculo(parsed.data, prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: 201 });
  } catch (error) {
    console.error("[circles] No se pudo crear el círculo:", error);
    return failure({ status: 500, error: "No pudimos crear el círculo.", code: "CREATE_FAILED" });
  }
}
