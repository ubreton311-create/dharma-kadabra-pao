# PR 3 · Match holístico real + Cozy conectado a casas/experiencias/círculos

Bitácora de entrega. Todo el bloque de Prisma es **100% aditivo**: `MemberProfile`
(`prisma/schema.prisma:173`) y `Circle` (`:753`) ya existían y **no se duplican**.
Tampoco se tocan Stripe, el booking de 77 minutos, `/api/cozy` legacy, la tienda
ni Home Génesis.

## 1. Comandos exactos al fusionar

```bash
npm ci
npx prisma generate
npx prisma db push
npm run seed:holistica
npm run seed:matches
```

- `db push` solo **añade** la enum `MatchInterestStatus` y las tablas
  `HolisticMatchProfile` / `MatchInterest` (más las FK desde `Customer`).
- `seed:holistica` sigue siendo idempotente (`upsert` por slug con `update: {}`)
  y ahora además reporta perfiles visibles y matches mutuos si el bloque PR 3
  ya está aplicado; si no, avisa y no falla.
- `seed:matches` es **solo lectura**: verifica el bloque, reporta el inventario
  real y no inserta ni una fila. No inventa usuarios/clientas. Las cuatro
  semillas «Ejemplo / Semilla» viven en código (`PERFILES_SEMILLA` en
  `lib/holistica/match-servidor.ts`), no en la base, porque un perfil real exige
  un `customerId` con consentimiento.

## 2. Bloque exacto de `schema.prisma` (añadido al final)

```prisma
// ==========================================================================
// PR 3 · Match holístico real (BLOQUE 100% ADITIVO)
// --------------------------------------------------------------------------
// `MemberProfile` y `Circle` ya existen: aquí NO se duplican. Solo se añaden
// las relaciones inversas en `Customer` (arriba), una enum y dos modelos.
// Tras fusionar ejecutar: npx prisma generate && npx prisma db push
// ==========================================================================

enum MatchInterestStatus {
  PENDING
  MUTUAL
  DECLINED
  BLOCKED
}

/// Perfil de match de una clienta. Opt-in: `isDiscoverable` nace apagado.
model HolisticMatchProfile {
  id             String   @id @default(cuid())
  customerId     String   @unique
  customer       Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  displayName    String
  ageRange       String?
  city           String
  stateRegion    String   @default("")
  country        String   @default("")
  timezone       String   @default("")
  /// Claves de intención: amor | tribu | proposito | sanacion
  intentions     String[] @default([])
  practices      String[] @default([])
  lifeMoment     String   @default("")
  frase          String   @default("")
  isDiscoverable Boolean  @default(false)
  showCity       Boolean  @default(true)
  isDemo         Boolean  @default(false)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  interestsReceived MatchInterest[]

  @@index([isDiscoverable, city])
  @@index([city, country])
}

/// Interés privado. Solo se vuelve MUTUAL cuando ambas partes se interesan.
/// `toCustomerId` se guarda desnormalizado para verificar reciprocidad sin
/// inventar perfiles ajenos. `DECLINED` = «Pasar» (no vuelve a mostrarse).
model MatchInterest {
  id             String              @id @default(cuid())
  fromCustomerId String
  fromCustomer   Customer            @relation("MatchInterestFrom", fields: [fromCustomerId], references: [id], onDelete: Cascade)
  toProfileId    String
  toProfile      HolisticMatchProfile @relation(fields: [toProfileId], references: [id], onDelete: Cascade)
  toCustomerId   String
  toCustomer     Customer            @relation("MatchInterestTo", fields: [toCustomerId], references: [id], onDelete: Cascade)
  intention      String
  status         MatchInterestStatus @default(PENDING)
  note           String              @default("")
  createdAt      DateTime            @default(now())
  updatedAt      DateTime            @updatedAt

  @@unique([fromCustomerId, toProfileId, intention])
  @@index([fromCustomerId, status])
  @@index([toCustomerId, status])
  @@index([intention, status])
}
```

Además, **solo tres líneas aditivas** dentro de `model Customer`, junto a
`holisticReservations` (PR 2):

```prisma
  holisticReservations      ExperienceReservation[]
  // PR 3 · Match holístico: perfil propio (opt-in) e intereses emitidos/recibidos.
  holisticMatchProfile      HolisticMatchProfile?
  matchInterestsFrom        MatchInterest[]             @relation("MatchInterestFrom")
  matchInterestsTo          MatchInterest[]             @relation("MatchInterestTo")
```

## 3. Contrato de API (dispatcher `app/api/[...path]/route.ts`)

| Endpoint | Métodos | Guardia | Respuesta |
| --- | --- | --- | --- |
| `/api/holistica/match/perfiles` | GET | flag `FEATURE_DK_HOLISTIC_LANDING` | mazo real + semillas, `datosReales`, ciudades, perfil propio, `mutuos`, `metricas` |
| `/api/holistica/match/perfil` | GET, PUT | sesión de clienta | perfil propio; PUT valida Zod y `isDemo` jamás viene del cliente |
| `/api/holistica/match/intereses` | GET, POST | sesión de clienta | POST guarda PENDING/DECLINED o MUTUAL recíproco; semillas → 202 sin persistir |
| `/api/holistica/match/admin` | GET, PATCH | `holisticaAdmin` ADMIN/ENGINEER | panel de perfiles, métricas y moderación; sin DELETE |
| `/api/holistica/match/cozy` | GET | flag | sugerencias reales u opción honesta de lista de espera + bloque de contexto |

El interés es privado: `MatchInterest` solo pasa a `MUTUAL` cuando la otra
persona ya declaró la **misma intención**, dentro de
`$transaction(..., { isolationLevel: "Serializable" })`. `@@unique` anti-duplicados;
`DECLINED` = «Pasar» y se excluye del mazo. El DTO público nunca incluye
`customerId` ajeno, correo, teléfono ni notas.

## 4. Cozy conectado (DeepSeek intacto, memoria opt-in apagada)

Antes de recomendar, `buscarSugerenciasReales` consulta
`HolisticExperience` (`PUBLISHED`), `HolisticHouse` (`ACTIVE`), `Circle`
(`isPublic`) y `CityHub` de la ciudad de la clienta. Solo una propuesta no-semilla
cuenta como coincidencia real; si no la hay se devuelve
`sinDatos: true` con la opción honesta de lista de espera (`#lista`) y
`bloqueContextoCozy` instruye a DeepSeek a no inventar nombres, precios, fechas
ni cupos. Los ejemplos viajan aparte en `ejemplos`, nunca como recomendación.
`/api/cozy/conversations/[id]/messages` inyecta ese contexto al prompt de
DeepSeek; la memoria sigue exigiéndo consentimiento vigente.

## 5. Archivos del PR

Nuevos: `lib/holistica/match.ts`, `lib/holistica/match-servidor.ts`,
`lib/holistica/match-http.ts`, `lib/holistica/sugerencias.ts`,
`app/api/holistica/match/{perfiles,perfil,intereses,admin,cozy}/handler.ts`,
`scripts/seed-matches.mjs`, `tests/red-holistica-match.test.mjs`, este doc.

Modificados: `prisma/schema.prisma` (bloque aditivo), `package.json`,
`scripts/seed-holistica.mjs`, `app/api/[...path]/route.ts`,
`app/api/cozy/conversations/[id]/messages/handler.ts`, `lib/cozy/service.ts`,
`components/red-holistica/match-demo.tsx`, `components/red-holistica/cozy-comunidad.tsx`,
`components/red-holistica/red-holistica.css`, `components/red-holistica/red-holistica.tsx`,
`app/red-holistica/page.tsx`, `app/mi-cuenta/page.tsx`, `app/mi-cuenta/cozy/page.tsx`,
`components/dashboard/red-holistica-panel.tsx`, `app/dashboard/red-holistica/view.tsx`,
`lib/dashboard/metrics.ts`, `app/dashboard/reportes/view.tsx`.

## 6. Verificación

- `./node_modules/.bin/tsc --noEmit` → 0 errores.
- `npm test` → **559/559** (44 pruebas nuevas en `tests/red-holistica-match.test.mjs`).
- `npm run build` → OK (16/16 páginas).
- HTTP local sin secretos: 7 rutas públicas 200; APIs nuevas 200/401/202/405;
  degradación `sin-base` y `sinDatos` honesta; SSR de `/red-holistica` con
  semillas etiquetadas, filtros y botones del mazo.
