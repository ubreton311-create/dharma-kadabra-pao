/**
 * Caja de publicación · Fase 2 Comunidad 2027.
 *
 * Publica en la comunidad o dentro de un grupo (solo aparecen los grupos en
 * los que ya participa). Valida en cliente los mismos topes que la API
 * (`POST_MAX_LENGTH`) para no gastar una petición inútil; el servidor vuelve a
 * validar con zod.
 *
 * Las imágenes **se suben primero** (`POST /api/community/media`): el servidor
 * valida tipo/tamaño/contenido y devuelve la URL definitiva, que es la que se
 * adjunta a la publicación. El cliente no escribe URLs a mano.
 */
"use client";

import { useState } from "react";
import { communityApi } from "@/lib/api-client";
import { POST_MAX_LENGTH, POST_MAX_MEDIA } from "@/lib/community/posts";
import type { CommunityGroupDto, CommunityPostDto } from "@/lib/community/types";
import { DkButton } from "@/components/dk/ui";

export function PostComposer({
  groups,
  fixedGroupId,
  onPublished,
}: {
  /** Grupos donde ya participa (vacío = solo feed general). */
  groups: CommunityGroupDto[];
  /** Fija el destino cuando la caja vive dentro de un grupo. */
  fixedGroupId?: string;
  onPublished: (post: CommunityPostDto) => void;
}) {
  const [body, setBody] = useState("");
  const [groupId, setGroupId] = useState(fixedGroupId ?? "");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [media, setMedia] = useState<Array<{ url: string; alt: string; type: "IMAGE" }>>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remaining = POST_MAX_LENGTH - body.length;

  async function attach(files: FileList | null) {
    if (!files || files.length === 0 || uploading) return;
    const room = POST_MAX_MEDIA - media.length;
    if (room <= 0) {
      setError(`Puedes adjuntar hasta ${POST_MAX_MEDIA} imágenes por publicación.`);
      return;
    }

    setUploading(true);
    setError(null);
    const selected = Array.from(files).slice(0, room);
    for (const file of selected) {
      const result = await communityApi.uploadMedia(file);
      if (!result.ok) {
        setError(result.error.error);
        break;
      }
      setMedia((current) => [
        ...current,
        { url: result.data.media.url, alt: result.data.media.alt, type: "IMAGE" },
      ]);
    }
    setUploading(false);
  }

  async function submit() {
    const text = body.trim();
    if (!text || busy) return;

    setBusy(true);
    setError(null);
    setFeedback(null);

    const result = await communityApi.createPost({
      body: text,
      visibility: groupId ? "GROUP" : "COMMUNITY",
      groupId: groupId || null,
      media: media.map((item) => ({ type: item.type, url: item.url, alt: item.alt })),
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    setBody("");
    setMedia([]);
    setFeedback(
      result.data.post.pending
        ? "Tu publicación quedó en revisión: solo tú la ves mientras la revisamos."
        : groupId
          ? "Publicado en el grupo."
          : "Publicado en la comunidad.",
    );
    onPublished(result.data.post);
  }

  return (
    <section
      aria-label="Nueva publicación"
      className="rounded-[26px] border border-dk-linea bg-white/70 p-5 shadow-[0_18px_40px_-32px_rgba(44,34,30,0.45)]"
    >
      <label htmlFor="composer-body" className="block font-serif text-lg text-dk-cafe">
        ¿Qué quieres compartir hoy?
      </label>
      <textarea
        id="composer-body"
        value={body}
        onChange={(event) => setBody(event.target.value.slice(0, POST_MAX_LENGTH))}
        rows={3}
        placeholder="Una reflexión, una pregunta, algo que estás viviendo…"
        className="mt-3 w-full resize-y rounded-xl border border-dk-linea bg-dk-crema/60 px-4 py-3 text-[15px] leading-relaxed text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {groups.length > 0 && !fixedGroupId ? (
            <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo">
              Publicar en
              <select
                value={groupId}
                onChange={(event) => setGroupId(event.target.value)}
                className="rounded-full border border-dk-linea bg-white/80 px-3 py-2 text-[11px] font-semibold uppercase tracking-[.12em] text-dk-cafe focus:border-dk-oro focus:outline-none"
              >
                <option value="">Toda la comunidad</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="cursor-pointer rounded-full border border-dk-linea bg-white/70 px-3 py-2 text-[10px] font-semibold uppercase tracking-[.12em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta">
            {uploading ? "Subiendo…" : media.length > 0 ? `Imágenes (${media.length})` : "Adjuntar imagen"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              disabled={uploading || busy || media.length >= POST_MAX_MEDIA}
              onChange={(event) => {
                void attach(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          <span className={`text-[11px] ${remaining < 120 ? "text-dk-oro-tinta" : "text-dk-humo/70"}`}>
            {remaining} caracteres
          </span>
        </div>

        <DkButton variant="gold" onClick={submit} disabled={busy || uploading || body.trim().length === 0}>
          {busy ? "Publicando…" : "Publicar"}
        </DkButton>
      </div>

      {media.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {media.map((item) => (
            <li key={item.url} className="relative overflow-hidden rounded-xl border border-dk-linea">
              {/* eslint-disable-next-line @next/next/no-img-element -- vista previa de una imagen recién subida */}
              <img src={item.url} alt={item.alt || "Imagen adjunta"} className="h-20 w-20 object-cover" />
              <button
                type="button"
                onClick={() => setMedia((current) => current.filter((candidate) => candidate.url !== item.url))}
                className="absolute right-1 top-1 rounded-full bg-white/90 px-1.5 text-[11px] font-semibold text-dk-cafe"
                aria-label="Quitar imagen"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-[13px] text-[#8a2f22]">
          {error}
        </p>
      ) : null}
      {feedback ? (
        <p role="status" className="mt-3 text-[13px] text-dk-oro-tinta">
          {feedback}
        </p>
      ) : null}
    </section>
  );
}
