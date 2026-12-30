# PR 2 · Ecosistema holístico persistido

Código real en el repo. Este archivo es la **bitácora de entrega**: bloque exacto
de schema, comandos y contrato de la API. La implementación vive en
`lib/holistica/*`, `app/api/holistica/*`, `app/dashboard/red-holistica/view.tsx`,
`components/dashboard/red-holistica-panel.tsx` y los componentes del hub.

## 1. Comandos exactos al mergear

```bash
npm ci
npx prisma generate
npx prisma db push
npm run seed:holistica
npm run seed:holistica -- --report   # verificación: solo lee el inventario real
```

`npm run build` usa `generate-only` y **nunca** ejecuta `db push` (convención del
repo en `scripts/db-sync.mjs`): el push se corre fuera del pipeline de Vercel.
El seed es idempotente (`upsert` por slug con `update: {}`) y no inventa
reservas ni solicitudes. Sin `DATABASE_URL` avisa y no siembra nada.

## 2. Bloque exacto de `prisma/schema.prisma`

Se añadió **al final** del archivo, sin modificar ningún modelo ni enum
anterior. Única línea añadida a un modelo existente: la relación inversa
opcional `holisticReservations ExperienceReservation[]` en `Customer`.

```prisma
// ==========================================================================
// PR 2 · Ecosistema holístico (BLOQUE 100% ADITIVO)
// --------------------------------------------------------------------------
// Nodos locales, casas, experiencias, reservas manuales y solicitudes de
// casas/profesionales. No modifica ningún modelo ni enum anterior: solo añade
// la relación inversa opcional `Customer.holisticReservations` arriba.
// Tras fusionar ejecutar: npx prisma generate && npx prisma db push
// ==========================================================================

enum CityHubStatus {
  FORMING
  ACTIVE
}

enum HolisticHouseKind {
  CASA
  CAFE
  CENTRO
  TEMAZCAL
  ESTUDIO
}

enum HolisticHouseStatus {
  PENDING
  ACTIVE
  PAUSED
}

enum HolisticExperienceKind {
  CENA
  CAFE
  CIRCULO
  RETIRO
  TALLER
}

enum HolisticExperienceStatus {
  DRAFT
  PUBLISHED
  CANCELLED
  COMPLETED
}

enum ExperienceReservationStatus {
  PENDING
  CONFIRMED
  CANCELLED
}

enum HouseApplicationKind {
  CASA
  ANFITRIONA
  TERAPEUTA
  COACH
  FACILITADOR
}

enum HouseApplicationStatus {
  PENDING
  APPROVED
  REJECTED
}

/// Nodo local de la red. Nace FORMING y pasa a ACTIVE cuando hay casa o evento.
model CityHub {
  id          String        @id @default(cuid())
  slug        String        @unique
  city        String
  stateRegion String        @default("")
  country     String        @default("")
  timezone    String        @default("") // IANA, p. ej. America/Tijuana
  region      String        @default("")
  wave        Int           @default(1)
  status      CityHubStatus @default(FORMING)
  source      String        @default("seed")
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt

  houses      HolisticHouse[]
  experiences HolisticExperience[]

  @@index([status, region])
  @@index([city, country])
}

/// Casa holística / anfitriona verificable. `isDemo` mantiene la honestidad de las semillas.
model HolisticHouse {
  id           String              @id @default(cuid())
  slug         String              @unique
  name         String
  kind         HolisticHouseKind   @default(CASA)
  cityHubId    String?
  cityHub      CityHub?            @relation(fields: [cityHubId], references: [id], onDelete: SetNull)
  city         String
  stateRegion  String              @default("")
  country      String              @default("")
  timezone     String              @default("")
  hostName     String              @default("")
  description  String              @default("")
  capacity     Int                 @default(8)
  contactEmail String              @default("")
  contactPhone String?
  status       HolisticHouseStatus @default(PENDING)
  isVerified   Boolean             @default(false)
  isDemo       Boolean             @default(false)
  practices    String[]            @default([])
  needs        String[]            @default([])
  createdAt    DateTime            @default(now())
  updatedAt    DateTime            @updatedAt

  experiences  HolisticExperience[]

  @@index([status, isDemo])
  @@index([cityHubId])
  @@index([city, country])
}

/// Experiencia presencial publicable: cupo y precios en MXN, hora en zona IANA.
model HolisticExperience {
  id            String                    @id @default(cuid())
  slug          String                    @unique
  title         String
  houseId       String?
  house         HolisticHouse?            @relation(fields: [houseId], references: [id], onDelete: SetNull)
  cityHubId     String?
  cityHub       CityHub?                  @relation(fields: [cityHubId], references: [id], onDelete: SetNull)
  city          String
  stateRegion   String                    @default("")
  country       String                    @default("")
  timezone      String                    @default("")
  kind          HolisticExperienceKind    @default(CENA)
  startsAt      DateTime?
  endsAt        DateTime?
  capacity      Int                       @default(8)
  priceMXN      Int?
  extraCopaMXN  Int?
  description   String                    @default("")
  includes      String                    @default("")
  status        HolisticExperienceStatus @default(DRAFT)
  isDemo        Boolean                   @default(false)
  practices     String[]                  @default([])
  needs         String[]                  @default([])
  createdAt     DateTime                  @default(now())
  updatedAt     DateTime                  @updatedAt

  reservations  ExperienceReservation[]

  @@index([status, startsAt])
  @@index([houseId])
  @@index([city, country])
}

/// Reserva manual SIN cobro. `folio` es el comprobante legible para la clienta.
model ExperienceReservation {
  id           String                      @id @default(cuid())
  folio        String                      @unique
  experienceId String
  experience   HolisticExperience          @relation(fields: [experienceId], references: [id], onDelete: Cascade)
  customerId   String?
  customer     Customer?                   @relation(fields: [customerId], references: [id], onDelete: SetNull)
  guestName    String
  guestEmail   String
  guestPhone   String?
  partySize    Int                         @default(1)
  wantsCopa    Boolean                     @default(false)
  notes        String                      @default("")
  status       ExperienceReservationStatus @default(PENDING)
  source       String                      @default("red-holistica")
  createdAt    DateTime                    @default(now())
  updatedAt    DateTime                    @updatedAt

  @@index([experienceId, status])
  @@index([guestEmail])
  @@index([customerId])
}

/// Solicitud de casa, anfitriona, terapeuta, coach o facilitador.
model HouseProfessionalApplication {
  id           String                   @id @default(cuid())
  kind         HouseApplicationKind
  name         String
  city         String
  stateRegion  String                   @default("")
  country      String                   @default("")
  timezone     String                   @default("")
  description  String
  contactEmail String
  contactPhone String?
  status       HouseApplicationStatus   @default(PENDING)
  reviewNote   String                   @default("")
  reviewedBy   String?
  reviewedAt   DateTime?
  source       String                   @default("red-holistica")
  createdAt    DateTime                 @default(now())
  updatedAt    DateTime                 @updatedAt

  @@index([status, createdAt])
  @@index([contactEmail])
}
```

## 3. Modelos y estados

| Modelo | Uso |
|---|---|
| `CityHub` | Nodo local: ciudad, estado/región, país, zona IANA, `FORMING`/`ACTIVE`, slug, ola. |
| `HolisticHouse` | Casa: `CASA/CAFE/CENTRO/TEMAZCAL/ESTUDIO`, anfitriona, cupo, contacto, `PENDING/ACTIVE/PAUSED`, `isVerified`, `isDemo`. |
| `HolisticExperience` | `CENA/CAFE/CIRCULO/RETIRO/TALLER`, `startsAt/endsAt`, cupo, `priceMXN`, `extraCopaMXN`, `DRAFT/PUBLISHED/CANCELLED/COMPLETED`, `isDemo`. |
| `ExperienceReservation` | Reserva manual sin cobro: `folio` único, `customerId` opcional, `partySize`, `wantsCopa`, `PENDING/CONFIRMED/CANCELLED`. |
| `HouseProfessionalApplication` | `CASA/ANFITRIONA/TERAPEUTA/COACH/FACILITADOR`, descripción, contacto, `PENDING/APPROVED/REJECTED`, motivo y revisión. |

`CommunityWaitlist` recibe la fila de compatibilidad con
`source: "red-holistica-casa"` (no se modifica su definición). Los envíos como
invitada funcionan igual que en la waitlist; con sesión de clienta se guarda
`customerId`.

## 4. API

| Endpoint | Guardia | Contrato |
|---|---|---|
| `GET /api/holistica/casas` | pública + flag | `{ disponible, casas, motivo? }` (solo `ACTIVE`) |
| `GET /api/holistica/experiencias` | pública + flag | `{ disponible, experiencias, motivo? }` (solo `PUBLISHED`, con `cupoRestante`) |
| `POST /api/holistica/reservas` | pública + flag | 201 `folio`/`cupoRestante`; 409 `CUPO_AGOTADO`; 400 `VALIDACION`/`COPA_NO_OFRECIDA`; 503 `SIN_BASE`/`ERROR_BD` |
| `POST /api/holistica/solicitudes-casa` | pública + flag | 201 aplicación real; 200 duplicado; 202 `almacenamiento: "temporal"` sin base |
| `POST /api/holistica/solicitudes` | pública + flag | Compat PR 1: con base, `casa-profesional` persiste en la aplicación real |
| `GET/POST/PATCH /api/holistica/admin` | `authorize("holisticaAdmin", …)`: ADMIN/ENGINEER | panel agregado y `accionAdminSchema` (crear/actualizar/publicar/cancelar/confirmar/aprobar/rechazar/recalcular) |

No hay `DELETE`: cancelar, pausar y rechazar solo cambian estado. El cupo se
valida dentro de `$transaction` con `isolationLevel: "Serializable"`; solo
`PENDING`/`CONFIRMED` ocupan lugar.

## 5. Verificación

- `./node_modules/.bin/tsc --noEmit`: 0 errores.
- `npm test`: **515/515** (35 pruebas nuevas en `tests/red-holistica-persistencia.test.mjs`).
- `npm run build`: OK.
- SSR del hub y HTTP 200 en `/`, `/red-holistica`, `/paola`,
  `/registros-akashicos`, `/tienda`, `/agenda`, `/mi-cuenta`.
- Sin `DATABASE_URL`: degradación honesta (`disponible:false`, `sin-base`,
  `503 SIN_BASE`, `202 temporal`) y semillas «Ejemplo / Semilla».

Sin tocar Stripe live, booking de 77 min, `/api/cozy` legacy, tienda ni Home
Génesis.
