/**
 * Medios del feed · Fase 2 Comunidad 2027 (Apéndice §13 y §4).
 *
 * El composer **no** acepta URLs escritas a mano por el cliente: la imagen se
 * sube al servidor, que valida tipo, tamaño y contenido real (magic bytes) y
 * recién entonces la guarda en Vercel Blob (`lib/storage.ts`). Así nadie puede
 * publicar un archivo ejecutable disfrazado de JPG ni enlazar contenido ajeno
 * arbitrario.
 *
 * Sin `BLOB_READ_WRITE_TOKEN` en producción no hay dónde guardar: se responde
 * 503 y el composer simplemente no muestra el botón. En desarrollo se usa el
 * disco local (`public/uploads/`), igual que el avatar del perfil.
 */
import { storeUpload } from "../storage";

/** Tipos aceptados y su extensión canónica. */
export const FEED_MEDIA_TYPES: Readonly<Record<string, string>> = Object.freeze({
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
});

/** Tope por archivo: 5 MB (suficiente para una foto de celular comprimida). */
export const FEED_MEDIA_MAX_BYTES = 5 * 1024 * 1024;
/** Tope de archivos por publicación (coincide con `POST_MAX_MEDIA`). */
export const FEED_MEDIA_MAX_FILES = 4;

export type MediaFailureCode = "NO_FILE" | "TYPE_NOT_ALLOWED" | "TOO_LARGE" | "NOT_AN_IMAGE" | "STORAGE_UNAVAILABLE";

export type MediaValidation =
  | { ok: true; extension: string; contentType: string }
  | { ok: false; status: 400 | 503; error: string; code: MediaFailureCode };

/**
 * Detecta el tipo real por los primeros bytes. El `Content-Type` que manda el
 * navegador es una pista, no una garantía: se comprueba también el contenido.
 */
export function sniffImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Valida un archivo del feed. `bytes` es opcional porque el handler real lo
 * pasa siempre, pero permite validar solo metadatos en pruebas de UI.
 */
export function validateFeedMedia(
  file: { type?: string; size?: number } | null | undefined,
  bytes?: Uint8Array,
): MediaValidation {
  if (!file) {
    return { ok: false, status: 400, error: "Elige una imagen para adjuntar.", code: "NO_FILE" };
  }
  const contentType = (file.type ?? "").toLowerCase();
  const extension = FEED_MEDIA_TYPES[contentType];
  if (!extension) {
    return {
      ok: false,
      status: 400,
      error: "Las imágenes deben ser JPG, PNG o WebP.",
      code: "TYPE_NOT_ALLOWED",
    };
  }
  if ((file.size ?? 0) > FEED_MEDIA_MAX_BYTES) {
    return {
      ok: false,
      status: 400,
      error: "Cada imagen puede pesar hasta 5 MB.",
      code: "TOO_LARGE",
    };
  }
  if (bytes && sniffImageType(bytes) !== contentType) {
    return {
      ok: false,
      status: 400,
      error: "El archivo no parece una imagen válida.",
      code: "NOT_AN_IMAGE",
    };
  }
  return { ok: true, extension, contentType };
}

/** ¿Hay almacenamiento disponible? En producción exige Blob. */
export function mediaStorageAvailable(
  env: Partial<Record<string, string | undefined>> = process.env,
  nodeEnv = process.env.NODE_ENV,
): boolean {
  const hasBlob = Boolean((env.BLOB_READ_WRITE_TOKEN ?? "").trim());
  return hasBlob || nodeEnv !== "production";
}

/** Nombre estable y sin datos personales dentro del contenedor. */
export function mediaFileName(customerId: string, extension: string, now = new Date()): string {
  const safeId = customerId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 24) || "miembro";
  return `post-${safeId}-${now.getTime()}.${extension}`;
}

export interface StoredFeedMedia {
  url: string;
  type: "IMAGE";
  alt: string;
  backend: "blob" | "local";
}

/**
 * Guarda la imagen ya validada. El llamador (handler) responde 503 si
 * `mediaStorageAvailable()` es falso, antes de llegar aquí.
 */
export async function storeFeedMedia(
  file: File,
  customerId: string,
  options: { alt?: string; now?: Date } = {},
): Promise<StoredFeedMedia> {
  const validation = validateFeedMedia(file);
  if (!validation.ok) throw new Error(validation.code);

  const stored = await storeUpload(
    file,
    "comunidad",
    mediaFileName(customerId, validation.extension, options.now ?? new Date()),
  );

  return {
    url: stored.url,
    type: "IMAGE",
    alt: (options.alt ?? "").trim().slice(0, 200),
    backend: stored.backend,
  };
}
