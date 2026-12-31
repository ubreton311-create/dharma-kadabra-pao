import { NextResponse } from "next/server";
import * as analytics from "../analytics/handler";
import * as appointments from "../appointments/handler";
import * as appointmentById from "../appointments/[id]/handler";
import * as appointmentCheckout from "../appointments/[id]/checkout/handler";
import * as nextAuth from "../auth/[...nextauth]/handler";
import * as forgotPassword from "../auth/forgot-password/handler";
import * as availability from "../availability/handler";
import * as availabilityMe from "../availability/me/handler";
import * as collaborators from "../collaborators/handler";
import * as communityBlocks from "../community/blocks/handler";
import * as communityInvites from "../community/invites/handler";
import * as communityInviteRedeem from "../community/invites/redeem/handler";
import * as communityMedia from "../community/media/handler";
import * as communityModerationAppeals from "../community/moderation/appeals/handler";
import * as communityModerationDecision from "../community/moderation/decision/handler";
import * as communityModerationQueue from "../community/moderation/queue/handler";
import * as communityModerators from "../community/moderators/handler";
import * as communityWaitlist from "../community/waitlist/handler";
import * as communityFeed from "../community/feed/handler";
import * as communityGroups from "../community/groups/handler";
import * as communityGroupById from "../community/groups/[id]/handler";
import * as communityGroupJoin from "../community/groups/[id]/join/handler";
import * as communityNotifications from "../community/notifications/handler";
import * as communityPosts from "../community/posts/handler";
import * as communityPostById from "../community/posts/[id]/handler";
import * as communityPostAppeal from "../community/posts/[id]/appeal/handler";
import * as communityPostComments from "../community/posts/[id]/comments/handler";
import * as communityPostReactions from "../community/posts/[id]/reactions/handler";
import * as communityPostSave from "../community/posts/[id]/save/handler";
import * as communityReports from "../community/reports/handler";
import * as cozy from "../cozy/handler";
import * as cozyConversations from "../cozy/conversations/handler";
import * as cozyConversationById from "../cozy/conversations/[id]/handler";
import * as cozyConversationMessages from "../cozy/conversations/[id]/messages/handler";
import * as cozyMemory from "../cozy/memory/handler";
import * as cozyMemoryById from "../cozy/memory/[id]/handler";
import * as cozyMemoryConsent from "../cozy/memory/consent/handler";
import * as cozyPreferences from "../cozy/preferences/handler";
import * as cozyRecomendaciones from "../cozy/recomendaciones/handler";
import * as herramientasResultados from "../herramientas/resultados/handler";
import * as academia from "../academia/handler";
import * as academiaBySlug from "../academia/[slug]/handler";
import * as academiaEnroll from "../academia/[slug]/enroll/handler";
import * as academiaProgress from "../academia/[slug]/progress/handler";
import * as journal from "../journal/handler";
import * as journalById from "../journal/[id]/handler";
import * as journalExport from "../journal/export/handler";
import * as circles from "../circles/handler";
import * as circleBySlug from "../circles/[slug]/handler";
import * as circleJoin from "../circles/[slug]/join/handler";
import * as circleLeave from "../circles/[slug]/leave/handler";
import * as circleSessions from "../circles/[slug]/sessions/handler";
import * as circleSessionById from "../circles/[slug]/sessions/[id]/handler";
import * as circlePrompts from "../circles/[slug]/prompts/handler";
import * as circlePromptById from "../circles/[slug]/prompts/[id]/handler";
import * as circlePromptRespond from "../circles/[slug]/prompts/[id]/respond/handler";
import * as memberships from "../memberships/handler";
import * as membershipById from "../memberships/[id]/handler";
import * as meEntitlements from "../me/entitlements/handler";
import * as memberProfile from "../mi-cuenta/perfil/handler";
import * as memberAvatar from "../mi-cuenta/perfil/avatar/handler";
import * as communityDigestCron from "../cron/community-digest/handler";
import * as notifications from "../cron/notifications/handler";
import * as customerAuth from "../customer-auth/handler";
import * as events from "../events/handler";
import * as checkout from "../pos/checkout/handler";
import * as products from "../products/handler";
import * as productMetaExport from "../products/export/meta/handler";
import * as productUpload from "../products/upload/handler";
import * as revalidate from "../revalidate/handler";
import * as stripeWebhook from "../stripe/webhook/handler";
import * as storeHealth from "../store/health/handler";
import * as storeProducts from "../store/products/handler";
import * as storeTemplates from "../store/templates/handler";
import * as storeTrack from "../store/track/handler";
import * as systemSettings from "../system/settings/handler";
import * as tour from "../tour/handler";
import * as tourUpload from "../tour/upload/handler";
import * as users from "../users/handler";
import * as waitlistHolistica from "../waitlist/handler";
import * as solicitudesHolisticas from "../holistica/solicitudes/handler";
import * as holisticasCasas from "../holistica/casas/handler";
import * as holisticasExperiencias from "../holistica/experiencias/handler";
import * as holisticasReservas from "../holistica/reservas/handler";
import * as holisticasSolicitudesCasa from "../holistica/solicitudes-casa/handler";
import * as holisticasAdmin from "../holistica/admin/handler";
import * as matchPerfiles from "../holistica/match/perfiles/handler";
import * as matchPerfil from "../holistica/match/perfil/handler";
import * as matchIntereses from "../holistica/match/intereses/handler";
import * as matchAdmin from "../holistica/match/admin/handler";
import * as matchCozy from "../holistica/match/cozy/handler";
import * as matchConversaciones from "../holistica/match/conversaciones/handler";
import * as matchMensajes from "../holistica/match/conversaciones/[id]/mensajes/handler";
import * as matchAcciones from "../holistica/match/conversaciones/[id]/acciones/handler";
import * as holisticasNotificaciones from "../holistica/notificaciones/handler";
import * as holisticasSeguridad from "../holistica/admin/seguridad/handler";
import * as holisticasSalas from "../holistica/salas/handler";
import * as holisticaSalaPorSlug from "../holistica/salas/[slug]/handler";
import * as holisticaSalaMensajes from "../holistica/salas/[slug]/mensajes/handler";
import * as holisticoDirectorioPublico from "../holistica/directorio-publico/handler";
import * as userById from "../users/[id]/handler";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type ApiHandler = (...args: any[]) => Response | Promise<Response>;
type HandlerGroup = Partial<Record<HttpMethod, ApiHandler>>;
type RouteContext = { params: Promise<{ path: string[] }> };
type HandlerContext = { params: Promise<unknown> };

/**
 * All public and internal API URLs are served by this single function. The
 * legacy URLs remain unchanged; only the Next.js deployment entrypoint is
 * consolidated here.
 */
const routeHandlers: Record<string, HandlerGroup> = {
  analytics: { GET: analytics.GET },
  appointments: { GET: appointmentById.GET, POST: appointments.POST },
  "appointments/[id]": { GET: appointmentById.GET, PATCH: appointmentById.PATCH, DELETE: appointmentById.DELETE },
  "appointments/[id]/checkout": { POST: appointmentCheckout.POST },
  "auth/forgot-password": { POST: forgotPassword.POST },
  "auth/[...nextauth]": { GET: nextAuth.GET, POST: nextAuth.POST },
  availability: { GET: availability.GET },
  "availability/me": { GET: availabilityMe.GET, PUT: availabilityMe.PUT },
  collaborators: { GET: collaborators.GET },
  cozy: { POST: cozy.POST },
  "community/feed": { GET: communityFeed.GET },
  "community/posts": { GET: communityPosts.GET, POST: communityPosts.POST },
  "community/posts/[id]": {
    GET: communityPostById.GET,
    PATCH: communityPostById.PATCH,
    DELETE: communityPostById.DELETE,
  },
  "community/posts/[id]/comments": {
    GET: communityPostComments.GET,
    POST: communityPostComments.POST,
  },
  "community/posts/[id]/reactions": {
    POST: communityPostReactions.POST,
    DELETE: communityPostReactions.DELETE,
  },
  "community/posts/[id]/save": {
    POST: communityPostSave.POST,
    DELETE: communityPostSave.DELETE,
  },
  "community/groups": { GET: communityGroups.GET, POST: communityGroups.POST },
  "community/groups/[id]": { GET: communityGroupById.GET },
  "community/groups/[id]/join": {
    POST: communityGroupJoin.POST,
    DELETE: communityGroupJoin.DELETE,
  },
  "community/reports": { POST: communityReports.POST },
  "community/blocks": {
    GET: communityBlocks.GET,
    POST: communityBlocks.POST,
    DELETE: communityBlocks.DELETE,
  },
  "community/notifications": {
    GET: communityNotifications.GET,
    PATCH: communityNotifications.PATCH,
  },
  // Operación de la comunidad (Apéndice §3 y §8).
  "community/media": { POST: communityMedia.POST },
  "community/moderation/queue": { GET: communityModerationQueue.GET },
  "community/moderation/decision": { POST: communityModerationDecision.POST },
  "community/moderation/appeals": { POST: communityModerationAppeals.POST },
  "community/posts/[id]/appeal": { POST: communityPostAppeal.POST },
  "community/invites": { GET: communityInvites.GET, POST: communityInvites.POST },
  "community/invites/redeem": { POST: communityInviteRedeem.POST },
  "community/waitlist": { GET: communityWaitlist.GET, POST: communityWaitlist.POST },
  "community/moderators": {
    GET: communityModerators.GET,
    POST: communityModerators.POST,
    DELETE: communityModerators.DELETE,
  },
  "cron/notifications": { GET: notifications.GET, POST: notifications.POST },
  "cron/community-digest": { GET: communityDigestCron.GET },
  "customer-auth": { POST: customerAuth.POST, DELETE: customerAuth.DELETE },
  events: { GET: events.GET, POST: events.POST },
  memberships: { POST: memberships.POST },
  "memberships/[id]": { PATCH: membershipById.PATCH },
  "me/entitlements": { GET: meEntitlements.GET },
  "mi-cuenta/perfil": { GET: memberProfile.GET, PUT: memberProfile.PUT },
  "mi-cuenta/perfil/avatar": { POST: memberAvatar.POST },
  "pos/checkout": { POST: checkout.POST },
  products: {
    GET: products.GET,
    POST: products.POST,
    PUT: products.PUT,
    DELETE: products.DELETE,
  },
  "products/export/meta": { GET: productMetaExport.GET },
  "products/upload": { POST: productUpload.POST },
  revalidate: { GET: revalidate.GET, POST: revalidate.POST },
  "store/health": { GET: storeHealth.GET },
  "store/products": { GET: storeProducts.GET },
  "store/templates": { GET: storeTemplates.GET, PUT: storeTemplates.PUT },
  "store/track": { POST: storeTrack.POST },
  "stripe/webhook": { POST: stripeWebhook.POST },
  "system/settings": { GET: systemSettings.GET, PATCH: systemSettings.PATCH },
  tour: { GET: tour.GET, PUT: tour.PUT, PATCH: tour.PATCH },
  "tour/upload": { POST: tourUpload.POST },
  users: { GET: users.GET, POST: users.POST },
  "users/[id]": { PATCH: userById.PATCH },
  // Círculos reales (Fase lógica PR B): catálogo, unirse/salir, sesiones y consignas.
  circles: { GET: circles.GET, POST: circles.POST },
  "circles/[slug]": { GET: circleBySlug.GET, PATCH: circleBySlug.PATCH },
  "circles/[slug]/join": { POST: circleJoin.POST },
  "circles/[slug]/leave": { POST: circleLeave.POST },
  "circles/[slug]/sessions": { POST: circleSessions.POST },
  "circles/[slug]/sessions/[id]": { PATCH: circleSessionById.PATCH, DELETE: circleSessionById.DELETE },
  "circles/[slug]/prompts": { POST: circlePrompts.POST },
  "circles/[slug]/prompts/[id]": { PATCH: circlePromptById.PATCH },
  "circles/[slug]/prompts/[id]/respond": { POST: circlePromptRespond.POST },
  // Cozy de miembro (Fase lógica PR D). El legacy "cozy" (tienda) no se toca.
  "cozy/conversations": { GET: cozyConversations.GET, POST: cozyConversations.POST },
  "cozy/conversations/[id]": {
    GET: cozyConversationById.GET,
    PATCH: cozyConversationById.PATCH,
    DELETE: cozyConversationById.DELETE,
  },
  "cozy/conversations/[id]/messages": { POST: cozyConversationMessages.POST },
  "cozy/memory": { GET: cozyMemory.GET, POST: cozyMemory.POST },
  "cozy/memory/[id]": { PATCH: cozyMemoryById.PATCH, DELETE: cozyMemoryById.DELETE },
  "cozy/memory/consent": { GET: cozyMemoryConsent.GET, POST: cozyMemoryConsent.POST },
  "cozy/preferences": { GET: cozyPreferences.GET, PUT: cozyPreferences.PUT },
  "cozy/recomendaciones": { GET: cozyRecomendaciones.GET },
  // Academia y bitácora (Fase lógica PR C).
  academia: { GET: academia.GET },
  "academia/[slug]": { GET: academiaBySlug.GET },
  "academia/[slug]/enroll": { POST: academiaEnroll.POST },
  "academia/[slug]/progress": { PUT: academiaProgress.PUT },
  journal: { GET: journal.GET, POST: journal.POST, DELETE: journal.DELETE },
  "journal/[id]": { GET: journalById.GET, PATCH: journalById.PATCH, DELETE: journalById.DELETE },
  "journal/export": { GET: journalExport.GET },
  // Lista de espera de la red holística (landing /red-holistica).
  waitlist: { POST: waitlistHolistica.POST },
  "holistica/solicitudes": { POST: solicitudesHolisticas.POST },
  // PR 2 · persistencia aditiva del ecosistema holístico.
  "holistica/casas": { GET: holisticasCasas.GET },
  "holistica/experiencias": { GET: holisticasExperiencias.GET },
  "holistica/reservas": { POST: holisticasReservas.POST },
  "holistica/solicitudes-casa": { POST: holisticasSolicitudesCasa.POST },
  "holistica/admin": { GET: holisticasAdmin.GET, POST: holisticasAdmin.POST, PATCH: holisticasAdmin.PATCH },
  "holistica/match/perfiles": { GET: matchPerfiles.GET },
  "holistica/match/perfil": { GET: matchPerfil.GET, PUT: matchPerfil.PUT },
  "holistica/match/intereses": { GET: matchIntereses.GET, POST: matchIntereses.POST },
  "holistica/match/admin": { GET: matchAdmin.GET, PATCH: matchAdmin.PATCH },
  "holistica/match/cozy": { GET: matchCozy.GET },
  "herramientas/resultados": { POST: herramientasResultados.POST },
  // PR 4 · mensajería consciente, avisos propios y cola de seguridad.
  "holistica/match/conversaciones": { GET: matchConversaciones.GET, POST: matchConversaciones.POST },
  "holistica/match/conversaciones/[id]/mensajes": { GET: matchMensajes.GET, POST: matchMensajes.POST },
  "holistica/match/conversaciones/[id]/acciones": { POST: matchAcciones.POST, PATCH: matchAcciones.PATCH },
  "holistica/notificaciones": { GET: holisticasNotificaciones.GET, PATCH: holisticasNotificaciones.PATCH },
  "holistica/admin/seguridad": { GET: holisticasSeguridad.GET, PATCH: holisticasSeguridad.PATCH },
  // PR 6 · salas de comunidad y directorio público de solo lectura.
  "holistica/salas": { GET: holisticasSalas.GET },
  "holistica/salas/[slug]": { POST: holisticaSalaPorSlug.POST },
  "holistica/salas/[slug]/mensajes": { GET: holisticaSalaMensajes.GET, POST: holisticaSalaMensajes.POST },
  "holistica/directorio-publico": { GET: holisticoDirectorioPublico.GET },
};

/**
 * Rutas del feed (`/api/community/...`). Se resuelven aparte porque tienen dos
 * segmentos dinámicos (`posts/[id]/comments`, `groups/[id]/join`) y así el
 * mapeo queda en una sola función legible en vez de en cinco `if` sueltos.
 */
const COMMUNITY_POST_SUBROUTES = new Set(["comments", "reactions", "save", "appeal"]);

function resolveCommunityEndpoint(path: string[]) {
  const rest = path.slice(1);
  if (rest.length === 0) return null;
  if (rest.length === 1) return { key: `community/${rest[0]}`, params: undefined };

  if (rest[0] === "posts" && rest.length === 2) {
    return { key: "community/posts/[id]", params: { id: rest[1] } };
  }
  if (rest[0] === "posts" && rest.length === 3 && COMMUNITY_POST_SUBROUTES.has(rest[2])) {
    return { key: `community/posts/[id]/${rest[2]}`, params: { id: rest[1] } };
  }
  if (rest[0] === "groups" && rest.length === 2) {
    return { key: "community/groups/[id]", params: { id: rest[1] } };
  }
  if (rest[0] === "groups" && rest.length === 3 && rest[2] === "join") {
    return { key: "community/groups/[id]/join", params: { id: rest[1] } };
  }
  return null;
}

/**
 * Rutas de círculos (`/api/circles/...`). Tres segmentos dinámicos posibles
 * (`[slug]/prompts/[id]/respond`), así que el mapeo vive en su función, igual
 * que las del feed.
 */
function resolveCirclesEndpoint(path: string[]) {
  const rest = path.slice(1);
  if (rest.length === 0) return { key: "circles", params: undefined };
  const slug = rest[0];
  if (rest.length === 1) return { key: "circles/[slug]", params: { slug } };
  if (rest.length === 2 && rest[1] === "join") return { key: "circles/[slug]/join", params: { slug } };
  if (rest.length === 2 && rest[1] === "leave") return { key: "circles/[slug]/leave", params: { slug } };
  if (rest.length === 2 && rest[1] === "sessions") return { key: "circles/[slug]/sessions", params: { slug } };
  if (rest.length === 3 && rest[1] === "sessions") {
    return { key: "circles/[slug]/sessions/[id]", params: { slug, id: rest[2] } };
  }
  if (rest.length === 2 && rest[1] === "prompts") return { key: "circles/[slug]/prompts", params: { slug } };
  if (rest.length === 3 && rest[1] === "prompts") {
    return { key: "circles/[slug]/prompts/[id]", params: { slug, id: rest[2] } };
  }
  if (rest.length === 4 && rest[1] === "prompts" && rest[3] === "respond") {
    return { key: "circles/[slug]/prompts/[id]/respond", params: { slug, id: rest[2] } };
  }
  return null;
}

/** Rutas de Academia y bitácora (`/api/academia/...`, `/api/journal/...`). */
function resolveAcademiaJournalEndpoint(path: string[]) {
  if (path[0] === "academia") {
    if (path.length === 1) return { key: "academia", params: undefined };
    const slug = path[1];
    if (path.length === 2) return { key: "academia/[slug]", params: { slug } };
    if (path.length === 3 && path[2] === "enroll") return { key: "academia/[slug]/enroll", params: { slug } };
    if (path.length === 3 && path[2] === "progress") return { key: "academia/[slug]/progress", params: { slug } };
    return null;
  }
  if (path[0] === "journal") {
    if (path.length === 1) return { key: "journal", params: undefined };
    // Literal antes que [id]: «export» también matchea el patrón [id].
    if (path.length === 2 && path[1] === "export") return { key: "journal/export", params: undefined };
    if (path.length === 2) return { key: "journal/[id]", params: { id: path[1] } };
    return null;
  }
  return null;
}

/**
 * Rutas del Cozy de miembro (`/api/cozy/conversations/*`, `/api/cozy/memory/*`).
 * El legacy `POST /api/cozy` (una sola palabra) sigue cayendo en la clave
 * `cozy` por el join final; aquí solo se resuelven los sub-recursos nuevos.
 */
function resolveCozyMemberEndpoint(path: string[]) {
  if (path[0] !== "cozy" || path.length < 2) return null;
  if (path[1] === "preferences" && path.length === 2) return { key: "cozy/preferences", params: undefined };
  if (path[1] === "recomendaciones" && path.length === 2) return { key: "cozy/recomendaciones", params: undefined };
  if (path[1] === "conversations") {
    if (path.length === 2) return { key: "cozy/conversations", params: undefined };
    const id = path[2];
    if (path.length === 3) return { key: "cozy/conversations/[id]", params: { id } };
    if (path.length === 4 && path[3] === "messages") {
      return { key: "cozy/conversations/[id]/messages", params: { id } };
    }
    return null;
  }
  if (path[1] === "memory") {
    if (path.length === 2) return { key: "cozy/memory", params: undefined };
    // Literal antes que [id]: «consent» también matchea el patrón [id].
    if (path.length === 3 && path[2] === "consent") return { key: "cozy/memory/consent", params: undefined };
    if (path.length === 3) return { key: "cozy/memory/[id]", params: { id: path[2] } };
    return null;
  }
  return null;
}

/** Rutas de mensajería consciente (`/api/holistica/match/conversaciones/...`) y salas PR 6. */
function resolveHolisticaEndpoint(path: string[]) {
  // PR 6 · salas de comunidad (`/api/holistica/salas`, `/[slug]`, `/[slug]/mensajes`).
  if (path[0] === "holistica" && path[1] === "salas") {
    if (path.length === 2) return { key: "holistica/salas", params: undefined };
    const slug = path[2];
    if (path.length === 3) return { key: "holistica/salas/[slug]", params: { slug } };
    if (path.length === 4 && path[3] === "mensajes") {
      return { key: "holistica/salas/[slug]/mensajes", params: { slug } };
    }
    return null;
  }
  if (path[0] !== "holistica" || path[1] !== "match" || path[2] !== "conversaciones") return null;
  if (path.length === 3) return { key: "holistica/match/conversaciones", params: undefined };
  if (path.length === 5) {
    const id = path[3];
    if (path[4] === "mensajes") return { key: "holistica/match/conversaciones/[id]/mensajes", params: { id } };
    if (path[4] === "acciones") return { key: "holistica/match/conversaciones/[id]/acciones", params: { id } };
  }
  return null;
}

function resolveEndpoint(path: string[]) {
  const holistica = resolveHolisticaEndpoint(path);
  if (holistica) return holistica;
  if (path[0] === "community") {
    return resolveCommunityEndpoint(path) ?? { key: path.join("/"), params: undefined };
  }
  if (path[0] === "circles") {
    return resolveCirclesEndpoint(path) ?? { key: path.join("/"), params: undefined };
  }
  if (path[0] === "cozy" && path.length > 1) {
    return resolveCozyMemberEndpoint(path) ?? { key: path.join("/"), params: undefined };
  }
  if (path[0] === "academia" || path[0] === "journal") {
    return resolveAcademiaJournalEndpoint(path) ?? { key: path.join("/"), params: undefined };
  }
  if (path[0] === "auth" && path[1] === "forgot-password" && path.length === 2) {
    return { key: "auth/forgot-password", params: undefined };
  }
  if (path[0] === "auth" && path.length > 1) {
    return { key: "auth/[...nextauth]", params: { nextauth: path.slice(1) } };
  }
  if (path[0] === "appointments" && path.length === 2) {
    return { key: "appointments/[id]", params: { id: path[1] } };
  }
  if (path[0] === "appointments" && path[2] === "checkout" && path.length === 3) {
    return { key: "appointments/[id]/checkout", params: { id: path[1] } };
  }
  if (path[0] === "memberships" && path.length === 2) {
    return { key: "memberships/[id]", params: { id: path[1] } };
  }
  if (path[0] === "users" && path.length === 2) {
    return { key: "users/[id]", params: { id: path[1] } };
  }
  return { key: path.join("/"), params: undefined };
}

async function dispatch(request: Request, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  const endpoint = resolveEndpoint(path);
  const group = routeHandlers[endpoint.key];
  if (!group) {
    return NextResponse.json({ error: "API route not found." }, { status: 404 });
  }

  const method = request.method.toUpperCase() as HttpMethod;
  const handler = group[method];
  if (!handler) {
    return NextResponse.json(
      { error: "Method not allowed." },
      { status: 405, headers: { Allow: getAllowedMethods(group).join(", ") } },
    );
  }

  const handlerContext: HandlerContext | undefined = endpoint.params
    ? { params: Promise.resolve(endpoint.params) }
    : undefined;
  return await handler(request, handlerContext);
}

function getAllowedMethods(group: HandlerGroup) {
  const methods: string[] = Object.keys(group);
  if (group.GET) methods.push("HEAD");
  methods.push("OPTIONS");
  return [...new Set(methods)];
}

export async function GET(request: Request, context: RouteContext) {
  return dispatch(request, context);
}

export async function POST(request: Request, context: RouteContext) {
  return dispatch(request, context);
}

export async function PUT(request: Request, context: RouteContext) {
  return dispatch(request, context);
}

export async function PATCH(request: Request, context: RouteContext) {
  return dispatch(request, context);
}

export async function DELETE(request: Request, context: RouteContext) {
  return dispatch(request, context);
}

export async function HEAD(request: Request, context: RouteContext) {
  const getRequest = new Request(request.url, { method: "GET", headers: request.headers });
  const response = await dispatch(getRequest, context);
  return new Response(null, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

export async function OPTIONS(_request: Request, context: RouteContext) {
  const { path } = await context.params;
  const endpoint = resolveEndpoint(path);
  const group = routeHandlers[endpoint.key];
  if (!group) return new Response(null, { status: 404 });

  const methods: string[] = Object.keys(group);
  if (group.GET) methods.push("HEAD");
  methods.push("OPTIONS");
  return new Response(null, { status: 204, headers: { Allow: [...new Set(methods)].join(", ") } });
}
