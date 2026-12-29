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
        <ul className="space-y-4">
          {posts.map((post) => (
            <li key={post.id}>
              <PostCard post={post} onChanged={upsert} onRemoved={remove} />
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="text-[13px] text-[#8a2f22]">
          {error}
        </p>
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
