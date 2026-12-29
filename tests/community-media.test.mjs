import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

/**
 * Validación de medios del feed (Apéndice §13).
 *
 * El tipo declarado por el navegador no basta: se comprueba el contenido real
 * (magic bytes), el tamaño y que haya almacenamiento disponible.
 */
const asModule = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });

registerHooks({
  resolve(specifier, context, next) {
    // `media.ts` reutiliza `storeUpload`; aquí solo se prueba la validación, así
    // que se evita cargar el SDK de Blob (y su resolución de CJS nativo).
    if (specifier === "../storage") {
      return asModule("export const storeUpload = async () => ({ url: 'https://blob.example/x.jpg', backend: 'blob' });");
    }
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const {
  FEED_MEDIA_MAX_BYTES,
  FEED_MEDIA_MAX_FILES,
  FEED_MEDIA_TYPES,
  mediaFileName,
  mediaStorageAvailable,
  sniffImageType,
  validateFeedMedia,
} = await import("../lib/community/media.ts");

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);

test("reconoce JPG, PNG y WebP por sus primeros bytes", () => {
  assert.equal(sniffImageType(jpeg), "image/jpeg");
  assert.equal(sniffImageType(png), "image/png");
  assert.equal(sniffImageType(webp), "image/webp");
  assert.equal(sniffImageType(gif), null);
  assert.equal(sniffImageType(new Uint8Array([])), null);
});

test("acepta solo los tres tipos permitidos y con un tope de 5 MB", () => {
  assert.deepEqual(Object.keys(FEED_MEDIA_TYPES).sort(), ["image/jpeg", "image/png", "image/webp"]);
  assert.equal(FEED_MEDIA_MAX_BYTES, 5 * 1024 * 1024);
  assert.equal(FEED_MEDIA_MAX_FILES, 4);

  assert.equal(validateFeedMedia({ type: "image/gif", size: 1000 }).code, "TYPE_NOT_ALLOWED");
  assert.equal(validateFeedMedia({ type: "application/pdf", size: 1000 }).code, "TYPE_NOT_ALLOWED");
  assert.equal(validateFeedMedia({ type: "image/jpeg", size: FEED_MEDIA_MAX_BYTES + 1 }).code, "TOO_LARGE");
  assert.equal(validateFeedMedia(null).code, "NO_FILE");
});

test("el contenido real manda: un archivo que dice ser JPG y no lo es se rechaza", () => {
  const disguised = validateFeedMedia({ type: "image/jpeg", size: gif.length }, gif);
  assert.equal(disguised.ok, false);
  assert.equal(disguised.code, "NOT_AN_IMAGE");

  const honest = validateFeedMedia({ type: "image/jpeg", size: jpeg.length }, jpeg);
  assert.equal(honest.ok, true);
  assert.equal(honest.extension, "jpg");
});

test("sin Blob en producción no hay subida; en desarrollo se usa el disco", () => {
  assert.equal(mediaStorageAvailable({}, "production"), false);
  assert.equal(mediaStorageAvailable({ BLOB_READ_WRITE_TOKEN: "blob_123" }, "production"), true);
  assert.equal(mediaStorageAvailable({}, "development"), true);
});

test("el nombre del archivo no arrastra datos personales del id", () => {
  const name = mediaFileName("cust_ABC-123/../x", "jpg", new Date(1_800_000_000_000));
  assert.equal(name, "post-custABC123x-1800000000000.jpg");
  assert.equal(mediaFileName("", "png", new Date(1_800_000_000_000)), "post-miembro-1800000000000.png");
});
