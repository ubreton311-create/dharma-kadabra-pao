/**
 * Detalle de una publicación · Fase 2 Comunidad 2027.
 *
 * Envoltorio cliente: la publicación y sus comentarios llegan ya renderizados
 * desde el servidor, y aquí se mantienen en estado para que reaccionar,
 * guardar o comentar se refleje sin recargar. Si la autora retira el post, la
 * página vuelve al feed.
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CommunityCommentDto, CommunityPostDto } from "@/lib/community/types";
import { PostCard } from "./post-card";
import { CommentSection } from "./comment-section";

export function PostDetail({
  post,
  comments,
}: {
  post: CommunityPostDto;
  comments: CommunityCommentDto[];
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(post);

  return (
    <div className="space-y-5">
      <PostCard
        post={current}
        onChanged={setCurrent}
        onRemoved={() => router.push("/mi-cuenta/comunidad")}
      />
      <CommentSection postId={current.id} initialComments={comments} />
    </div>
  );
}
