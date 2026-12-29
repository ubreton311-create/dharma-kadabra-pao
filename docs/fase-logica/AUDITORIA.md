# Fase lógica real · Auditoría de código (base: main @70ec052)

Verificado el 29 dic 2026 sobre el árbol de `main@70ec052` (la rama de trabajo
quedó alineada a ese commit, diff = 0). Suite base: **383/383 en verde**.

## Lo que YA existe y funciona (no se rehace)

| Pieza | Estado real |
|---|---|
| Identidad miembro | `Customer` + sesión HMAC propia (`lib/customer-auth.ts`, cookie `dk_customer_session`, distingue `SESSION_REQUIRED`/`SESSION_EXPIRED`) |
| Staff/RBAC | `User` con `Role` (ADMIN/ENGINEER/COLLABORATOR/MARKETING/CLIENT), `lib/rbac.ts` + matriz `API_PERMISSIONS` |
| Membresía + entitlements | `Membership` (plan `camino-completo`) + `Entitlement`/`PlanEntitlement`; `lib/entitlements.ts` resuelve claves vigentes (`COMMUNITY_ACCESS`, `ACADEMIA_ACCESS`, `COZY_MEMORY`, `JOURNAL_PRIVATE`) y cierra en falso ante fallo de BD |
| **Alta manual sin Stripe** | `/dashboard/membresias/actions.ts` ya existe: ADMIN, busca Customer por correo, crea `Membership` ACTIVE 1 año precio 0, sin duplicar. Falta: grant **por clave individual** y auditoría |
| Feed/Grupos (Fase 2) | Modelos `Post`, `Comment`, `Reaction`, `SavedPost`, `CommunityGroup`, `GroupMembership`, `ContentReport`, `UserBlock`, `CommunityNotification` + APIs reales (`app/api/community/**`), guard `communityGate` (flag+sesión+entitlement), errores uniformes de `lib/community/http.ts` |
| Moderación (backend) | `lib/community/moderation.ts` real: cola PENDING/HIDDEN/REPORTED, decisión y apelaciones con `moderationReason/moderatedBy/moderatedAt/appealStatus`; doble puerta (staff ADMIN o `CommunityModerator` Customer); dashboard `/dashboard/comunidad` ya pinta cola, invitaciones, lista de espera y moderadoras |
| Invitaciones/waitlist comunidad | `CommunityInvite` (hash de token, 7 días) y `CommunityWaitlist` (email único + `note` + `WaitlistStatus`) con APIs y seeds idempotentes (`scripts/seed-community.mjs`) |
| Reportes | `lib/dashboard/metrics.ts` (`loadCommunityMetrics`) alimenta `/dashboard/reportes` y `/dashboard/comunidad` degradando por bloque |
| Cozy legacy | `POST /api/cozy` funcional (ventas): usa `OPENAI_API_KEY`/`OPENAI_MODEL` o respondedor local (`lib/cozy/agent.ts`). **No lee DeepSeek**: hay 0 referencias a `DEEPSEEK_*` en el código |
| Landing `/red-holistica` | v2 en producción: 21 ciudades en 4 olas (`landing-data.ts` de main), `POST /api/waitlist` real contra `CommunityWaitlist` guardando nota `[red-holistica] nombre · ciudad · intención [· estado · país · zona]`; 202 temporal solo sin `DATABASE_URL` |

## Lo que FALTA (por PR)

| PR | Faltan modelos | Faltan APIs/UI |
|---|---|---|
| **A · Waitlist + conteos + membresías** | Columnas en `CommunityWaitlist`: `nombre`, `ciudad`, `ciudadNorm`, `estadoRegion`, `pais`, `zonaHoraria`, `intencion`, `consentAt`, `source` (aditivo, nullable) · `EntitlementGrant` (grant manual por clave con vigencia/revocación) · `AuditLog` | Conteo real por ciudad/país para «Tu ciudad» (`En formación · N interesadas` / 0 → «Sé de las primeras»); upsert amable 201/200; backfill de notas históricas `[red-holistica]…`; panel waitlist por ciudad en dashboard; grant/revoke por clave en `/dashboard/membresias` con auditoría |
| **B · Círculos** | `Circle`, `CircleParticipant`, `CircleSession`, `CirclePrompt` (+ respuestas) — el schema ya avisa: `CommunityGroup` es grupo de feed, **no** reutilizar | Seed de los 8 círculos de `lib/member/circles.ts`; APIs listar/detalle/unirse (cupo 6–10 + entitlement)/salir/prompt del día/sesiones por facilitadora; flag nuevo `FEATURE_DK_CIRCLES`; reemplazar catálogo editorial + sesión local |
| **C · Academia + Bitácora** | `Course`, `CourseModule`, `Lesson`, `Enrollment`, `LessonProgress`; `JournalEntry` | Seed de `lib/member/academia.ts` (3 cursos/12 lecciones con ids estables → slugs); catálogo público, inscripción (`ACADEMIA_ACCESS` o gratuita), progreso en DB (fuera `localStorage`), % en servidor; CRUD bitácora con aislamiento por `userId` (404 a ajenos), autosave, export JSON, borrado confirmado; flags `FEATURE_DK_ACADEMIA` (existe) y `FEATURE_DK_JOURNAL` (**nuevo**); editor ADMIN en `/dashboard/academia` |
| **D · Cozy IA** | `CozyConversation`, `CozyMessage`, `CozyMemory` | `/api/cozy/conversations` + memoria consentida (off por defecto: on/off, listar/editar/borrar; revocación = dejar de usar y borrar); proveedor configurable **DeepSeek primero** (`DEEPSEEK_API_KEY`/`DEEPSEEK_MODEL`, endpoint compatible OpenAI) → OpenAI → fallback local sereno honesto; flag `FEATURE_DK_COZY_RAG` (existe); **no tocar** `/api/cozy` legacy |
| **E · Dashboard operativo** | `AuditLog` (si no nace en A) | Métricas reales restantes en `/dashboard/reportes` (membresías por vencer, cursos en progreso, waitlist por ciudad junto a las actuales); auditoría visible en comunidad/membresías; moderación ya existe: solo se audita y se verifica |

## Decisiones propuestas (a confirmar)

1. **Waitlist:** extender `CommunityWaitlist` con columnas (no crear `WaitlistEntry`):
   reutiliza email único, `status` e invitaciones; conteo por `ciudadNorm`
   (`groupBy`); las filas viejas se rellenan con backfill desde la nota.
2. **Membresías manuales:** nuevo `EntitlementGrant` por clave (la membresía
   completa actual sigue igual); `listEntitlements` une plan + grants vigentes.
3. **Orden:** A → B → C → D → E secuencial (el propuesto), cada uno: schema
   aditivo + `prisma db push` (nunca `migrate deploy`), seed idempotente,
   guards server-side con códigos uniformes ya usados (`SESSION_REQUIRED`,
   `SESSION_EXPIRED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMIT`),
   tests nuevos y suite completa en verde antes de seguir.
4. **Flags:** crear `FEATURE_DK_CIRCLES` y `FEATURE_DK_JOURNAL` en sus PRs
   (apagados por defecto, parser estricto); el resto ya existe.
   Nada se activa en Production sin autorización del Ingeniero.
