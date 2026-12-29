/**
 * GET/POST /api/community/waitlist · Fase 2 Comunidad 2027 (Apéndice §3).
 *
 * `POST` es la solicitud de entrada: pública (no exige sesión) y con el flag de
 * comunidad encendido. Solo pide correo y una nota opcional; repetir el envío
 * es idempotente. `GET` es del panel `ADMIN`.
 */
import { NextResponse } from "next/server";
import { communityFeatureEnabled } from "../../../../lib/community/access";
import { requireCommunityStaff } from "../../../../lib/community/authorization";
import { failure, firstIssue, readJson } from "../../../../lib/community/http";
import { waitlistSchema } from "../../../../lib/community/schemas";
import { joinWaitlist, listWaitlist } from "../../../../lib/community/waitlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireCommunityStaff("GET");
  if (!auth.ok) return auth.response;

  try {
    const entries = await listWaitlist();
    return NextResponse.json({ entries }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/waitlist] No se pudo leer la lista:", error);
    return failure({
      status: 500,
      error: "No pudimos cargar la lista de espera.",
      code: "WAITLIST_UNAVAILABLE",
    });
  }
}

export async function POST(request: Request) {
  if (!communityFeatureEnabled()) {
    return failure({
      status: 403,
      error: "La comunidad está desactivada.",
      code: "FEATURE_DISABLED",
    });
  }

  const parsed = waitlistSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID_EMAIL" });
  }

  try {
    const result = await joinWaitlist(parsed.data);
    if (!result.ok) return failure(result);
    return NextResponse.json(
      {
        entry: result.data.entry,
        duplicate: result.data.duplicate,
        message: result.data.duplicate
          ? "Ya estás en la lista. Te escribiremos cuando haya lugar."
          : "Quedaste en la lista. Te escribiremos cuando haya lugar.",
      },
      { status: result.data.duplicate ? 200 : 201 },
    );
  } catch (error) {
    console.error("[community/waitlist] No se pudo apuntar el correo:", error);
    return failure({
      status: 500,
      error: "No pudimos agregarte a la lista.",
      code: "WAITLIST_FAILED",
    });
  }
}
