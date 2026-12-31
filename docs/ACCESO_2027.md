# Acceso editorial · Dharma Kadabra 2027

Rediseño de `/mi-cuenta` (clientas) y `/login` (equipo), conectado al stack real del repositorio.

## Componentes

| Archivo | Responsabilidad |
| --- | --- |
| `components/auth/AuthLayout.tsx` | Split-screen editorial (58/42 en ≥1024px), geometría sagrada SVG, logo, titular Playfair y cita Cormorant; cabecera compacta en móvil/tablet; enlace cruzado clienta ↔ staff. |
| `components/auth/AuthPanel.tsx` | Tabs accesibles ENTRAR / CREAR CUENTA / RECUPERAR, validación inline en español, estado `Un momento…` con bloqueo de doble envío, `StaffAuthForm` sin tabs ni Google. |
| `components/auth/fields.tsx` | Campo con etiqueta visible, `aria-invalid`, `aria-describedby`, `aria-live`, toggle mostrar/ocultar contraseña. |
| `components/auth/SocialAuthButtons.tsx` | «Continuar con Google» con el SVG oficial estático `/auth/google-g.svg`, separador y mensaje sereno cuando el flag está apagado. |
| `components/auth/customer-auth.tsx` / `staff-auth.tsx` | Puntos de entrada conectados a las acciones reales. |
| `components/auth/auth.css` | Tokens, layout responsive, foco y `prefers-reduced-motion`. |

## Acciones conectadas

- **Clientas**: `customerLogin`, `customerRegister` → `POST /api/customer-auth` (cookie `dk_customer_session`); `customerRecover` → `POST /api/auth/forgot-password` (respuesta idéntica exista o no el correo).
- **Equipo**: `staffLogin` → `POST /api/auth/callback/staff` (NextAuth), redirección final por rol (`DASHBOARD_HOME_BY_ROLE`).
- `MIN_PASSWORD = 10` iguala al schema Zod del servidor; `noValidate` desactiva los globos nativos, pero el servidor vuelve a validar todo.
- Los errores de credenciales y registro son genéricos: nunca revelan si un correo existe.

## Google OAuth (clientas únicamente)

Rutas `GET /api/auth/google` y `GET /api/auth/google/callback`: PKCE S256, `state`/`nonce` en cookie HttpOnly `dk_oauth`, verificación RS256 del `id_token` contra JWKS de Google (issuer, audience, expiración, nonce, `email_verified`), mapeo a `Customer` vía `googleSubHash` (HMAC del `sub`) y emisión de la misma cookie firmada que el login con contraseña. Nunca crea ni abre sesión `User` (staff).

Activación (sin secreto ni flag, el botón se muestra deshabilitado con «Acceso con Google próximamente»):

1. Aplicar `prisma db push` para crear `Customer.googleSubHash` (ya en `prisma/schema.prisma`).
2. Configurar `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL` y `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`.
3. Registrar `{APP_URL}/api/auth/google/callback` como URI de redirección autorizada.

## Verificación

- `npx tsc --noEmit` y `npm run build`: sin errores.
- Contrastes AA sobre crema/papel: tinta/crema 14.33, bronce/crema 5.77, texto suave/crema 7.21, tinta/oro 6.07, error/papel 8.25, bronce/papel 6.22. El foco combina borde dorado y contorno bronce (2 px, offset 2–3 px).
- Responsive: `≥1024px` split 58/42 con geometría animada solo con `prefers-reduced-motion: no-preference`; `<1180px` la barra inferior flotante del header público se reserva con `--bottom-bar: 5.5rem + env(safe-area-inset-bottom)` más 1.5rem de margen en `.dka`, y `scroll-margin-bottom` en inputs y botones, de modo que en 360 y 768 ningún campo queda cubierto.
- Verificación HTTP de `/mi-cuenta`, `/login`, `/auth/google-g.svg` y `/api/auth/google` sin configurar: botón deshabilitado con aviso, `noValidate`, `aria-live`, enlaces legales `/aviso-de-privacidad` y `/terminos-y-condiciones`, sin `dangerouslySetInnerHTML` ni base64 en el código de acceso.
