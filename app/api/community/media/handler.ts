/**
 * POST /api/community/media · Fase 2 Comunidad 2027.
 *
 * Sube una imagen del feed. La validación es **del servidor**: tipo permitido
 * (JPG/PNG/WebP), tamaño máximo (5 MB) y contenido real por magic bytes. La
 * URL que devuelve es la que el composer adjunta a la publicación; el cliente
 * nunca dicta la dirección del archivo.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../lib/community/access";
import { failure, gateFailure } from "../../../../lib/community/http";
import {
  mediaStorageAvailable,
  storeFeedMedia,
  validateFeedMedia,
} from "../../../../lib/community/media";
import { FEATURES } from "../../../../lib/features";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!FEATURES.FEATURE_DK_MEDIA) {
    return failure({
      status: 403,
      error: "La subida de imágenes todavía no está activada.",
      code: "FEATURE_DISABLED",
    });
  }

  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  if (!mediaStorageAvailable()) {
    return failure({
      status: 503,
      error: "La subida de imágenes aún no está configurada. Vuelve pronto.",
      code: "MEDIA_UNAVAILABLE",
    });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return failure({ status: 400, error: "Elige una imagen para adjuntar.", code: "NO_FILE" });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateFeedMedia(file, bytes);
  if (!validation.ok) {
    return failure({ status: validation.status, error: validation.error, code: validation.code });
  }

  try {
    const stored = await storeFeedMedia(file, gate.customerId, {
      alt: String(form?.get("alt") ?? ""),
    });
    return NextResponse.json({ media: stored }, { status: 201 });
  } catch (error) {
    console.error("[community/media] No se pudo guardar la imagen:", error);
    return failure({
      status: 500,
      error: "No pudimos guardar la imagen. Inténtalo de nuevo.",
      code: "MEDIA_UPLOAD_FAILED",
    });
  }
}
