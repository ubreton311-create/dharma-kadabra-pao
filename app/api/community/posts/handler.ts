/**
 * GET/POST /api/community/posts · Fase 2 Comunidad 2027.
 *
 * `GET` lista publicaciones (feed general, de un grupo o de una autora).
 * `POST` publica en el feed o en un grupo: valida con el esquema compartido y
 * deja que el servicio compruebe la membresía del grupo.
 */
import { NextResponse } from "next/server";
import { communityGate } from "../../../../lib/community/access";
import { listFeed } from "../../../../lib/community/feed";
import { failure, firstIssue, gateFailure, readFeedQuery, readJson } from "../../../../lib/community/http";
import { createPost } from "../../../../lib/community/posts";
import { createPostSchema } from "../../../../lib/community/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const { cursor, limit, group, author } = readFeedQuery(request);

  try {
    const page = await listFeed({
      viewerId: gate.customerId,
      cursor,
      limit,
      groupId: group,
      authorId: author,
    });
    return NextResponse.json(page, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[community/posts] No se pudo leer el listado:", error);
    return failure({ status: 500, error: "No pudimos cargar las publicaciones.", code: "FEED_UNAVAILABLE" });
  }
}

export async function POST(request: Request) {
  const gate = await communityGate();
  if (!gate.ok) return gateFailure(gate);

  const parsed = createPostSchema.safeParse(await readJson(request));
  if (!parsed.success) return failure({ status: 400, error: firstIssue(parsed.error), code: "INVALID" });

  try {
    const result = await createPost({
      authorId: gate.customerId,
      body: parsed.data.body,
      visibility: parsed.data.visibility,
      groupId: parsed.data.groupId ?? null,
      media: parsed.data.media,
    });
    if (!result.ok) return failure(result);
    return NextResponse.json({ post: result.data }, { status: 201 });
  } catch (error) {
    console.error("[community/posts] No se pudo publicar:", error);
    return failure({ status: 500, error: "No pudimos publicar. Inténtalo de nuevo.", code: "POST_FAILED" });
  }
}
