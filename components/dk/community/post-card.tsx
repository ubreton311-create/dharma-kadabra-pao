/**
 * Publicación del feed · Fase 2 Comunidad 2027.
 *
 * Reúne las acciones de una publicación: reaccionar (una por persona, volver a
 * pulsar la retira), guardar, comentar, reportar y bloquear a la autora. Todas
 * son optimistas en la UI y se corrigen con la respuesta del servidor, que es
 * la que manda (incluye el contador real de reacciones).
 *
 * Si el filtro previo dejó la publicación en revisión (`PENDING`) u oculta
 * (`HIDDEN`), la autora ve el motivo y puede apelar desde aquí mismo (§13).
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import { communityApi } from "@/lib/api-client";
import {
  APPEAL_WINDOW_DAYS,
  COMMUNITY_REPORT_REASONS,
  REACTION_GLYPHS,
  REACTION_LABELS,
  REPORT_REASON_LABELS,
  type CommunityPostDto,
  type CommunityReactionType,
  type CommunityReportReason,
} from "@/lib/community/types";
import { CommunityAvatar } from "./avatar";
import { relativeTime } from "@/lib/community/format";
import { cx } from "@/components/dk/ui";

export function PostCard({
  post,
  onChanged,
  onRemoved,
}: {
  post: CommunityPostDto;
  onChanged: (next: CommunityPostDto) => void;
  onRemoved: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"none" | "report" | "block">("none");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [appeal, setAppeal] = useState<"idle" | "sending" | "sent">("idle");
  const flagged = post.status !== "PUBLISHED";

  async function react(type: CommunityReactionType) {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    const result = await communityApi.react(post.id, type);
    setBusy(false);
    if (!result.ok) {
      setFeedback(result.error.error);
      return;
    }
    const { active, type: nextType, count } = result.data.reaction;
    onChanged({ ...post, myReaction: active ? nextType : null, reactionCount: count });
  }

  async function toggleSave() {
    if (busy) return;
    setBusy(true);
    const result = post.saved ? await communityApi.unsave(post.id) : await communityApi.save(post.id);
    setBusy(false);
    if (!result.ok) {
      setFeedback(result.error.error);
      return;
    }
    onChanged({ ...post, saved: result.data.saved });
    setFeedback(result.data.saved ? "Guardada. La encuentras en tu espacio." : "Quitada de guardadas.");
  }

  async function sendAppeal() {
    if (appeal === "sending" || appeal === "sent") return;
    setAppeal("sending");
    const result = await communityApi.appealPost(post.id);
    if (!result.ok) {
      setAppeal("idle");
      setFeedback(result.error.error);
      return;
    }
    setAppeal("sent");
  }

  async function blockAuthor() {
    setBusy(true);
    const result = await communityApi.block(post.author.id);
    setBusy(false);
    setPanel("none");
    if (!result.ok) {
      setFeedback(result.error.error);
      return;
    }
    onRemoved(post.id);
  }

  return (
    <article
      className="rounded-[26px] border border-dk-linea bg-white/70 p-5 shadow-[0_18px_40px_-34px_rgba(44,34,30,0.5)]"
      aria-labelledby={`post-${post.id}-author`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <CommunityAvatar author={post.author} />
          <div>
            <p id={`post-${post.id}-author`} className="font-serif text-[17px] leading-tight text-dk-cafe">
              {post.author.displayName}
              {post.author.isViewer ? <span className="ml-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">tú</span> : null}
            </p>
            <p className="mt-1 text-[11px] uppercase tracking-[.16em] text-dk-humo/80">
              {relativeTime(post.createdAt)}
              {post.group ? (
                <>
                  {" · "}
                  <Link href={`/mi-cuenta/comunidad/grupos/${post.group.slug}`} className="underline underline-offset-4">
                    {post.group.name}
                  </Link>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {flagged ? (
          <span className="rounded-full border border-dk-oro bg-dk-oro/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
            {post.pending ? "En revisión" : "Oculto"}
          </span>
        ) : null}
      </header>

      <p className="mt-4 whitespace-pre-line text-[15px] leading-[1.75] text-dk-cafe">{post.body}</p>

      {flagged && post.author.isViewer ? (
        <div className="mt-4 rounded-xl border border-dk-oro/40 bg-dk-oro/10 px-4 py-3">
          <p className="text-[12px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
            {post.pending ? "En revisión" : "Oculto por moderación"}
          </p>
          {post.moderationReason ? (
            <p className="mt-1 text-[13px] leading-relaxed text-dk-cafe">{post.moderationReason}</p>
          ) : null}
          <p className="mt-1 text-[12px] leading-relaxed text-dk-humo">
            {post.pending
              ? "Solo tú puedes ver esta publicación mientras el equipo la revisa."
              : "Solo tú y el equipo pueden verla. Nada se ha borrado."}
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-dk-humo/85">
            Si no estás de acuerdo, puedes apelar durante los próximos {APPEAL_WINDOW_DAYS} días.
          </p>
          <button
            type="button"
            onClick={sendAppeal}
            disabled={appeal === "sending" || appeal === "sent"}
            className="mt-2.5 inline-flex min-h-[34px] items-center rounded-full border border-dk-oro/60 bg-white/70 px-3.5 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta transition hover:border-dk-oro disabled:opacity-60"
          >
            {appeal === "sent" ? "Apelación enviada" : appeal === "sending" ? "Enviando…" : "Apelar esta decisión"}
          </button>
        </div>
      ) : null}

      {post.media.length > 0 ? (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {post.media.map((media) => (
            <li key={media.id} className="overflow-hidden rounded-xl border border-dk-linea">
              {media.type === "IMAGE" ? (
                // eslint-disable-next-line @next/next/no-img-element -- medios externos del feed, sin optimizador
                <img src={media.url} alt={media.alt} loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <a href={media.url} target="_blank" rel="noreferrer" className="block px-3 py-4 text-[13px] text-dk-oro-tinta underline underline-offset-4">
                  {media.alt || media.url}
                </a>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-dk-linea pt-4">
        <span className="text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo/70">
          Reaccionar
        </span>
        {(["LIKE", "LOVE", "CELEBRATE", "INSIGHT"] as CommunityReactionType[]).map((type) => {
          const active = post.myReaction === type;
          return (
            <button
              key={type}
              type="button"
              onClick={() => react(type)}
              aria-pressed={active}
              title={REACTION_LABELS[type]}
              disabled={busy}
              className={cx(
                "inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold uppercase tracking-[.12em] transition",
                active
                  ? "border-dk-oro bg-dk-oro/20 text-dk-oro-tinta"
                  : "border-dk-linea bg-white/60 text-dk-humo hover:border-dk-oro hover:text-dk-oro-tinta",
              )}
            >
              <span aria-hidden="true">{REACTION_GLYPHS[type]}</span>
              <span className="sr-only">{REACTION_LABELS[type]}</span>
              {active ? post.reactionCount : null}
            </button>
          );
        })}

        <Link
          href={`/mi-cuenta/comunidad/publicaciones/${post.id}`}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-dk-linea bg-white/60 px-3 text-[11px] font-semibold uppercase tracking-[.12em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
        >
          Comentar
          <span className="text-dk-oro-tinta">{post.commentCount}</span>
        </Link>

        <button
          type="button"
          onClick={toggleSave}
          aria-pressed={post.saved}
          disabled={busy}
          className={cx(
            "inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold uppercase tracking-[.12em] transition",
            post.saved
              ? "border-dk-oro bg-dk-oro/20 text-dk-oro-tinta"
              : "border-dk-linea bg-white/60 text-dk-humo hover:border-dk-oro hover:text-dk-oro-tinta",
          )}
        >
          {post.saved ? "Guardada" : "Guardar"}
        </button>

        <span className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanel(panel === "report" ? "none" : "report")}
            className="text-[11px] font-semibold uppercase tracking-[.12em] text-dk-humo/80 underline underline-offset-4 hover:text-dk-oro-tinta"
          >
            Reportar
          </button>
          {!post.author.isViewer ? (
            <button
              type="button"
              onClick={() => setPanel(panel === "block" ? "none" : "block")}
              className="text-[11px] font-semibold uppercase tracking-[.12em] text-dk-humo/80 underline underline-offset-4 hover:text-dk-oro-tinta"
            >
              Bloquear
            </button>
          ) : null}
        </span>
      </div>

      {panel === "report" ? (
        <ReportPanel
          targetType="POST"
          targetId={post.id}
          onDone={(message) => {
            setPanel("none");
            setFeedback(message);
          }}
          onCancel={() => setPanel("none")}
        />
      ) : null}

      {panel === "block" ? (
        <div className="mt-4 rounded-xl border border-dk-linea bg-dk-crema/70 p-4">
          <p className="text-[13px] text-dk-cafe">
            ¿Bloquear a <strong>{post.author.displayName}</strong>? Dejarán de veros en la comunidad.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={blockAuthor}
              disabled={busy}
              className="rounded-full border border-dk-oro bg-dk-oro px-4 py-2 text-[11px] font-semibold uppercase tracking-[.12em] text-dk-cafe"
            >
              Sí, bloquear
            </button>
            <button
              type="button"
              onClick={() => setPanel("none")}
              className="rounded-full border border-dk-linea px-4 py-2 text-[11px] font-semibold uppercase tracking-[.12em] text-dk-humo"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p role="status" className="mt-3 text-[12px] text-dk-oro-tinta">
          {feedback}
        </p>
      ) : null}
    </article>
  );
}

/** Panel de reporte reutilizable (publicaciones y comentarios). */
export function ReportPanel({
  targetType,
  targetId,
  onDone,
  onCancel,
}: {
  targetType: "POST" | "COMMENT" | "MEMBER";
  targetId: string;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<CommunityReportReason>("INAPPROPRIATE");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await communityApi.report({ targetType, targetId, reason, details });
    setBusy(false);
    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    onDone(
      result.data.duplicate
        ? "Ya habíamos recibido tu reporte. Gracias."
        : "Gracias. Lo revisamos y, si hace falta, ocultamos el contenido.",
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-dk-linea bg-dk-crema/70 p-4">
      <label htmlFor="report-reason" className="block text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo">
        Motivo
      </label>
      <select
        id="report-reason"
        value={reason}
        onChange={(event) => setReason(event.target.value as CommunityReportReason)}
        className="mt-2 w-full rounded-lg border border-dk-linea bg-white/90 px-3 py-2 text-[13px] text-dk-cafe focus:border-dk-oro focus:outline-none"
      >
        {COMMUNITY_REPORT_REASONS.map((item) => (
          <option key={item} value={item}>
            {REPORT_REASON_LABELS[item]}
          </option>
        ))}
      </select>

      <label htmlFor="report-details" className="mt-3 block text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo">
        Cuéntanos qué pasó (opcional)
      </label>
      <textarea
        id="report-details"
        value={details}
        onChange={(event) => setDetails(event.target.value.slice(0, 500))}
        rows={2}
        className="mt-2 w-full rounded-lg border border-dk-linea bg-white/90 px-3 py-2 text-[13px] text-dk-cafe focus:border-dk-oro focus:outline-none"
      />

      {error ? (
        <p role="alert" className="mt-2 text-[12px] text-[#8a2f22]">
          {error}
        </p>
      ) : null}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="rounded-full border border-dk-oro bg-dk-oro px-4 py-2 text-[11px] font-semibold uppercase tracking-[.12em] text-dk-cafe"
        >
          {busy ? "Enviando…" : "Enviar reporte"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-dk-linea px-4 py-2 text-[11px] font-semibold uppercase tracking-[.12em] text-dk-humo"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
