/**
 * Lecturas de las páginas del feed · Fase 2 Comunidad 2027.
 *
 * Las páginas son server components: cargan aquí la primera página de datos
 * para que la primera pintura ya tenga contenido. Cada carga degrada a un
 * estado vacío con aviso en lugar de romper el render (mismo criterio que
 * `/mi-cuenta`, que sigue siendo usable sin base de datos).
 */
import { listFeed } from "./feed";
import { listGroups } from "./groups";
import { listNotifications } from "./notifications";
import { getPost, listComments } from "./posts";
import { getGroup } from "./groups";
import type {
  CommunityCommentDto,
  CommunityGroupDto,
  CommunityNotificationDto,
  CommunityPostDto,
  FeedPage,
} from "./types";

export interface Loaded<T> {
  data: T;
  failed: boolean;
}

async function safeLoad<T>(label: string, loader: () => Promise<T>, fallback: T): Promise<Loaded<T>> {
  try {
    return { data: await loader(), failed: false };
  } catch (error) {
    console.error(`[community] No se pudo cargar ${label}:`, error);
    return { data: fallback, failed: true };
  }
}

export function loadFeed(
  viewerId: string,
  options: { groupId?: string | null; authorId?: string | null; limit?: number } = {},
): Promise<Loaded<FeedPage>> {
  return safeLoad(
    "el feed",
    () => listFeed({ viewerId, ...options }),
    { posts: [], nextCursor: null },
  );
}

export function loadGroups(viewerId: string): Promise<Loaded<CommunityGroupDto[]>> {
  return safeLoad("los grupos", () => listGroups(viewerId), []);
}

export function loadGroup(
  key: string,
  viewerId: string,
): Promise<Loaded<CommunityGroupDto | null>> {
  return safeLoad("el grupo", async () => {
    const result = await getGroup({ slug: key }, viewerId);
    if (result.ok) return result.data;
    // La URL puede traer el cuid en lugar del slug.
    const byId = await getGroup({ id: key }, viewerId);
    return byId.ok ? byId.data : null;
  }, null);
}

export function loadNotifications(
  viewerId: string,
): Promise<Loaded<{ notifications: CommunityNotificationDto[]; unread: number }>> {
  return safeLoad(
    "los avisos",
    () => listNotifications(viewerId, { limit: 8 }),
    { notifications: [], unread: 0 },
  );
}

export function loadPost(
  postId: string,
  viewerId: string,
): Promise<Loaded<CommunityPostDto | null>> {
  return safeLoad("la publicación", async () => {
    const result = await getPost(postId, viewerId);
    return result.ok ? result.data : null;
  }, null);
}

export function loadComments(
  postId: string,
  viewerId: string,
): Promise<Loaded<CommunityCommentDto[]>> {
  return safeLoad("los comentarios", async () => {
    const result = await listComments(postId, viewerId);
    return result.ok ? result.data : [];
  }, []);
}

