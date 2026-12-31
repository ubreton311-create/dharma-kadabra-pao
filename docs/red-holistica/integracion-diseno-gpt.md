# Red Holística · Mapa de integración y diseño para GPT/CLAUDE

> **Propósito:** que la propuesta visual de GPT/CLAUDE (Header, Home, banda de
> ecosistema, `/red-holistica`, `/mi-cuenta`, `/dashboard`) se implemente sin
> buscar a ciegas. Este mapa describe los componentes REALES del repo a la
> fecha del PR de navegación pública (post PR #21), qué debe tocarse, qué NO
> debe tocarse, y qué contratos ya están cubiertos por pruebas.
>
> Especificación fuente: `DHARMA_KADABRA_ECOSYSTEM_NAV_2027` (§2 Header,
> §3 Banda, §4 Mapa de navegación, §5 Micro-copy, §6 Componentes, §8 AA,
> §9 QA). Este documento es el índice de dónde vive cada cosa.

---

## 1. Sistema visual vigente

Los tokens reales del repo son clases Tailwind `dk-*` (equivalen a las vars de
la spec; el repo no usa `:root` plano sino su tema Tailwind):

| Spec | Token/clase real | Uso |
|---|---|---|
| `--dk-crema` | `bg-dk-crema` / `text-dk-crema` | fondo claro / texto sobre oscuro |
| `--dk-oro` | `bg-dk-oro`, `border-dk-oro`, `text-dk-oro` | acento, nunca único indicador |
| oro de texto (AA) | `text-dk-oro-tinta` | texto pequeño en oro (más oscuro, AA sobre crema) |
| `--dk-tinta` | `text-dk-cafe` | texto principal sobre crema |
| `--dk-bronce` | bordes `border-dk-linea`, foco `focus-visible:border-dk-oro` | filetes funcionales |
| secundario | `text-dk-humo`, `bg-dk-arena` | texto secundario, fondos suaves |

Reglas ya vigentes: el oro no es el único indicador de estado (el header usa
`aria-current="page"` + subrayado/sombra inset); foco visible con
`focus-visible`; `motion-reduce:*` en las transiciones nuevas.

## 2. Header público — componentes reales

| Archivo | Tipo | Rol |
|---|---|---|
| `components/navigation/public-nav-config.ts` | **puro** | ÚNICA fuente de verdad del orden/destinos: `publicNavItems`, `allowedRunesPaths`, tipos `PublicNavItem`/`DkIconName`. **Aquí se enchufa cualquier rediseño de orden o enlaces.** |
| `components/dk/site-header.tsx` | cliente | Dibuja la barra fija (glass) + barra inferior móvil; filtra `staff` (Panel vía `/api/auth/session`) y `holistic` (flag). Exporta `DkIcon`, `DkBrand`, `SiteHeader`, `SiteHeaderProps`. Carrito: `useCartStore` + `DkCartDrawer` (`dynamic`, `ssr:false`). |
| `components/dk/auto-site-header.tsx` | **servidor** | Evalúa `featureEnabled("FEATURE_DK_HOLISTIC_LANDING")` (encendido por defecto) y pasa la prop ya decidida. **Todas las páginas renderizan `<AutoSiteHeader />`** — un rediseño NO debe leer flags en cliente. |
| `tests/public-nav.test.mjs` | prueba | Fija: orden `Inicio → Red Holística → …`, destinos conservados, Runas solo en `/lecturas/runas` y `/servicios/runas`, ninguna página con `<SiteHeader` directo, aria-current, banda de Home con CTAs reales. |

Orden vigente (spec §2.2): Logo | Inicio | **Red Holística** | Registros
Akáshicos (`/lecturas/akashicos`, `prefetch:false`) | Runas | Planes | Agenda |
Equipo | (Panel, solo equipo) | Tienda | Bolsa | Mi Cuenta.

Estados: activo = `aria-current="page"` + fondo oro/12 + sombra inset dorada;
hover = fondo oro/12; iconos SVG con atributos explícitos. En móvil/tablet la
**barra inferior** comparte la misma lista (`item.short`), así que «Red
Holística» aparece también en 360/768.

**Para el rediseño GPT:** reemplazar el marcado interno de `SiteHeader`
(manteniendo props `sinRunas/marcaAccesible/holisticLanding` y la exportación
de `DkIcon`/`DkBrand`/`SiteHeaderProps` que consumen `site-footer.tsx` y
`agenda/service-guide-pickers.tsx`), o crear `PublicHeader` nuevo que consuma
`public-nav-config.ts`. No duplicar la configuración de enlaces. Micro-copy
vigente que ya cumple la spec §5: «Mi Cuenta» (sin sesión y con sesión; el
cambio a «Mi espacio» requiere leer sesión de customer, hoy no se hace).

## 3. Home Génesis — banda de ecosistema

| Archivo | Rol |
|---|---|
| `app/page.tsx` | Composición Génesis. Orden protegido: `HomeHero → LunarStrip → (flag) EcosystemBand → ChakrasSection → Manifesto → Founder → Rituals → Services → Team → Pillars → Benefits → Closing → HiloChakras`. **No reordenar.** |
| `components/home/ecosystem-band.tsx` | Banda editorial «Un universo para conectar / Más formas de encontrarnos» con 3 tarjetas: Red Holística → `/red-holistica`; Encuentros y Casas → `/red-holistica#casas`; Mi espacio → `/mi-cuenta`. Server Component, sin estado. |
| `components/dk/lunar-strip.tsx` | Franja lunar flotante. La banda va DESPUÉS de ella para no quedar debajo. |

Notas de implementación ya decididas:
- La query `?tab=experiencias` **no aplica a la ruta pública** (solo al panel
  `/dashboard/red-holistica?tab=…`); el CTA usa el ancla real `#casas`.
- La banda respeta `motion-reduce:transition-none` y `hover:-translate-y-[3px]`.
- `HolisticInvite` (banda de una tarjeta de PR 4) fue absorbida por
  `EcosystemBand` y eliminada — no buscarla.

## 4. `/red-holistica` — landing pública

| Archivo | Rol |
|---|---|
| `app/red-holistica/page.tsx` | Server page, `force-dynamic`, 404 con flag apagado. Lee hub (`leerDatosHub`), mazo (`leerMazoMatch`) y profesionales APPROVED (`cargarProfesionalesAprobados`). |
| `components/red-holistica/red-holistica.tsx` | Composición de secciones + islas cliente (`seleccion`, `scroll-fx`). Anclas reales: `#como-funciona` (Match), `#ciudades` (mapa), `#casas`, `#constelacion`, `#profesionales`, `#cozy`. |
| `components/red-holistica/casas-experiencias.tsx` | `#casas`: experiencias PUBLIC con cupo real + «Casas activas y su agenda» (bookingUrl/schedule) + reserva manual. |
| `components/red-holistica/constelacion.tsx` | `#constelacion`: buscador práctica/necesidad; con profesionales reales conecta a APPROVED. |
| `components/red-holistica/unirse-casa.tsx` | `#profesionales`: portal de solicitud (con lista APPROVED real si hay datos; semillas «Ejemplo / Semilla» solo sin BD). |
| `components/red-holistica/match-demo.tsx` | Mazo swipeable; «Enviar mensaje» → `POST /api/holistica/match/conversaciones` → `/mi-cuenta/conversaciones?c=…`. |
| `lib/holistica/{servidor,ecosistema,match,match-servidor,directorio,agenda}.ts` | Servicios y DTOs públicos. `directorio.ts` nunca expone contactEmail/contactPhone/reviewNote. |

## 5. `/mi-cuenta` — hub del miembro

| Archivo | Rol |
|---|---|
| `lib/member/nav.ts` | `MEMBER_NAV` (orden contractual, probado en `tests/member-nav.test.mjs`): Inicio, Red Holística, Conversaciones conscientes, Comunidad, Círculos, Cozy, Academia, Bitácora, Notificaciones, Privacidad. |
| `components/dk/member/{member-shell,member-nav}.tsx` | Shell + menú (iconos `compass`/`messages` mapeados). |
| `app/mi-cuenta/page.tsx` | Hub: tarjetas Membresía/Círculos/Cozy/Red Holística/Conversaciones/Match/Academia/Bitácora/Perfil + nav de atajos «Tu espacio privado» con los 8 accesos exigidos (incluye Notificaciones). |
| `app/mi-cuenta/conversaciones/page.tsx` + `components/dk/member/conversaciones.tsx` | Bandeja/chat gated; sin email/teléfono/customerId ajeno. |
| `app/mi-cuenta/notificaciones/page.tsx` + `components/dk/member/mark-all-read.tsx` | Timeline combinada comunidad + red; badge y «marcar todo» PATCHea también `/api/holistica/notificaciones`. |

## 6. `/dashboard` — operación (roles autorizados)

| Archivo | Rol |
|---|---|
| `lib/navigation.ts` | Orden obligatorio (probado en `tests/red-holistica-ecosistema.test.mjs`): Inicio → **Red Holística** con anclas internas (`/dashboard/red-holistica?tab=nodos|casas|experiencias|solicitudes|reservas|match|seguridad`) y enlaces públicos → Comunidad → Academia → Membresías → Reportes. |
| `app/dashboard/red-holistica/view.tsx` | Server page ADMIN/ENGINEER; lee `?tab=` y pasa `tabInicial` al panel. |
| `components/dashboard/red-holistica-panel.tsx` | 7 pestañas; «Conversaciones / Seguridad» (`?tab=seguridad`) consume `GET|PATCH /api/holistica/admin/seguridad` (solo agregados, sin mensajes privados). |
| `lib/dashboard/metrics.ts` + `app/dashboard/reportes/view.tsx` | Bloque holístico: reservas, casas activas, solicitudes, matches mutuos, perfiles visibles, **mensajes, conversaciones activas/bloqueadas, reportes pendientes**. |

## 7. Backend / datos (PR #21, ya en `main`)

- Modelos: `MatchConversation`, `MatchMessage`, `MatchReport` (`status`
  default `"PENDING"`), `HolisticNotification` (kind `NEW_MESSAGE`, etc.).
  Campos aditivos: `HolisticHouse.bookingUrl/schedule`,
  `HouseProfessionalApplication.focus/practices/bookingUrl/schedule`.
- Comandos del Ingeniero: `npx prisma generate && npx prisma db push`
  (o `npm run db:push`). Seeds SIN inventar usuarios:
  `npm run seed:holistica` y `npm run seed:matches` (solo cuentan/etiquetan;
  no insertan clientas ni perfiles).
- APIs: `GET|POST /api/holistica/match/conversaciones`,
  `GET|POST /api/holistica/match/conversaciones/[id]/mensajes`,
  `POST|PATCH /api/holistica/match/conversaciones/[id]/acciones`,
  `GET|PATCH /api/holistica/notificaciones`,
  `GET|PATCH /api/holistica/admin/seguridad` (todas con `gateHolistica()`).
- Regla arquitectónica: **Prisma nunca en el import-path estático** — los
  puentes (`lib/holistica/*-servidor.ts`, `directorio.ts`) cargan con
  `await import("../prisma")` solo si hay `DATABASE_URL`; `notifications` se
  importa de forma diferida desde `ecosistema.ts` por la misma razón.

## 8. No tocar (restricciones permanentes)

- Stripe live, la lógica de Home Génesis (secciones/orden/copy), booking
  77 min, `/api/cozy` legacy (tienda), tienda.
- Runas: solo `/lecturas/runas` y `/servicios/runas`; jamás rutas bajo
  `/registros-akashicos`.
- Flags: solo servidor (`lib/features.ts`); ningún `NEXT_PUBLIC_*` de acceso.
- Ocultar enlaces no es seguridad: backend valida cada permiso.

## 9. Criterios de aceptación ya automatizados

`tests/public-nav.test.mjs`, `tests/member-nav.test.mjs`,
`tests/red-holistica.test.mjs`, `tests/red-holistica-ecosistema.test.mjs`,
`tests/red-holistica-mensajeria.test.mjs`, `tests/red-holistica-match.test.mjs`
y `tests/red-holistica-persistencia.test.mjs` fijan: orden de nav pública y de
miembro, destinos de Runas, banda de Home con CTAs reales, `AutoSiteHeader`
en todas las páginas, orden del dashboard, mensajería MUTUAL-only sin PII,
avisos con outbox honesto y métricas agregadas. Cualquier rediseño debe dejar
esa suite en verde (`npm test`) además de `npx tsc --noEmit` y `npm run build`.
