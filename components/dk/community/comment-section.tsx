/**
 * Comentarios de una publicación · Fase 2 Comunidad 2027.
 *
 * Los comentarios se pintan en orden cronológico, con sus respuestas
 * anidadas a un nivel (el `parentId` que ya guarda el modelo). Responder a un
 * comentario concreto es explícito: el botón «Responder» fija el destinatario y
 * la caja lo anuncia arriba, así nadie responde al aire por accidente.
 *
 * Un comentario en revisión (`PENDING`) solo lo ve su autora, con aviso; uno
 * oculto (`HIDDEN`) se muestra igual, marcado. El texto se valida en cliente
 * con `COMMENT_MAX_LENGTH`; el servidor vuelve a validar.
 */
"use client";

import { useMemo, useState } from "react";
import { communityApi } from "@/lib/api-client";
import { COMMENT_MAX_LENGTH } from "@/lib/community/posts";
import { relativeTime } from "@/lib/community/format";
import type { CommunityCommentDto } from "@/lib/community/types";
import { CommunityAvatar } from "./avatar";

interface ReplyTarget {
  id: string;
  name: string;
}

export function CommentSection({
  postId,
  initialComments,
}: {
  postId: string;
  initialComments: CommunityCommentDto[];
}) {
  const [comments, setComments] = useState<CommunityCommentDto[]>(initialComments);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { roots, childrenOf } = useMemo(() => groupByParent(comments), [comments]);

  async function submit() {
    const text = body.trim();
    if (!text || busy) return;

    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await communityApi.comment(postId, {
      body: text,
      parentId: replyTo?.id ?? null,
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    const created = result.data.comment;
    setComments((current) => [...current, created]);
    setBody("");
    setReplyTo(null);
    if (created.pending) {
      setNotice("Tu comentario quedó en revisión: solo tú lo ves mientras lo revisamos.");
    }
  }

  function renderComment(comment: CommunityCommentDto, depth: number) {
    const replies = childrenOf(comment.id);
    const flagged = comment.status !== "PUBLISHED";
    return (
      <li key={comment.id} className={depth > 0 ? "ml-6 border-l border-dk-linea pl-4" : ""}>
        <div className="flex gap-3">
          <CommunityAvatar author={comment.author} size={depth > 0 ? 28 : 34} />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-dk-cafe">
              <span className="font-semibold">{comment.author.displayName}</span>
              <span className="ml-2 text-[11px] uppercase tracking-[.14em] text-dk-humo/80">
                {relativeTime(comment.createdAt)}
              </span>
              {flagged ? (
                <span className="ml-2 rounded-full border border-dk-oro bg-dk-oro/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                  {comment.pending ? "En revisión" : "Oculto"}
                </span>
              ) : null}
            </p>
            <p className="mt-1 whitespace-pre-line text-[14px] leading-[1.7] text-dk-humo">{comment.body}</p>
            {flagged && comment.moderationReason ? (
              <p className="mt-1 text-[12px] leading-relaxed text-dk-oro-tinta">{comment.moderationReason}</p>
            ) : null}
            <button
              type="button"
              onClick={() =>
                setReplyTo({ id: comment.id, name: comment.author.displayName })
              }
              className="mt-1 text-[11px] font-semibold uppercase tracking-[.12em] text-dk-humo/80 underline underline-offset-4 hover:text-dk-oro-tinta"
            >
              Responder
            </button>
          </div>
        </div>
        {replies.length > 0 ? <ul className="mt-3 space-y-3">{replies.map((reply) => renderComment(reply, depth + 1))}</ul> : null}
      </li>
    );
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
        <ul className="mt-5 space-y-4">{roots.map((comment) => renderComment(comment, 0))}</ul>
      )}

      <div className="mt-6 border-t border-dk-linea pt-5">
        {replyTo ? (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-dk-linea bg-dk-crema/70 px-3 py-2">
            <p className="text-[12px] text-dk-cafe">
              Respondiendo a <strong>{replyTo.name}</strong>
            </p>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="text-[11px] font-semibold uppercase tracking-[.12em] text-dk-humo underline underline-offset-4"
            >
              Cancelar
            </button>
          </div>
        ) : null}

        <label htmlFor="comment-body" className="sr-only">
          {replyTo ? `Responde a ${replyTo.name}` : "Escribe un comentario"}
        </label>
        <textarea
          id="comment-body"
          value={body}
          onChange={(event) => setBody(event.target.value.slice(0, COMMENT_MAX_LENGTH))}
          rows={3}
          placeholder={
            replyTo
              ? `Responde a ${replyTo.name} con cuidado: aquí hay personas reales.`
              : "Escribe con cuidado: aquí hay personas reales."
          }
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
            {busy ? "Enviando…" : replyTo ? "Responder" : "Comentar"}
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-[13px] text-[#8a2f22]">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-3 text-[13px] text-dk-oro-tinta">
            {notice}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Separa raíces y respuestas. Un comentario cuyo padre no llegó (bloqueado o
 * eliminado) se pinta como raíz para no perder su contenido.
 */
function groupByParent(comments: CommunityCommentDto[]) {
  const ids = new Set(comments.map((comment) => comment.id));
  const children = new Map<string, CommunityCommentDto[]>();
  const roots: CommunityCommentDto[] = [];

  for (const comment of comments) {
    const parentId = comment.parentId && ids.has(comment.parentId) ? comment.parentId : null;
    if (!parentId) {
      roots.push(comment);
      continue;
    }
    const list = children.get(parentId) ?? [];
    list.push(comment);
    children.set(parentId, list);
  }

  return {
    roots,
    childrenOf: (id: string) => children.get(id) ?? [],
  };
}
