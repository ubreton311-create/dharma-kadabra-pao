# Guía de pruebas E2E · Red Holística (Ingeniero / Paola)

> Paso a paso para probar en producción (o local con base real) el flujo
> completo de miembro, **sin inventar usuarios**: las dos cuentas de prueba las
> crean personas reales (dos navegadores o uno en incógnito). Todo lo que no
> tenga datos reales debe verse honesto («En formación», «Ejemplo / Semilla»),
> nunca cifras fingidas.

## 0. Requisitos previos

1. Esquema aplicado (PR #21 en `main`): `npx prisma generate && npx prisma db push`
   (o `npm run db:push`). Confirmar en la base: `HolisticNotification`,
   `MatchConversation`, `MatchMessage`, `MatchReport`, y los campos
   `HolisticHouse.bookingUrl/schedule` + `HouseProfessionalApplication.focus/practices`.
2. Opcional, datos de demostración etiquetados «Ejemplo / Semilla»:
   `npm run seed:holistica`. El seed de match (`npm run seed:matches`) **no
   inserta** perfiles ni clientas: solo cuenta y etiqueta.
3. Correo: sin `RESEND_API_KEY` los avisos quedan en `EmailOutbox`
   (`category:"holistica"`, estado pendiente) — se verifica la fila, no el envío.
   Con la llave, sale el correo real con la plantilla `HOLISTICA_NOTICE`.
4. Flags: `FEATURE_DK_HOLISTIC_LANDING` y `FEATURE_DK_OPEN_BETA` nacen
   encendidos; no hay que configurar nada salvo que se hayan apagado a propósito.

## 1. Crear perfil holístico (opt-in) — 2 cuentas

1. Con la **cuenta A** (`/mi-cuenta`): el hub muestra la tarjeta
   **«Completa tu perfil holístico»** (aparece solo si aún no hay
   `HolisticMatchProfile`) → CTA **«Completar perfil →»** lleva al formulario
   en `/red-holistica#como-funciona`.
2. En el formulario: nombre visible, ciudad (p. ej. Tijuana), intención
   **amor**, prácticas; activar la **visibilidad** (`isDiscoverable`, opt-in)
   y guardar. Sin opt-in el perfil no entra al mazo.
3. Repetir con la **cuenta B** (otro navegador/incógnito), misma intención,
   ciudad cercana. Usar correos reales de prueba; nunca teléfonos verdaderos.

✔ Verificar: el hub de cada cuenta cambia a «Tu perfil holístico» y el contador
de la campana (MemberNav) no muestra nada inventado.

## 2. «Me interesa» mutuo → match recíproco

1. Cuenta A: en el mazo (`/red-holistica#como-funciona`), marcar **Me interesa**
   sobre el perfil de B. Estado esperado: interés **PENDING**; B no recibe aviso.
2. Cuenta B: abrir el mazo y marcar **Me interesa** sobre el perfil de A.
3. Resultado esperado en ambas cuentas:
   - banner de **match mutuo** en el mazo;
   - notificación **MATCH_MUTUAL** («Match consciente · ambas intenciones
     coinciden») con destino `/mi-cuenta/conversaciones`;
   - la campana del member nav muestra el contador y enlaza a
     `/mi-cuenta/notificaciones` (timeline combinada comunidad + red).

✔ Verificar en base: dos filas `MatchInterest` con `status = MUTUAL`.

## 3. Conversación consciente (solo MUTUAL)

1. Desde el banner mutuo o el modal del mutuo: **«Enviar mensaje»** → abre
   `/mi-cuenta/conversaciones?c=…`.
2. La bandeja muestra la conversación con **nombre público y ciudad visible
   únicamente**; nunca correo, teléfono ni `customerId` ajeno.
3. Enviar mensajes: límite **8 por minuto / 40 por hora**, máximo 800
   caracteres. Probar también el estado vacío en una tercera cuenta sin match:
   debe decir «Cuando tengas un match recíproco podrán conversar aquí.» con el
   botón **«Ir al Match holístico»** (`/red-holistica#match`).
4. Prueba del filtro previo: enviar un mensaje con un correo dentro del texto
   (`micorreo@ejemplo.com`). El mensaje queda **HIDDEN** (no lo ve la otra
   persona) y **no** genera notificación `NEW_MESSAGE`.
5. Archivar, restaurar y **bloquear**: al bloquear, la conversación pasa a
   `BLOCKED` y los intereses a `BLOCKED` — ya no se puede reabrir ni escribir.

## 4. Reporte y seguridad (dashboard)

1. Una de las cuentas reporta la conversación (motivo y detalle opcional).
2. Como ADMIN/ENGINEER: `/dashboard/red-holistica?tab=seguridad`
   (sidebar: Red Holística → Conversaciones / Seguridad).
3. Verificar: contadores (activas, bloqueadas, mensajes publicados, **avisos
   holísticos sin leer**, reportes pendientes), el reporte en `PENDING` y los
   botones **«Marcar resuelto» / «Descartar»** (PATCH auditable). La cola
   **nunca** muestra el texto privado de los mensajes.

## 5. Reserva en Casa Zen Rosarito ($750 MXN + copa $150 MXN)

1. `/red-holistica#casas` → tarjeta «Casa Zen · Cena de conexión 2 tiempos»
   (semilla de ejemplo, $750 MXN + copa opcional $150 MXN) → **Reservar lugar**.
2. Formulario: nombre, correo, personas y copa. El servidor valida cupo en
   transacción y devuelve **folio**; sin cobro (Stripe no interviene).
3. Con datos reales PUBLICados la reserva queda en `ExperienceReservation`;
   con la semilla queda como intención (`CommunityWaitlist`) — ambos casos
   muestran folio y lugares libres reales.
4. Confirmar en `/dashboard/red-holistica` (pestaña **Reservas**): la reserva
   aparece `PENDING` → **Confirmar** → la clienta recibe la notificación
   **RESERVATION_CONFIRMED** (y el correo outbox si hay RESEND_API_KEY);
   **Cancelar** genera `RESERVATION_CANCELLED`.

## 6. Solicitud de casa/profesional (opcional)

1. `/red-holistica#profesionales` → formulario de propuesta (con sesión o sin
   ella; la solicitud guarda `HouseProfessionalApplication` en `PENDING`).
2. Aprobar/rechazar desde `/dashboard/red-holistica?tab=solicitudes` →
   notificaciones `HOUSE_APPLICATION_APPROVED` / `HOUSE_APPLICATION_REJECTED`.
   Los perfiles APPROVED aparecen en `#profesionales` y la constelación; sin
   datos reales, solo semillas «Ejemplo / Semilla».

## 7. Checklist QA final

- [ ] `/red-holistica` explorable **sin login** (match en preview; acciones piden sesión).
- [ ] Campana/contador visible en el espacio de miembro y enlaza a `/mi-cuenta/notificaciones`.
- [ ] Ninguna vista expone correo/teléfono/`customerId` ajeno (inspeccionar HTML y respuestas de API).
- [ ] Reportes `PENDING` se resuelven desde `?tab=seguridad`; los avisos cuentan solo agregados.
- [ ] Sin tocar: Stripe live, booking 77 min, `/api/cozy` legacy, tienda, Home Génesis.
- [ ] `npx tsc --noEmit` 0 · `npm test` en verde · `npm run build` OK.
