import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/prisma";
import { getCustomerPrincipal } from "../../../../../lib/rbac";
import { storeUpload } from "../../../../../lib/storage";

/**
 * Foto de perfil · Fase 1 Comunidad 2027.
 *
 * `POST /api/mi-cuenta/perfil/avatar` (multipart, campo `file`): sube la
 * imagen con el almacenamiento existente —Vercel Blob si
 * `BLOB_READ_WRITE_TOKEN` está configurado, disco local en desarrollo— y
 * deja la URL en `MemberProfile.avatarUrl`. En producción sin Blob no hay
 * dónde guardar: responde 503 y la UI conserva el avatar de iniciales.
 */
export const dynamic = "force-dynamic";

const AVATAR_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const customer = await getCustomerPrincipal();
  if (!customer) {
    return NextResponse.json({ error: "Inicia sesión para subir tu foto." }, { status: 401 });
  }

  const file = await request
    .formData()
    .then((form) => form.get("file"))
    .catch(() => null);
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Elige una imagen para tu foto de perfil." }, { status: 400 });
  }

  const extension = AVATAR_TYPES[file.type];
  if (!extension) {
    return NextResponse.json({ error: "Tu foto debe ser JPG, PNG o WebP." }, { status: 400 });
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json({ error: "Tu foto no puede pasar de 2 MB." }, { status: 400 });
  }

  const hasBlobToken = Boolean((process.env.BLOB_READ_WRITE_TOKEN ?? "").trim());
  if (!hasBlobToken && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "La subida de fotos aún no está activada.", code: "AVATAR_UNAVAILABLE" },
      { status: 503 },
    );
  }

  try {
    const stored = await storeUpload(
      file,
      "avatars",
      `avatar-${customer.id}-${Date.now()}.${extension}`,
    );
    const profile = await prisma.memberProfile.upsert({
      where: { customerId: customer.id },
      create: { customerId: customer.id, displayName: customer.name, avatarUrl: stored.url },
      update: { avatarUrl: stored.url },
    });
    return NextResponse.json({
      avatarUrl: stored.url,
      profile: {
        ...profile,
        onboardingCompletedAt: profile.onboardingCompletedAt?.toISOString() ?? null,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("[member-profile] No se pudo subir la foto:", error);
    return NextResponse.json({ error: "No pudimos subir tu foto. Inténtalo de nuevo." }, { status: 500 });
  }
}
