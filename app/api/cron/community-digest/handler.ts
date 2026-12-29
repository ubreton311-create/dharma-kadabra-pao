/**
 * GET /api/cron/community-digest · Fase 2 Comunidad 2027.
 *
 * Cron diario de Vercel (`0 12 * * *`, plan Hobby): agrupa en un solo correo
 * por persona **todos** los avisos pendientes (`emailedAt = null`) que respetan
 * el opt-in y reintenta el buzón de salida con backoff. La agrupación no pierde
 * actividad si el cron se salta una ejecución: cada pasada toma lo pendiente,
 * no una ventana de una hora. Se autoriza con `CRON_SECRET` o con sesión ADMIN.
 */
import { NextResponse } from "next/server";
import { authorizeServiceOrRole } from "../../../../lib/rbac";
import { runCommunityEmailCron } from "../../../../lib/community/email";
import { FEATURES } from "../../../../lib/features";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await authorizeServiceOrRole(
    request,
    process.env.CRON_SECRET,
    "notifications",
    "GET",
  );
  if (!auth.ok) return auth.response;

  if (!FEATURES.FEATURE_DK_COMMUNITY || !FEATURES.FEATURE_DK_NOTIFICATIONS) {
    return NextResponse.json({ skipped: true, reason: "FEATURE_DISABLED" });
  }

  try {
    const result = await runCommunityEmailCron();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[cron/community-digest] Falló el envío agrupado:", error);
    return NextResponse.json(
      { ok: false, error: "No pudimos enviar los resúmenes." },
      { status: 500 },
    );
  }
}
