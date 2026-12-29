/**
 * POST /api/circles/[slug]/leave · Fase lógica PR B.
 *
 * Salir solo exige sesión (no la membresía vigente): nadie queda atrapado
 * en un círculo porque su membresía venció. Si no participas, el mismo 404
 * que un círculo inexistente.
 */
import { NextResponse } from "next/server";
import { circlesSessionGate } from "../../../../../lib/circles/access";
import { salir } from "../../../../../lib/circles/service";
import { failure, gateFailure } from "../../../../../lib/community/http";
import { prisma } from "../../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

export async function POST(_request: Request, context: Context) {
  const gate = await circlesSessionGate();
  if (!gate.ok) return gateFailure(gate);

  const { slug } = await context.params;
  try {
    const resultado = await salir({ slug, customerId: gate.customerId }, prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data);
  } catch (error) {
    console.error("[circles/:slug/leave] No se pudo salir:", error);
    return failure({ status: 500, error: "No pudimos sacarte del círculo.", code: "LEAVE_FAILED" });
  }
}
