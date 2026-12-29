# Fase 2 · Comunidad Feed — QA y capturas

Revisión de la Fase 2 del programa Comunidad 2027 (blueprint §4.2): feed privado,
grupos, publicaciones, comentarios, reacciones, guardados, moderación y avisos.

- **Flag**: `FEATURE_DK_COMMUNITY` (variable `NEXT_PUBLIC_FEATURE_DK_COMMUNITY`,
  `NEXT_PUBLIC_FEATURE_DK_COMMUNITY=""` en `.env.example`). **Apagado por defecto.**
- **Identidad**: `Customer` (la de `/mi-cuenta` y `Membership`), nunca `User`.
- **Plan real**: `camino-completo`; la capacidad que abre el feed es
  `COMMUNITY_ACCESS` (Fase 1), leída de `PlanEntitlement`.
- **Feed público**: no existe. No hay ruta ni API sin sesión.

Con el flag apagado, `/mi-cuenta/comunidad*` redirige a `/mi-cuenta` y
`/api/community/*` responde `403 FEATURE_DISABLED`: activar el feed es una
decisión de configuración en Vercel, no un despliegue.

---

## 1. Alcance entregado

**Modelos** (`prisma/schema.prisma`, aditivo): `CommunityGroup`, `GroupMembership`,
`Post`, `PostMedia`, `Comment`, `Reaction`, `SavedPost`, `ContentReport`,
`UserBlock`, `CommunityNotification` + 9 enums de dominio. Los contadores
(`commentCount`, `reactionCount`, `memberCount`) viven en la fila para que el
feed no agregue por publicación.

**Rutas** (todas privadas, todas detrás del flag + sesión + `COMMUNITY_ACCESS`):

| Ruta | Qué hace |
| --- | --- |
| `/mi-cuenta/comunidad` | Feed general, caja de publicación, tus grupos |
| `/mi-cuenta/comunidad/grupos` | Listado de grupos, unirse, crear grupo |
| `/mi-cuenta/comunidad/grupos/[slug]` | Un grupo y su feed |
| `/mi-cuenta/comunidad/publicaciones/[id]` | Publicación + conversación |

**APIs** (registradas en el catch-all `app/api/[...path]/route.ts`):

`GET /api/community/feed` · `GET|POST /api/community/posts` ·
`GET|PATCH|DELETE /api/community/posts/[id]` ·
`GET|POST /api/community/posts/[id]/comments` ·
`POST|DELETE /api/community/posts/[id]/reactions` ·
`POST|DELETE /api/community/posts/[id]/save` · `GET|POST /api/community/groups` ·
`GET /api/community/groups/[id]` (acepta id o slug) ·
`POST|DELETE /api/community/groups/[id]/join` · `POST /api/community/reports` ·
`GET|POST|DELETE /api/community/blocks` · `GET|PATCH /api/community/notifications`.

---

## 2. Checklist QA Fase 2

> El `docs/references/dk2027/apendice_operativo.md` no existe en este checkout
> ni en el `main` de la organización, así que el checklist se deriva del alcance
> de la Fase 2 indicado en la instrucción. Si el apéndice tiene puntos extra,
> se añaden sin tocar el código.

| # | Punto | Resultado | Evidencia |
| --- | --- | --- | --- |
| 1 | Flag apagado ⇒ rutas inexistentes y API 403 | ✅ | `community-access` (flag → `FEATURE_DISABLED`), `community-api` (403 antes de tocar datos) |
| 2 | Sin sesión ⇒ 401 / redirección con `callbackUrl` | ✅ | `community-access`, `community-api` |
| 3 | Sin `COMMUNITY_ACCESS` ⇒ muro con CTA a la membresía | ✅ | captura `sin-membresia-1440` / `sin-membresia-360` |
| 4 | Identidad `Customer` en todas las consultas | ✅ | `customerId` en modelos y servicios; sin `User` en `lib/community/*` |
| 5 | El feed no se cachea ni es público | ✅ | `Cache-Control: no-store` en feed, listados y detalle |
| 6 | Bloqueos ocultan en ambas direcciones | ✅ | `community-feed` (where + `postViewDenial`), `community-moderation` |
| 7 | Grupos `PRIVATE` no se filtran a quien no pertenece | ✅ | `community-groups` (listado y detalle → 404), feed de grupo vacío |
| 8 | Publicar valida vacío, 2 000 caracteres y 4 adjuntos | ✅ | `community-posts`, `community-api` (400) |
| 9 | Publicar en grupo exige pertenencia | ✅ | `community-posts` (403 `NOT_GROUP_MEMBER`) |
| 10 | Editar/retirar solo la autora; retirar es baja lógica | ✅ | `community-posts` (`REMOVED` deja de verse) |
| 11 | Comentar suma contador y avisa a la autora, nunca a sí misma | ✅ | `community-posts`, `community-api` |
| 12 | Reacciones: una por persona, alternar, contador exacto | ✅ | `community-posts` (suma / misma retira / cambio no mueve) |
| 13 | Guardar es idempotente | ✅ | `community-posts` |
| 14 | 3 reportes de personas distintas ocultan el contenido | ✅ | `community-moderation` (umbral, aviso único, duplicados no inflan) |
| 15 | No se puede reportar lo propio ni bloquearse a sí misma | ✅ | `community-moderation`, `community-api` |
| 16 | Grupos: unirse idempotente, privado rechazado, autora no sale | ✅ | `community-groups` |
| 17 | Avisos: listado con no leídos y marcado como leído | ✅ | `community-api`, `community-notifications` (vía `listNotifications`) |
| 18 | Responsive 360 / 768 / 1440 sin scroll horizontal | ✅ | 17 capturas; `overflowX` verificado en cada una |
| 19 | Accesibilidad: `aria-pressed`, etiquetas, `sr-only` | ✅ | botones de reacción y guardado con estado; formularios con `label` |
| 20 | No tocar Cozy, booking, Stripe, agenda, tienda, paola, akashicos | ✅ | 7 archivos modificados, todos aditivos (ver §5) |
| 21 | `npm run build` / `npx tsc --noEmit` / `npm test` | ✅ | build OK; tsc 0 errores; **243/243** tests (156 base + 87 nuevos) |

---

## 3. Capturas

Todas en `docs/reviews/comunidad-fase-2/` (360 / 768 / 1440):

| Pantalla | Archivos |
| --- | --- |
| Feed general | `feed-360.jpg` · `feed-768.jpg` · `feed-1440.jpg` |
| Grupos | `grupos-360.jpg` · `grupos-768.jpg` · `grupos-1440.jpg` |
| Un grupo (`lunas-nuevas`) | `grupo-lunas-360.jpg` · `grupo-lunas-768.jpg` · `grupo-lunas-1440.jpg` |
| Publicación + comentarios | `publicacion-360.jpg` · `publicacion-768.jpg` · `publicacion-1440.jpg` |
| Mi Cuenta con acceso al círculo | `cuenta-360.jpg` · `cuenta-768.jpg` · `cuenta-1440.jpg` |
| Muro sin membresía | `sin-membresia-360.jpg` · `sin-membresia-1440.jpg` |

**Cómo se generaron (transparencia).** Este entorno no tiene `DATABASE_URL` y no
puede descargar los motores de Prisma (`binaries.prisma.sh` está bloqueado), así
que el cliente generado no puede abrir PostgreSQL. Para revisar la UI se levantó
`next dev` con `NEXT_PUBLIC_FEATURE_DK_COMMUNITY=1`, una sesión de clienta
firmada con `AUTH_SECRET` local y una **base en memoria temporal** que ocupó el
lugar de `lib/prisma.ts`. Esa base y el archivo se retiraron al terminar: el árbol
versionado no contiene nada de eso (verificado con `git status`). Lo que se captura
son las páginas reales —gate, servicios, mapeos y componentes— sirviendo datos de
ejemplo. Chromium headless a 360/768/1440; el header fijo se ancla al inicio del
documento para que la captura de página completa no lo repita a media página.

Para verlo con datos reales: `npm run db:push`, `npm run seed:entitlements`, una
`Membership` `ACTIVE` del plan `camino-completo` y el flag encendido.

---

## 4. Decisiones de diseño

1. **Una sola definición de visibilidad.** `buildPostWhere` y `postViewDenial`
   (`lib/community/feed.ts`) son funciones puras: el feed, el detalle, los
   comentarios y las reacciones usan la misma regla, así que nunca se
   contradicen.
2. **El feed general muestra lo de tus grupos.** Una publicación `GROUP` aparece
   en el feed si perteneces a ese grupo; las de grupos públicos ajenos se leen
   dentro del grupo, no en el feed general (evita que un grupo abierto inunde el
   círculo). El feed de un grupo nunca se sirve a quien no puede entrar.
3. **Privacidad del perfil.** Un `MemberProfile` con visibilidad `PRIVATE` se
   pinta como «Miembro de la comunidad» para las demás (ver captura del feed: la
   publicación de Marta). La autora siempre se ve a sí misma.
4. **Moderación por umbral, no por juicio automático.** Tres reportes abiertos de
   personas distintas ocultan el contenido y avisan a su autora; reportar a una
   persona nunca oculta su cuenta (eso lo decide una moderadora humana).
5. **Bajas lógicas.** Retirar una publicación es `REMOVED`, no `DELETE`: los
   comentarios, reacciones y reportes ya registrados siguen siendo coherentes.

---

## 5. Archivos tocados fuera de lo nuevo

Solo cambios aditivos, ninguno cambia comportamiento existente:

- `prisma/schema.prisma`: modelos/enums de Fase 2 + relaciones en `Customer`.
- `lib/features.ts`: nueva clave `FEATURE_DK_COMMUNITY` (las de Fase 1 intactas).
- `lib/api-client.ts`: nuevo objeto `communityApi` al final del archivo.
- `app/api/[...path]/route.ts`: 12 handlers nuevos + `resolveCommunityEndpoint`.
- `app/mi-cuenta/page.tsx`: pasa `communityFeedEnabled` al panel.
- `components/dk/account/account-panel.tsx`: tarjeta «El círculo» cuando el flag
  está encendido (sin flag, la Fase 1 se pinta igual que antes).
- `.env.example`: nueva variable documentada.

---

## 6. Límites conocidos (Fase 3)

- Guardar una publicación funciona, pero **no hay listado de guardados**: la
  Fase 2 no define ruta ni API para ello.
- Los adjuntos se aceptan por API (`media` con URL); el composer de la Fase 2 no
  sube archivos.
- Los comentarios no se editan ni se borran; solo se moderan (ocultar al umbral).
- No hay notificación por correo ni push: los avisos son la campanita del feed.
- No existe panel de moderación: los reportes se registran con estado `OPEN` para
  que la Fase 3 los atienda.
