/**
 * Lista del feed · Fase 2 Comunidad 2027.
 *
 * Recibe la primera página ya renderizada en el servidor (primera pintura con
 * datos) y a partir de ahí trabaja en cliente: las publicaciones nuevas se
 * insertan arriba sin recargar, y «Ver más» pide la página siguiente con el
 * cursor que devolvió el servidor.
 */
"use client";

import { useState } from "react";
import { communityApi } from "@/lib/api-client";
import type { CommunityGroupDto, CommunityPostDto } from "@/lib/community/types";
import { PostCard } from "./post-card";
import { PostComposer } from "./post-composer";
import { DkButton } from "@/components/dk/ui";

type FeedFilter = "all" | "pending" | "media" | "saved";

const FILTERS: { id: FeedFilter; label: string }[] = [
  { id: "all", label: "Todo" },
  { id: "pending", label: "En revisión" },
  { id: "media", label: "Con imagen" },
  { id: "saved", label: "Guardadas" },
];

const FILTER_EMPTY: Record<FeedFilter, { title: string; body: string }> = {
  all: { title: "Todavía no hay publicaciones.", body: "Sé la primera en compartir algo con la comunidad." },
  pending: {
    title: "Nada en revisión",
    body: "Cuando una publicación tuya quede en revisión, aparecerá aquí y solo tú podrás verla.",
  },
  media: {
    title: "Aún sin imágenes",
    body: "Cuando alguien comparta una foto o un enlace, lo verás en este filtro.",
  },
  saved: {
    title: "No has guardado nada",
    body: "Usa «Guardar» en una publicación para encontrarla después sin buscarla en el feed.",
  },
};

export function FeedView({
  initialPosts,
  initialCursor,
  groups,
  fixedGroupId,
  showComposer = true,
  emptyTitle = "Todavía no hay publicaciones.",
  emptyBody = "Sé la primera en compartir algo con la comunidad.",
}: {
  initialPosts: CommunityPostDto[];
  initialCursor: string | null;
  groups: CommunityGroupDto[];
  fixedGroupId?: string;
  showComposer?: boolean;
  emptyTitle?: string;
  emptyBody?: string;
}) {
  const [posts, setPosts] = useState<CommunityPostDto[]>(initialPosts);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FeedFilter>("all");

  const matches: Record<FeedFilter, (post: CommunityPostDto) => boolean> = {
    all: () => true,
    pending: (post) => post.status !== "PUBLISHED" || post.pending || post.hidden,
    media: (post) => post.media.length > 0,
    saved: (post) => post.saved,
  };
  const counts: Record<FeedFilter, number> = {
    all: posts.length,
    pending: posts.filter(matches.pending).length,
    media: posts.filter(matches.media).length,
    saved: posts.filter(matches.saved).length,
  };
  const visible = posts.filter(matches[filter]);

  function upsert(next: CommunityPostDto) {
    setPosts((current) => (current.some((post) => post.id === next.id) ? current.map((post) => (post.id === next.id ? next : post)) : [next, ...current]));
  }

  function remove(id: string) {
    setPosts((current) => current.filter((post) => post.id !== id));
  }

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError(null);
    const result = await communityApi.feed({ cursor, group: fixedGroupId });
    setLoading(false);

    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    setPosts((current) => {
      const known = new Set(current.map((post) => post.id));
      return [...current, ...result.data.posts.filter((post) => !known.has(post.id))];
    });
    setCursor(result.data.nextCursor);
  }

  return (
    <div className="space-y-5">
      {showComposer ? (
        <PostComposer groups={groups} fixedGroupId={fixedGroupId} onPublished={upsert} />
      ) : null}

      {posts.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-dk-linea bg-white/50 px-6 py-12 text-center">
          <p className="font-serif text-xl text-dk-cafe">{emptyTitle}</p>
          <p className="mx-auto mt-2 max-w-[38ch] text-[14px] leading-relaxed text-dk-humo">{emptyBody}</p>
        </div>
      ) : (
        <>
          <div
            role="group"
            aria-label="Filtrar publicaciones"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTERS.map((option) => {
              const isCurrent = filter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={() => setFilter(option.id)}
                  className={[
                    "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] transition",
                    isCurrent
                      ? "border-dk-oro bg-dk-oro/18 text-dk-oro-tinta"
                      : "border-dk-linea bg-white/60 text-dk-humo hover:border-dk-oro/60 hover:text-dk-oro-tinta",
                  ].join(" ")}
                >
                  {option.label}
                  <span className="tabular-nums text-[10px] opacity-70">{counts[option.id]}</span>
                </button>
              );
            })}
          </div>

          {visible.length === 0 ? (
            <div className="rounded-[26px] border border-dashed border-dk-linea bg-white/50 px-6 py-10 text-center">
              <p className="font-serif text-lg text-dk-cafe">{FILTER_EMPTY[filter].title}</p>
              <p className="mx-auto mt-2 max-w-[40ch] text-[13px] leading-relaxed text-dk-humo">
                {FILTER_EMPTY[filter].body}
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {visible.map((post) => (
                <li key={post.id}>
                  <PostCard post={post} onChanged={upsert} onRemoved={remove} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {error ? (
        <div role="alert" className="rounded-[20px] border border-[#c8694b]/35 bg-[#f9ece7] px-5 py-4">
          <p className="font-serif text-[1rem] text-[#7c3520]">No pudimos traer más publicaciones</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#8a4a33]">
            Lo que ya está cargado sigue disponible. {error}
          </p>
        </div>
      ) : null}

      {loading ? (
        <ul className="space-y-3" aria-hidden="true">
          {[0, 1].map((index) => (
            <li key={index} className="h-32 animate-pulse rounded-[22px] bg-dk-arena/50" />
          ))}
        </ul>
      ) : null}

      {cursor ? (
        <div className="pt-2 text-center">
          <DkButton variant="ghost" onClick={loadMore} disabled={loading}>
            {loading ? "Cargando…" : "Ver más publicaciones"}
          </DkButton>
        </div>
      ) : null}
    </div>
  );
}
