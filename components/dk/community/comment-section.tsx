/**
 * Comentarios de una publicación · Fase 2 Comunidad 2027.
 *
 * Los comentarios se pintan en orden cronológico y se añaden al final sin
 * recargar. El texto se valida en cliente con `COMMENT_MAX_LENGTH`; el
 * servidor vuelve a validar y avisa a la autora del post.
 */
"use client";

import { useState } from "react";
import { communityApi } from "@/lib/api-client";
import { COMMENT_MAX_LENGTH } from "@/lib/community/posts";
import { relativeTime } from "@/lib/community/format";
import type { CommunityCommentDto } from "@/lib/community/types";
import { CommunityAvatar } from "./avatar";

export function CommentSection({
  postId,
  initialComments,
}: {
  postId: string;
  initialComments: CommunityCommentDto[];
}) {
  const [comments, setComments] = useState<CommunityCommentDto[]>(initialComments);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const text = body.trim();
    if (!text || busy) return;

    setBusy(true);
    setError(null);
    const result = await communityApi.comment(postId, { body: text });
    setBusy(false);

    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    setComments((current) => [...current, result.data.comment]);
    setBody("");
  }

  return (
    <section aria-label="Comentarios" className="rounded-[26px] border border-dk-linea bg-white/70 p-5">
      <h2 className="font-serif text-xl text-dk-cafe">
        Conversación
        <span className="ml-2 text-[12px] font-sans uppercase tracking-[.16em] text-dk-oro-tinta">
          {comments.length}
        </span>
      </h2>

      {comments.length === 0 ? (
        <p className="mt-3 text-[14px] leading-relaxed text-dk-humo">
          Aún no hay comentarios. Abre la conversación.
        </p>
      ) : (
        <ul className="mt-5 space-y-4">
          {comments.map((comment) => (
            <li key={comment.id} className="flex gap-3">
              <CommunityAvatar author={comment.author} size={34} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-dk-cafe">
                  <span className="font-semibold">{comment.author.displayName}</span>
                  <span className="ml-2 text-[11px] uppercase tracking-[.14em] text-dk-humo/80">
                    {relativeTime(comment.createdAt)}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-line text-[14px] leading-[1.7] text-dk-humo">{comment.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 border-t border-dk-linea pt-5">
        <label htmlFor="comment-body" className="sr-only">
          Escribe un comentario
        </label>
        <textarea
          id="comment-body"
          value={body}
          onChange={(event) => setBody(event.target.value.slice(0, COMMENT_MAX_LENGTH))}
          rows={3}
          placeholder="Escribe con cuidado: aquí hay personas reales."
          className="w-full resize-y rounded-xl border border-dk-linea bg-dk-crema/60 px-4 py-3 text-[14px] leading-relaxed text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
        />
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-[11px] text-dk-humo/70">{COMMENT_MAX_LENGTH - body.length} caracteres</span>
          <button
            type="button"
            onClick={submit}
            disabled={busy || body.trim().length === 0}
            className="inline-flex min-h-[40px] items-center rounded-full border border-dk-oro bg-dk-oro px-5 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105 disabled:opacity-50"
          >
            {busy ? "Enviando…" : "Comentar"}
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-[13px] text-[#8a2f22]">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
