/**
 * POST /api/circles/[slug]/join · Fase lógica PR B.
 *
 * Unirse exige sesión + membresía (`COMMUNITY_ACCESS`), cupo disponible y
 * círculo público. El servicio lo hace en transacción: sin cupo hay 409,
 * sin sobrecupo posible por el `@@unique` y el conteo previo.
 */
import { NextResponse } from "next/server";
import { circlesMemberGate } from "../../../../../lib/circles/access";
import { unirse } from "../../../../../lib/circles/service";
import { failure, gateFailure } from "../../../../../lib/community/http";
import { prisma } from "../../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ slug: string }> };

export async function POST(_request: Request, context: Context) {
  const gate = await circlesMemberGate();
  if (!gate.ok) return gateFailure(gate);

  const { slug } = await context.params;
  try {
    const resultado = await unirse({ slug, customerId: gate.customerId }, new Date(), prisma as never);
    if (!resultado.ok) return failure(resultado);
    return NextResponse.json(resultado.data, { status: 201 });
  } catch (error) {
    console.error("[circles/:slug/join] No se pudo unir:", error);
    return failure({ status: 500, error: "No pudimos unirte al círculo.", code: "JOIN_FAILED" });
  }
}
