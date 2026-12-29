# Fase 2 · Comunidad Feed — QA, capturas e iteración 2

> **Nota posterior (29 dic 2026).** El cron del resumen de actividad pasó de
> horario a **diario** (`0 12 * * *`) por el límite del plan Hobby de Vercel,
> que solo admite una ejecución al día por cron. Donde este informe dice
> «cron horario» o «un correo por hora» hay que leer «cron diario» y «un correo
> al día». La consulta del resumen nunca se limitó a la última hora: cada pasada
> toma los avisos con `emailedAt = null`, así que no se pierde actividad; la
> clave `digest:<cliente>:<hora>` sigue sirviendo de idempotencia. El cambio se
> hizo en `vercel.json` y en comentarios, sin tocar la lógica.

Revisión de la Fase 2 del programa Comunidad 2027: feed privado, grupos,
publicaciones, comentarios, reacciones, guardados, moderación con filtro previo,
avisos y operación (invitaciones, lista de espera y permisos de moderación).

Esta es la **iteración 2** sobre el PR #2: no se cerró ni se descartó nada; la
rama parte de `1b59ce8` (Fase 1 desplegada) y se aplicaron los ocho deltas del
Apéndice Operativo más el bloque operativo del §3.

- **Flags**: solo servidor, en `lib/features.ts`, sin `NEXT_PUBLIC_`, parser
  estricto `true|false`, **apagados por defecto**.
- **Identidad**: `Customer` (la de `/mi-cuenta` y `Membership`), nunca `User`.
- **Plan real**: `camino-completo`; la capacidad que abre el feed es
  `COMMUNITY_ACCESS` (Fase 1), leída de `PlanEntitlement`.
- **Feed público**: no existe. No hay ruta ni API sin sesión.

Con `FEATURE_DK_COMMUNITY=false`, `/mi-cuenta/comunidad*` redirige a
`/mi-cuenta` y `/api/community/*` responde `403 FEATURE_DISABLED`: abrir el feed
es una decisión de configuración en Vercel, no un despliegue.

---

## 1. Los ocho deltas, con su evidencia

| # | Delta pedido | Cómo quedó | Dónde se comprueba |
| --- | --- | --- | --- |
| a | Flags solo server-side, parser estricto, defaults en `false`, `FEATURE_DK_MODERATION` | `lib/features.ts` expone ocho claves (`FEATURE_DK_*`), ninguna con `NEXT_PUBLIC_`. `parseFeatureFlag` acepta solo `true`/`false` (recortando espacios y sin importar mayúsculas); `1`, `si`, vacío o un typo quedan en `false` y dejan aviso en el log. Los alias antiguos (`NEXT_PUBLIC_*`) se leen como compatibilidad temporal para no apagar la Fase 1 durante el cambio | `tests/community-flags.test.mjs` (9), `tests/community-access.test.mjs` (flag + alias) |
| b | `PENDING` en el enum + `moderationReason`, `moderatedBy`, `moderatedAt`, `appealStatus` | `ContentStatus` gana `PENDING` y `AppealStatus` (`NONE/REQUESTED/UPHELD/OVERTURNED`); `Post` y `Comment` guardan motivo, quién decidió, cuándo y apelación; `ContentReport` gana resolución (`resolvedBy/resolvedAt/resolutionNote`) | `prisma/schema.prisma`, `tests/community-moderation-flow.test.mjs`, `tests/community-moderation.test.mjs` |
| c | Filtro previo (spam, enlaces, insultos, PII, frecuencia) ⇒ `PENDING`; ocultar solo amenazas/PII/riesgo alto; **fuera la regla de 3 reportes** | `lib/community/moderation-policy.ts` es puro y decide `PUBLISH` / `PENDING` / `HIDE`. Amenaza explícita o datos personales ⇒ `HIDDEN` inmediato (la fila se conserva como evidencia); spam con enlace, tres enlaces, enlace repetido o acortador, insultos, exceso de frecuencia (6 posts/hora, 20 comentarios/hora) y duplicado ⇒ `PENDING`. `REPORT_AUTO_HIDE_THRESHOLD` se eliminó: reportar ya no cambia visibilidad | `tests/community-filter.test.mjs` (12), `tests/community-moderation.test.mjs` («tres reportes ya NO ocultan») |
| d | Validación server-side de tipo/tamaño + subida a Blob | `lib/community/media.ts` valida MIME permitido (JPG/PNG/WebP), tope de 5 MB y **contenido real por magic bytes**; `POST /api/community/media` guarda con `storeUpload` (Vercel Blob o disco en desarrollo) y devuelve la URL definitiva. Sin `BLOB_READ_WRITE_TOKEN` en producción responde 503 y el composer no sube nada. El composer ya no acepta URLs escritas a mano | `tests/community-media.test.mjs` (5), QA de API (400 `NOT_AN_IMAGE` con un GIF disfrazado de JPG) |
| e | UI para responder comentario (`parentId`) | `comment-section.tsx` agrupa por `parentId`, anida respuestas a un nivel, muestra «Respondiendo a …» y envía `parentId`. Un comentario en revisión únicamente lo ve su autora, marcado | `tests/community-moderation-flow.test.mjs` («responder guarda el parentId»), captura `publicacion-*` |
| f | Resend: correos agrupados por hora (respuesta y aviso de moderación) | `lib/community/email.ts` + `EmailOutbox` con clave de idempotencia y backoff (1/5/15/60/240 min). Actividad social: **un resumen por persona y hora**, solo con `MemberProfile.emailActivityOptIn`. Moderación: aviso transaccional inmediato, independiente del opt-in y sin datos de quien reportó. Cron horario `GET /api/cron/community-digest` (`0 * * * *`) protegido con `CRON_SECRET` | `tests/community-email.test.mjs` (10), `emails/CommunityActivityDigest.tsx`, `emails/CommunityModerationNotice.tsx` |
| g | Código `SESSION_EXPIRED` para sesión vencida | `lib/customer-auth.ts` distingue `none` / `expired` / `valid`; la guardia responde `401 SESSION_EXPIRED` (con cookie vencida) y `401 SESSION_REQUIRED` (sin cookie) | `tests/community-access.test.mjs`; QA de API con cookie expirada |
| h | Naming: `CommunityGroup` es grupo de feed; los Círculos son `Circle` en Fase 3 | Comentario explícito en el modelo y en `lib/community/groups.ts`; el seed crea «conversaciones abiertas» como grupos de feed, no como Círculos. El panel no promete sesiones, aforo ni zona horaria | `prisma/schema.prisma` (`model CommunityGroup`), `docs/` |

### §3 · Operación de la comunidad

| Pieza | Qué hace | Evidencia |
| --- | --- | --- |
| Posts semilla de Paola | `npm run seed:community` siembra 5 publicaciones de bienvenida y 3 conversaciones abiertas (Círculo de Luna, Runas del día, Primeros pasos). Idempotente por autora+texto y `slug`; `--dry-run` para revisar | `scripts/seed-community.mjs` |
| Invitaciones de un solo uso | Enlace atado a un correo, vigencia de 7 días, **solo se guarda el hash** del token; se consume una vez y el correo debe coincidir con la sesión. Página de canje en `/mi-cuenta/comunidad/entrar?invitacion=…` (pide sesión, no membresía: para eso existe la invitación) | `lib/community/invites.ts`, `tests/community-invites.test.mjs` (9), captura `invitacion-*` |
| Lista de espera | `POST /api/community/waitlist` público (solo flag encendido): correo + nota opcional, idempotente. `GET` para el panel | `lib/community/waitlist.ts`, `tests/community-invites.test.mjs`, QA de API (201) |
| Permisos de moderador limitados | `CommunityModerator` concede ver cola, ocultar/restaurar y resolver apelaciones; **no** permite ver quién reportó, cambiar planes, cobrar, borrar cuentas ni conceder permisos. Se revoca sin tocar la cuenta y se reactiva sin duplicar filas | `lib/community/moderators.ts`, `tests/community-moderators.test.mjs` (7) |

---

## 2. Alcance entregado

**Modelos** (`prisma/schema.prisma`, aditivo): `CommunityGroup`, `GroupMembership`,
`Post`, `PostMedia`, `Comment`, `Reaction`, `SavedPost`, `ContentReport`,
`UserBlock`, `CommunityNotification`, `CommunityInvite`, `CommunityWaitlist`,
`CommunityModerator`, `EmailOutbox` + enums de dominio (incluye `PENDING` y
`AppealStatus`).

**Rutas** (privadas salvo la lista de espera):

| Ruta | Qué hace |
| --- | --- |
| `/mi-cuenta/comunidad` | Feed general, caja de publicación con imágenes, tus grupos |
| `/mi-cuenta/comunidad/grupos` | Listado de grupos, unirse, crear grupo |
| `/mi-cuenta/comunidad/grupos/[slug]` | Un grupo y su feed |
| `/mi-cuenta/comunidad/publicaciones/[id]` | Publicación + conversación con respuestas |
| `/mi-cuenta/comunidad/entrar` | Canje de invitación (sesión, sin membresía) |
| `/mi-cuenta/perfil` | Perfil extendido + opt-in de correos de actividad |

**APIs** (registradas en el catch-all `app/api/[...path]/route.ts`):

`GET /api/community/feed` · `GET|POST /api/community/posts` ·
`GET|PATCH|DELETE /api/community/posts/[id]` ·
`GET|POST /api/community/posts/[id]/comments` ·
`POST|DELETE /api/community/posts/[id]/reactions` ·
`POST|DELETE /api/community/posts/[id]/save` ·
`POST /api/community/posts/[id]/appeal` · `GET|POST /api/community/groups` ·
`GET /api/community/groups/[id]` · `POST|DELETE /api/community/groups/[id]/join` ·
`POST /api/community/reports` · `GET|POST|DELETE /api/community/blocks` ·
`GET|PATCH /api/community/notifications` · `POST /api/community/media` ·
`GET /api/community/moderation/queue` · `POST /api/community/moderation/decision` ·
`POST /api/community/moderation/appeals` · `GET|POST /api/community/invites` ·
`POST /api/community/invites/redeem` · `GET|POST /api/community/waitlist` ·
`GET|POST|DELETE /api/community/moderators` · `GET /api/cron/community-digest`.

Autorización: el panel de comunidad usa el recurso `community` de la matriz
(`ADMIN`); la moderación acepta además a una `Customer` con permiso vigente.

---

## 3. Checklist QA Fase 2 (iteración 2)

> `docs/references/dk2027/` no existe en este checkout ni en el `main` de la
> organización, así que el checklist se deriva del Apéndice Operativo entregado
> por la clienta (ocho deltas + §3 operativo).

| # | Punto | Resultado | Evidencia |
| --- | --- | --- | --- |
| 1 | Flags solo servidor, `true|false`, apagados por defecto | ✅ | `community-flags` (9) |
| 2 | `FEATURE_DK_COMMUNITY=false` ⇒ rutas a `/mi-cuenta` y API 403 | ✅ | `community-access`, `community-api` |
| 3 | Sin sesión ⇒ 401 `SESSION_REQUIRED`; vencida ⇒ 401 `SESSION_EXPIRED` | ✅ | `community-access`, QA de API |
| 4 | Sin `COMMUNITY_ACCESS` ⇒ muro con CTA a la membresía | ✅ | `sin-membresia-*` (capturas de la iteración 1, sin cambios de UI) |
| 5 | Filtro: amenaza/PII ⇒ oculto inmediato; spam/enlaces/insultos/frecuencia/duplicado ⇒ revisión | ✅ | `community-filter` (12) |
| 6 | El filtro **nunca borra**: la fila y su texto se conservan | ✅ | `community-moderation-flow` («amenaza … sin borrar») |
| 7 | Tres reportes ya no ocultan; decide una persona | ✅ | `community-moderation` |
| 8 | Decisión humana registra motivo/quién/cuándo y cierra reportes | ✅ | `community-moderation` |
| 9 | Apelación: solo autora, 15 días, una vez, `OVERTURNED` republica | ✅ | `community-moderation` |
| 10 | `PENDING`/`HIDDEN` visibles solo para su autora, con motivo y apelación | ✅ | `community-moderation-flow`, captura `feed-*` |
| 11 | Comentario en revisión no suma contador ni avisa a la autora del post | ✅ | `community-moderation-flow` |
| 12 | Responder un comentario guarda `parentId` y se pinta anidado | ✅ | `community-moderation-flow`, captura `publicacion-*` |
| 13 | Media: tipo/tamaño/magic bytes en servidor; composer sube, no pega URLs | ✅ | `community-media`, QA de API |
| 14 | Correo de actividad agrupado por hora, con opt-in | ✅ | `community-email` |
| 15 | Aviso de moderación inmediato, sin datos de quien reportó | ✅ | `community-email` |
| 16 | Reintentos con backoff y sin duplicados (idempotencia) | ✅ | `community-email` |
| 17 | Invitación de un solo uso, ligada a correo, 7 días, token hasheado | ✅ | `community-invites`, captura `invitacion-*` |
| 18 | Lista de espera idempotente y sin datos de más | ✅ | `community-invites`, QA de API |
| 19 | Permisos de moderador acotados y revocables | ✅ | `community-moderators` |
| 20 | Bloqueos en ambas direcciones; grupos `PRIVATE` sin filtrar; altas/bajas lógicas; reacciones y guardados idempotentes | ✅ | `community-feed`, `community-groups`, `community-posts` |
| 21 | Responsive 360 / 768 / 1440 sin scroll horizontal | ✅ | 24 capturas; `overflowX` medido en cada una |
| 22 | `npm run build` / `npx tsc --noEmit` / `npm test` | ✅ | build OK; tsc 0 errores; **306/306** tests |
| 23 | No tocar Cozy, booking, Stripe, agenda, tienda, paola, akashicos | ✅ | cambios aditivos (ver §6) |

---

## 4. Capturas

Todas en `docs/reviews/comunidad-fase-2/` (360 / 768 / 1440):

| Pantalla | Archivos |
| --- | --- |
| Feed general (con publicación en revisión y aviso de apelación) | `feed-360.jpg` · `feed-768.jpg` · `feed-1440.jpg` |
| Publicación + conversación con respuesta anidada | `publicacion-360.jpg` · `publicacion-768.jpg` · `publicacion-1440.jpg` |
| Canje de invitación | `invitacion-360.jpg` · `invitacion-768.jpg` · `invitacion-1440.jpg` |
| Perfil con opt-in de correos de actividad | `perfil-360.jpg` · `perfil-768.jpg` · `perfil-1440.jpg` |
| Grupos | `grupos-360.jpg` · `grupos-768.jpg` · `grupos-1440.jpg` |
| Un grupo (`lunas-nuevas`) | `grupo-lunas-360.jpg` · `grupo-lunas-768.jpg` · `grupo-lunas-1440.jpg` |
| Mi Cuenta con acceso al círculo | `cuenta-360.jpg` · `cuenta-768.jpg` · `cuenta-1440.jpg` |
| Muro sin membresía | `sin-membresia-360.jpg` · `sin-membresia-1440.jpg` |

**Cómo se generaron (transparencia).** Este entorno no tiene `DATABASE_URL` y no
alcanza `binaries.prisma.sh`, así que el cliente generado no puede abrir
PostgreSQL. Para revisar la UI se levantó `next dev` con los seis flags de la
Fase 2 en `true`, una sesión de clienta firmada con `AUTH_SECRET` local y una
**base en memoria temporal** que ocupó el lugar de `lib/prisma.ts` durante las
capturas. Ese archivo y el doble se retiraron al terminar (`git status` limpio de
ambos). Lo que se captura son las páginas reales —guardias, servicios, mapeos y
componentes— sirviendo datos de ejemplo. Chromium headless a 360/768/1440; el
header fijo se ancla al inicio del documento para que la captura de página
completa no lo repita.

**QA de API ejecutado contra el mismo servidor** (sesión válida salvo donde se
indica):

| Petición | Respuesta |
| --- | --- |
| `GET /api/community/feed` sin cookie | `401 SESSION_REQUIRED` |
| `GET /api/community/feed` con cookie vencida | `401 SESSION_EXPIRED` |
| `GET /api/community/feed?limit=2` con sesión | `200` con la publicación propia en `PENDING` incluida |
| `POST /api/community/posts/p1/appeal` (post ajeno) | `403 FORBIDDEN` |
| `POST /api/community/media` sin archivo | `400 NO_FILE` |
| `POST /api/community/media` con un GIF disfrazado de JPG | `400 NOT_AN_IMAGE` |
| `POST /api/community/waitlist` (público) | `201` alta idempotente |
| `POST /api/community/invites/redeem` con token inexistente | `404 NOT_FOUND` |
| `GET /api/community/moderation/queue` sin permiso | `403 MODERATOR_REQUIRED` |
| `GET /api/community/invites` sin sesión | `401` |

---

## 5. Decisiones de diseño

1. **Una sola definición de visibilidad.** `buildPostWhere` y `postViewDenial`
   (`lib/community/feed.ts`) son puras: feed, detalle, comentarios y reacciones
   usan la misma regla, así que nunca se contradicen. Lo propio en `PENDING` o
   `HIDDEN` se muestra a su autora dentro del feed con el motivo y el botón de
   apelar.
2. **Reportar no sentencia.** El contador de reportes ordena la cola, no cambia
   la visibilidad. Ocultar de inmediato es competencia del filtro y solo ante
   amenaza, datos personales o riesgo alto; el resto lo decide una persona.
3. **El aviso de moderación es transaccional.** No depende del opt-in de
   actividad y no revela quién reportó. La actividad social se agrupa por hora
   para no convertir la comunidad en una fuente de notificaciones.
4. **Las invitaciones no son membresías.** Abren la puerta registrada (correo
   concreto, un solo uso, 7 días) pero no conceden `COMMUNITY_ACCESS`: eso sigue
   siendo la membresía anual de Fase 1.
5. **La moderación no es administración.** El permiso es una fila aparte,
   revocable, con límites declarados en el código y sin acceso al dashboard.

---

## 6. Archivos tocados fuera de lo nuevo

Cambios aditivos; ninguno altera Cozy, booking, Stripe, agenda, tienda, paola ni
akashicos:

- `prisma/schema.prisma`: modelos/enums de Fase 2 + campos de moderación + tres
  modelos operativos + `EmailOutbox`.
- `lib/features.ts`: reescrito a flags de servidor con parser estricto (ocho
  claves). Las páginas de Fase 1 pasan a `FEATURES.FEATURE_DK_MEMBER_PROFILE`.
- `lib/customer-auth.ts`: `inspectSessionToken` / `getCustomerSessionState`
  (aditivo; la verificación de siempre queda igual).
- `lib/rbac-config.ts`: recurso `community` (solo `ADMIN`) para la operación.
- `lib/member-profile.ts`, `app/api/mi-cuenta/perfil/*`, `member-profile-form.tsx`:
  campo `emailActivityOptIn` (opt-in de correos).
- `lib/api-client.ts`: `communityApi` gana `uploadMedia`, `redeemInvite`,
  `appealPost`, `moderationQueue` y `moderate`.
- `app/api/[...path]/route.ts`: diez handlers nuevos.
- `vercel.json`: cron horario `/api/cron/community-digest`.
- `.env.example`: los ocho flags de servidor + `PAOLA_EMAIL`.

---

## 7. Cómo aplicarlo (orden exacto)

```bash
npx prisma generate          # tipos con PENDING, moderación y los modelos nuevos
npm run db:push              # aplica el esquema a PostgreSQL
npm run seed:entitlements    # catálogo de capacidades (Fase 1)
npm run seed:community       # 5 posts de bienvenida + 3 conversaciones abiertas
```

Y en Vercel, cuando la clienta decida abrir:

```
FEATURE_DK_MEMBER_PROFILE=true
FEATURE_DK_COMMUNITY=true
FEATURE_DK_MODERATION=true
FEATURE_DK_GROUPS=true
FEATURE_DK_NOTIFICATIONS=true
FEATURE_DK_MEDIA=true        # requiere BLOB_READ_WRITE_TOKEN
CRON_SECRET=<aleatorio>      # autoriza /api/cron/community-digest
```

---

## 7 bis. `seed:community` · cómo saber qué está sembrado

El seed es **idempotente**: reconoce cada publicación por autora + texto y cada
grupo por su `slug`. Por eso un segundo run informa «0 nuevas» cuando el
contenido ya estaba; no es un fallo ni un permiso que falte. A partir de ahora el
script lo dice con números:

```bash
npm run seed:community                     # siembra lo que falte
npm run seed:community -- --report         # solo lee: base, autora, inventario y qué haría
npm run seed:community -- --reset --yes    # borra SOLO lo que creó este seed y vuelve a sembrar
```

Qué imprime cada modo:

- `base: <host>/<db>` — contra qué base está hablando (la confusión habitual es
  estar mirando otra).
- `autora: Nombre <correo> · id …` — la `Customer` que publica.
- `inventario previo: 5/5 publicaciones de bienvenida · 3/3 grupos · 3/3 aperturas de grupo`.
- `creadas: 0 publicaciones de bienvenida · 0 grupos nuevos con 0 publicaciones de apertura`
  seguido de «nada que hacer: el contenido de apertura ya estaba sembrado».

`--reset` solo borra las filas de este seed (los cinco textos de bienvenida, las
tres aperturas y los grupos `circulo-de-luna`, `runas-del-dia`,
`primeros-pasos` **si quedaron sin publicaciones y sin miembros**). Nunca toca
publicaciones de clientas ni grupos con conversación. Exige `--yes`.

**El seed no mira los flags.** Siembra con `FEATURE_DK_*` apagado; lo que no
hace es dar acceso. Para ver el contenido en la app hacen falta las tres cosas:

1. `FEATURE_DK_COMMUNITY=true` (y, si se quiere el filtro previo, `FEATURE_DK_MODERATION=true`).
2. Sesión de clienta con la cuenta sembrada (`PAOLA_EMAIL` debe ser una
   **`Customer`**; el correo de una `User` del equipo no sirve).
3. Membresía vigente con `COMMUNITY_ACCESS` — se otorga a mano en
   `/dashboard/membresias` («Alta manual»), que es lo que convierte el correo en
   miembro activo.

Comprobación sin tocar nada (SQL de solo lectura):

```sql
-- Muro general y aperturas por grupo
SELECT count(*) FILTER (WHERE "groupId" IS NULL)     AS muro,
       count(*) FILTER (WHERE "groupId" IS NOT NULL) AS en_grupos
FROM "Post" WHERE status = 'PUBLISHED';

SELECT slug, name FROM "CommunityGroup" ORDER BY name;

-- La cuenta que siembra y si tiene acceso
SELECT c.email, c.name, m.status, m."endsAt"
FROM "Customer" c
LEFT JOIN "Membership" m ON m."customerId" = c.id
WHERE lower(c.email) = lower('admin@dharmakadabra.com');
```

Si el inventario dice 5/5 y 3/3 y aun así no se ve nada, el problema no es el
seed: es flag, sesión o membresía (los tres puntos de arriba).

---

## 8. Límites conocidos (siguiente iteración / Fase 3)

- **Panel de moderación**: la API (`queue`, `decision`, `appeals`) y los permisos
  están listos y probados, pero la pantalla del dashboard es de la fase del panel
  administrativo (§8 del Apéndice). Hoy se opera con la API.
- **Lista de espera sin landing pública**: la API existe; la página pública llega
  con la portada de comunidad de Fase 3.
- **`Circle`** (sesiones, aforo, zona horaria, recordatorios) es un modelo aparte
  de Fase 3; `CommunityGroup` no se reutiliza para eso.
- No hay listado de guardados ni edición/borrado de comentarios (fuera del
  alcance de esta fase).
- `prisma db push` y `prisma generate` deben correrlos el Ingeniero: en este
  entorno los binarios de Prisma no son accesibles. El árbol versionado no
  incluye el cliente generado.
