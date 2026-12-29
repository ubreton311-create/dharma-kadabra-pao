/**
 * GET/POST/DELETE /api/community/blocks · Fase 2 Comunidad 2027.
 *
 * Bloquear oculta el contenido en ambas direcciones de inmediato. El listado
 * es privado de quien bloquea; `DELETE` acepta `?customerId=` o el cuerpo
 * `{ customerId }` para desbloquear.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../lib/community/access";
import { failure, gateFailure, readJson } from "../../../../lib/community/http";
import { blockMember, listBlockedMembers, unblockMember } from "../../../../lib/community/moderation";
import { blockSchema } from "../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  try {
    const blocked = await listBlockedMembers(gate.customerId);
    return NextResponse.json({ blocked }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/blocks] No se pudieron listar:", error);
    return failure({ status: 500, error: "No pudimos cargar tus bloqueos.", code: "BLOCKS_UNAVAILABLE" });
  }
}

export async function POST(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const parsed = blockSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return failure({
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Falta la persona a bloquear.",
      code: "INVALID",
    });
  }

  try {
    const result = await blockMember({ blockerId: gate.customerId, blockedId: parsed.data.customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data, { status: 201 });
  } catch (error) {
    console.error("[community/blocks] No se pudo bloquear:", error);
    return failure({ status: 500, error: "No pudimos bloquear a esa persona.", code: "BLOCK_FAILED" });
  }
}

export async function DELETE(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const url = new URL(request.url);
  const fromQuery = url.searchParams.get("customerId");
  const body = fromQuery ? null : await readJson(request);
  const customerId =
    fromQuery ?? (body && typeof body === "object" ? (body as { customerId?: string }).customerId : null);

  if (!customerId) {
    return failure({ status: 400, error: "Falta la persona a desbloquear.", code: "INVALID" });
  }

  try {
    const result = await unblockMember({ blockerId: gate.customerId, blockedId: customerId });
    if (!result.ok) return failure(result);
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[community/blocks] No se pudo desbloquear:", error);
    return failure({ status: 500, error: "No pudimos desbloquear a esa persona.", code: "BLOCK_FAILED" });
  }
}
