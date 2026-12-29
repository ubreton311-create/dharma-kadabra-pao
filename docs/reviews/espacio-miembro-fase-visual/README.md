# Fase visual · Espacio de miembro y dashboard ampliado

**Rama:** `arena/f1bad7b5-dharma-kadabra-pao` · **Base:** `main @ 7c63a6e` (Fase 2 ya fusionada)
**Alcance:** interfaz de `/mi-cuenta` y cuatro secciones nuevas del dashboard. Sin activar flags en producción, sin tocar Cozy (backend), booking, Stripe, agenda, tienda, paola ni akashicos.

---

## 1. Qué se entrega

| Antes | Ahora |
| --- | --- |
| `/mi-cuenta` con tarjetas sueltas y saludo duplicado | Hub con navegación persistente y seis tarjetas: membresía, próximo encuentro, Cozy, Academia, Bitácora y perfil |
| Solo `comunidad` y `perfil` dentro de mi cuenta | Ocho secciones navegables: Inicio · Comunidad · Círculos · Cozy · Academia · Bitácora · Notificaciones · Privacidad |
| Comunidad sin Círculos ni filtros | Sub-navegación Feed · Grupos · Círculos, filtros del feed y estado `PENDING`/apelación con estilo DK |
| Dashboard sin comunidad ni reportes | Cuatro secciones nuevas: Comunidad/Moderación, Membresías (alta manual), Academia y Reportes |
| Estados de carga genéricos | Esqueletos por ruta, estados vacíos y errores con microcopy sereno en español |

**Nada de esto enciende flags.** Las páginas de miembro piden sesión de `Customer`; lo que depende de la base de datos (feed, avisos, moderación, membresías) sigue detrás de `FEATURE_DK_*` y de `COMMUNITY_ACCESS`, ambos apagados por defecto.

---

## 2. Mapa de rutas

```
/mi-cuenta                         hub (MemberShell + 6 tarjetas + tus sesiones)
/mi-cuenta/comunidad               feed (Fase 2) + nav de miembro + Círculos en la sub-nav
/mi-cuenta/comunidad/circulos      NUEVA · calendario de 8 círculos, próxima sesión, consigna
/mi-cuenta/cozy                    NUEVA · conversación, fuentes citadas, consentimiento de memoria
/mi-cuenta/academia                NUEVA · 3 cursos, 12 lecciones, avance
/mi-cuenta/bitacora                NUEVA · consigna del día, entradas, racha
/mi-cuenta/notificaciones          NUEVA · avisos del círculo + «marcar todo como leído»
/mi-cuenta/privacidad              NUEVA · qué se comparte, qué guarda Cozy, borrado local
/mi-cuenta/loading.tsx             NUEVO · esqueleto del espacio
/dashboard/comunidad               NUEVA · cola de moderación, apelaciones, invitaciones, espera
/dashboard/membresias              NUEVA · vigencia + alta manual de un año
/dashboard/academia                NUEVA · catálogo editorial y estado del flag
/dashboard/reportes                NUEVA · cifras del negocio y de la comunidad
```

---

## 3. Detalle por sección

### 3.1 `MemberShell` y la navegación

- `components/dk/member/member-shell.tsx` (servidor) + `member-nav.tsx` (cliente): carril lateral de 228 px en escritorio, fila desplazable en móvil, migas solo cuando no es la portada.
- La sección activa se resuelve con `lib/member/nav.ts → memberSectionFor`: **prefijo más largo**, así `/mi-cuenta/comunidad/circulos` marca Círculos y no Comunidad.
- El contador de avisos se calcula en el servidor (`loadNotifications`) y se pasa ya resuelto; con flags apagados vale 0 y no se pinta.
- En la comunidad, `CommunityShell` monta la misma navegación en variante `strip` para no meter un carril dentro de una página a todo lo ancho. La sub-nav Feed · Grupos · **Círculos** queda debajo del hero.

### 3.2 Hub `/mi-cuenta`

- Saludo por hora de Tijuana, decidido en el servidor (sin parpadeo al hidratar).
- Seis tarjetas: **membresía** (estado real y fecha de fin), **próximo encuentro** (círculo más cercano, hora local), **Cozy**, **progreso de Academia**, **última entrada de Bitácora** y **perfil**.
- Academia y Bitácora viven en el dispositivo: sus tarjetas son de cliente, muestran esqueleto hasta leer `localStorage` y nunca pintan un «aún no empezaste» falso durante el primer render.
- `AccountPanel` gana dos props: `showShortcuts={false}` y `showHeader={false}`. El hub pone su propia cabecera y sus propias acciones (`SessionActions`: reservar otra sesión, cerrar sesión), así que no hay saludo ni botones repetidos.
- Las citas siguen cargándose en el servidor y se reagendan/cancelan igual que antes.

### 3.3 Comunidad

- `feed-view`: filtros **Todo · En revisión · Con imagen · Guardadas** con contador, estado vacío propio por filtro, esqueleto al pedir «Ver más» y error en tarjeta (el contenido ya cargado permanece).
- `post-card`: el bloque de moderación explica en lenguaje llano qué pasa («solo tú puedes verla mientras el equipo la revisa») y añade la ventana de apelación (`APPEAL_WINDOW_DAYS` = 15) antes del botón.
- Se retiró una rama redundante del texto (`pending ? "esta publicación" : "esta publicación"`).

### 3.4 Círculos

- `lib/member/circles.ts`: ocho círculos con día, hora, guía, modalidad y cupo; `nextSessionAt` calcula la próxima sesión **en `America/Tijuana`, con cambio de horario de verano** (probado en marzo y noviembre).
- La página muestra la próxima sesión destacada, la **consigna del día** (determinista, cambia a medianoche local), la rejilla completa y `CircleInterest` para guardar intenciones en el dispositivo (no reserva nada: no promete lugar).
- Acceso: solo sesión. El contenido se puede leer sin membresía a propósito; el CTA dice con claridad qué se abre con ella.

### 3.5 Cozy

- Interfaz completa: burbujas, **fuentes citadas** (`SourceCitation`: origen, título, nota y enlace a la lección/círculo), panel de **consentimiento de memoria** y borrado en un paso.
- El motor de esta fase es local (`lib/member/cozy.ts`): seis temas reconocidos, respuestas breves y citas reales a Academia, Círculos, Bitácora y Comunidad. Si no reconoce el tema, lo dice y ofrece hablar con Paola; **nunca rellena con una fuente falsa**.
- Señales de riesgo (autolesión, ideación suicida) tienen respuesta propia, sin citas, con 911 y contacto humano.
- La memoria guarda **temas**, no frases: `sanitizeTopics` filtra contra el catálogo y el panel lo explica. Nada viaja al servidor.
- `FEATURE_DK_COZY_RAG` sigue en `false`: la página muestra la etiqueta «Vista previa» y lo aclara al pie. **`/api/cozy` no se tocó.**

### 3.6 Academia y Bitácora

- Academia: tres cursos, doce lecciones, 131 minutos; avance por lección, «marcar la siguiente» y reinicio. `sanitizeCompleted` descarta ids inventados, así que un `localStorage` viejo no infla el porcentaje.
- Bitácora: consigna del día, ánimo opcional, contador de palabras, racha, entradas desplegables y borrado individual o total. `sanitizeEntries` limita cuerpo (4 000), número de entradas (120), ids repetidos y fechas inválidas.
- Ambas páginas dicen en voz alta que el avance/entradas **no salen del dispositivo**.

### 3.7 Notificaciones y Privacidad

- Notificaciones lista los avisos reales con tipo, actor y enlace a la publicación; `MarkAllRead` usa `PATCH /api/community/notifications` (sin cambios de servidor). Con los flags apagados, estado vacío explicativo en lugar de lista huérfana.
- Privacidad reúne comunidad, moderación, correos, derechos, alcance de la memoria de Cozy y `LocalDataReset` para borrar bitácora, avance, memoria de Cozy y círculos guardados.

### 3.8 Dashboard

- **Comunidad/Moderación** (`/dashboard/comunidad`): cuatro cifras, cola con motivo obligatorio y decisión Publicar / Ocultar / Dejar en revisión (usa `POST /api/community/moderation/decision`), invitaciones, lista de espera y moderadoras con estado. Solo ADMIN.
- **Membresías** (`/dashboard/membresias`): activas, por cobrar, vencidas y próxima a vencer; tabla con «Registrar pago» / «Dar de baja» (lo existente) y **alta manual por correo** (server action `grantMembership`): valida rol, correo y duplicados, crea la membresía `ACTIVE` de un año con precio 0 y registra quién la hizo. No toca Stripe.
- **Academia** (`/dashboard/academia`): catálogo, totales y orden de lecciones; aviso de que el contenido es editorial del repositorio hasta que exista modelo propio.
- **Reportes** (`/dashboard/reportes`): clientas, membresías vigentes, citas de 30 días, reportes abiertos, feed (visibles/revisión/ocultas), invitaciones, espera y estado del sistema (base, Stripe, flags). Cada cifra ilegible se pinta «—», no «0».
- Menú: grupo nuevo **Comunidad** (Comunidad, Reportes) y entradas **Membresías** en Finanzas y **Academia** en Contenido, todas `roles: ["ADMIN"]`. `rbac-config` excluye esas rutas para `ENGINEER`, de modo que menú y middleware coinciden.

### 3.9 Identidad y accesibilidad

- Tokens alineados a la paleta fija: `#F8F4EE` crema, `#C49A5A` oro, `#2B211C` café, `#7A5A28` oro tinta; borde dorado al 28 %. Diferencias de 1–3 unidades respecto a los valores anteriores (imperceptibles, sin cambios de layout).
- `--font-runic` queda declarada con `Noto Sans Runic` y caída a Playfair: **no se empaqueta el archivo** (no hay red para añadir fuentes en esta fase). Playfair, Cormorant e Inter siguen autoalojadas como estaban.
- Contraste AA en cuerpo, etiquetas y botones; `aria-current`, `role="progressbar"` con valor, `aria-pressed` en filtros y toggles, `role="switch"` en el consentimiento, `aria-live` en la conversación.
- Movimiento: transiciones cortas y `motion-reduce:*` en las que se animan.
- Sin `dangerouslySetInnerHTML`, sin base64, sin HTML en respuestas de Cozy.

---

## 4. Pruebas y verificación

| Comprobación | Resultado |
| --- | --- |
| `npx tsc --noEmit` | 0 errores |
| `npm test` | **362/362** (306 previos + 56 nuevos) |
| `npm run build` | OK (todas las rutas nuevas registradas) |
| Capturas | **33** imágenes · 360 / 768 / 1440 · `overflow 0 px` en todas |

Nuevas suites (56 pruebas):

| Archivo | Qué fija |
| --- | --- |
| `tests/member-nav.test.mjs` (10) | Ocho secciones, rutas bajo `/mi-cuenta`, prefijo más largo, frontera de segmento, migas |
| `tests/member-circles.test.mjs` (13) | Catálogo, próxima sesión, cambio de horario (marzo y noviembre), orden, etiquetas, consigna del día |
| `tests/member-academia.test.mjs` (11) | Catálogo, porcentajes, saneado de ids, toggle, siguiente lección |
| `tests/member-journal.test.mjs` (14) | Saneado, recorte, dedupe, orden, tope, extracto, racha, id |
| `tests/member-cozy.test.mjs` (11) | Citas internas reales, sin acentos, fallback sin fuentes falsas, crisis, memoria por temas |

### Reproducir las capturas

```bash
# 1. Doble de Prisma en memoria + parche temporal de lib/prisma.ts (se retira después)
# 2. Build de QA con los flags encendidos y AUTH_SECRET de QA
AUTH_SECRET=qa-secret-123 npm run build
npx next start -p 3100 -H 0.0.0.0   # con FEATURE_DK_* = true y FEATURE_DK_COZY_RAG=false

# 3. Cookies de QA
#    dk_customer_session = base64url(JSON).HMAC-SHA256(AUTH_SECRET)
#    next-auth.session-token = encode() de next-auth/jwt con { uid: "u1", role: "ADMIN" }
# 4. Capturas
LD_LIBRARY_PATH=/tmp/shot/libs/lib node /tmp/shot/caps-member.mjs
```

`next dev` también sirve para QA de API, pero se reinicia por memoria; las capturas se hicieron contra `next start` con el build de QA.

---

## 5. Archivos

**Nuevos · librería**

```
lib/member/nav.ts          navegación y sección activa (puro)
lib/member/circles.ts      catálogo, zona horaria, próxima sesión, consigna
lib/member/academia.ts     cursos, lecciones, progreso y saneado
lib/member/journal.ts      entradas, consigna, racha, saneado
lib/member/cozy.ts         temas, respuestas, citas, memoria, copia de consentimiento
lib/dashboard/metrics.ts   cifras del panel con lecturas tolerantes a fallos
```

**Nuevos · componentes**

```
components/dk/member/member-shell.tsx      marco + carril
components/dk/member/member-nav.tsx        navegación (rail y strip)
components/dk/member/parts.tsx             tarjetas, píldoras, avance, vacío, error, esqueleto
components/dk/member/hub-cards.tsx         Academia y Bitácora del hub (cliente)
components/dk/member/circle-interest.tsx   guardar intención (cliente)
components/dk/member/cozy-chat.tsx         conversación + fuentes + consentimiento
components/dk/member/academia-view.tsx     cursos y avance
components/dk/member/journal-view.tsx      cuaderno
components/dk/member/mark-all-read.tsx     marcar avisos
components/dk/member/local-data-reset.tsx  borrado local
components/dk/member/session-actions.tsx   reservar / cerrar sesión
components/dk/member/storage.ts            acceso a localStorage con saneado
components/dashboard/stat.tsx              KPI del dashboard
components/dashboard/community-moderation.tsx  cola con decisión y motivo
components/dashboard/manual-grant.tsx      formulario de alta manual
```

**Nuevos · páginas**

```
app/mi-cuenta/loading.tsx
app/mi-cuenta/comunidad/circulos/{page,loading}.tsx
app/mi-cuenta/cozy/page.tsx
app/mi-cuenta/academia/page.tsx
app/mi-cuenta/bitacora/page.tsx
app/mi-cuenta/notificaciones/page.tsx
app/mi-cuenta/privacidad/page.tsx
app/dashboard/comunidad/view.tsx
app/dashboard/membresias/{view.tsx,actions.ts}
app/dashboard/academia/view.tsx
app/dashboard/reportes/view.tsx
```

**Modificados**

```
app/mi-cuenta/page.tsx                    hub nuevo (misma compuerta de sesión)
app/globals.css                           tokens de identidad + --font-runic
app/dashboard/[[...slug]]/page.tsx         cuatro rutas nuevas
components/dk/account/account-panel.tsx    showHeader, showShortcuts
components/dk/community/community-shell.tsx  nav de miembro + Círculos
components/dk/community/feed-view.tsx      filtros, vacíos, esqueleto, error
components/dk/community/post-card.tsx      copy de moderación y ventana de apelación
lib/navigation.ts                          Comunidad, Reportes, Membresías, Academia
lib/rbac-config.ts                         rutas nuevas excluidas de ENGINEER
```

---

## 5 bis. Fix de Vercel Hobby (cron diario)

El plan Hobby no admite crons más frecuentes que una vez al día, así que
`vercel.json` pasa el resumen de actividad de `0 * * * *` a **`0 12 * * *`**
(12:00 UTC = 05:00 en Tijuana). El de avisos de agenda ya era diario
(`0 9 * * *`): con este cambio el proyecto vuelve a estar dentro del límite de
dos crons diarios.

Sin cambios de lógica: `sendHourlyDigests` consulta **todos** los avisos con
`emailedAt = null`, no una ventana de una hora, así que una pasada diaria no
pierde actividad; el bucket horario solo se usa como clave de idempotencia. Se
actualizaron los comentarios y el microcopy que decían «por hora» (handler del
cron, `lib/community/email.ts`, plantilla del correo, `lib/features.ts`, perfil
de miembro, panel de comunidad y `.env.example`), además de una nota en el
informe de Fase 2 y la descripción del PR. Nombres de funciones y pruebas
intactos: `tsc` 0, `npm test` 362/362, `build` OK.

## 5 ter. Ajustes finos (PR visual posterior)

Revisión con las pantallas ya en producción. Cuatro cambios, todos de
presentación salvo la tarjeta de comunidad cerrada:

1. **Navegación a 1440 px.** La tira de las ocho puertas se recortaba en
   «PRIVACI…». En `MemberNav` (variante `strip`) el escritorio baja el aire
   lateral (`lg:px-2`), el interletrado (`lg:tracking-[.04em]`) y la separación
   (`lg:gap-x-1`): las ocho caben en los 920 px del contenedor de la comunidad
   (916 px de etiquetas + 28 px de huecos = 944 → ahora 912). Si algún día no
   cupieran, envuelven en una segunda línea centrada en vez de recortarse. En
   móvil sigue el carril con scroll nativo, con `snap` para que repose alineado
   y un degradado en el borde derecho que avisa de que hay más.

2. **Densidad del hub.** `MemberCard` gana una versión densa por debajo de
   `sm` (radio 20 px, `px-4 py-4`, título 1.15 rem, pie a `pt-3`) y las
   descripciones se limitan a dos líneas (`line-clamp-2`) en todos los anchos.
   Desde `sm` se conserva el aire de always. La rejilla del hub pasa a
   `gap-2.5` en móvil y `sm:gap-3`. La descripción de la tarjeta de perfil se
   acortó a dos líneas reales («Nombre visible, bio y privacidad») para no
   perder información con el recorte.

3. **Comunidad cerrada.** Con `FEATURE_DK_COMMUNITY` apagado,
   `/mi-cuenta/comunidad` mostraba el hub otra vez y desde el menú parecía un
   enlace roto. Ahora pinta `CommunityClosed` («La comunidad se abre con tu
   membresía») con dos salidas y sin sub-navegación (`tabs={false}`), porque
   «Grupos» tampoco tenía destino. La decisión vive en
   `lib/community/page-guard-plan.ts` (función pura, 6 pruebas en
   `tests/community-page-guard.test.mjs`): las rutas internas siguen
   redirigiendo al hub, solo la puerta del menú explica.

4. **Reportes.** Se queda con las cinco cifras clave (miembros activos,
   publicaciones, reportes abiertos, membresías por vencer y uso de Cozy), cada
   una con su nota de origen, y una raya donde no hubo lectura. Los desgloses
   (en revisión, ocultas, moderadoras, invitaciones, lista de espera) se
   retiraron de esta vista: siguen en `/dashboard/comunidad` y
   `/dashboard/membresias`, enlazados desde la tarjeta «Dónde se actúa».
   `StatGrid` acepta `columns` y reserva la altura de las etiquetas largas para
   que los números queden alineados.

### Un fallo del propio banco de capturas, corregido

Las capturas de 1440 px del hub de la entrega anterior salieron **mal**: el
script aplanaba `position: sticky|fixed` a `absolute` para evitar cabeceras
duplicadas, y al sacar el carril lateral del grid de `MemberShell` el contenido
se comprimía a ~120 px. El sitio estaba bien; la foto no. Se corrigió el script
(ahora solo cierra el portal de Next y vuelve al inicio) y se regeneraron las
tres capturas del hub de este documento. Las del dashboard no se vieron
afectadas porque su sidebar no comparte grid con el contenido.

Verificación de esta pasada: `npx tsc --noEmit` 0 · `npm test` **368/368** ·
`npm run build` OK · nueve capturas nuevas con HTTP 200 y `overflow` 0 px, y
comprobación de que la tira de navegación tiene `scrollWidth === clientWidth` y
la última puerta dentro del carril a 1024, 1280 y 1440 px.

---

## 6. Límites conocidos

1. **Feed sin captura nueva**: las capturas de Fase 2 ya muestran feed, publicación, invitación y perfil; el doble de QA para esta entrega no incluye publicaciones. El feed real no cambió de lógica.
2. **Datos locales**: Academia, Bitácora, memoria de Cozy y círculos guardados viven en `localStorage`. Al cambiar de dispositivo se pierden; está dicho en las tres páginas.
3. **Cozy es vista previa**: motor local y determinista. La recuperación real espera `FEATURE_DK_COZY_RAG`.
4. **Círculos**: catálogo editorial; no hay reserva ni cupo real hasta el modelo `Circle` de Fase 3.
5. **Noto Sans Runic** no se empaqueta (sin red para añadir el archivo en este entorno).
6. **Stripe live**: intacto. El alta manual no cobra y no escribe en el webhook.
7. **Flags**: siguen en `false` por defecto; nada de `NEXT_PUBLIC_` para control de acceso.

---

## 7. Checklist de no regresión

- [x] `/mi-cuenta` sin sesión sigue mostrando el formulario de acceso, la recuperación y el aviso de token.
- [x] Reagendar y cancelar citas funcionan igual (`AccountPanel`, mismas llamadas).
- [x] Guardias de comunidad intactas: flag → sesión `Customer` → `COMMUNITY_ACCESS`; sin membresía, `CommunityDenied`.
- [x] Moderación: decidir exige motivo; publicar no borra; la ventana de apelación sigue siendo de 15 días.
- [x] Dashboard: solo ADMIN abre las cuatro secciones; ENGINEER redirigido a su panel.
- [x] Sin `dangerouslySetInnerHTML`, sin base64, sin HTML en texto de Cozy.
- [x] `prefers-reduced-motion` respetado en barras, toggles y transiciones.
- [x] 362 pruebas, `tsc` limpio, build de producción correcto.
- [x] No se tocó: Home, `/paola`, akashicos, runas (lecturas y servicios), tienda, agenda y booking 77 min, `/api/cozy`, webhook de Stripe.
