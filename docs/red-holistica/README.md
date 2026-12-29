# Landing «Red holística» · Dharma Kadabra

Landing pública de la red social holística: conexiones conscientes por
intención y compatibilidad real —amor, tribu, propósito y práctica— que empieza
en América y camina hacia el mundo.

- **Ruta:** `/red-holistica` (alias corto `/conexiones`, que redirige).
- **Flag:** `FEATURE_DK_HOLISTIC_LANDING`, apagado por defecto.
- **No cobra** y **no envía correos**: por ahora solo registra la lista de espera.
- **No toca** Prisma, Stripe, booking, tienda, agenda, Cozy ni `/mi-cuenta`.

---

## Ronda 2 · lo que cambió tras la revisión

1. **Hero nuevo y buscador de ciudad.** Portada editorial con el titular en
   Playfair, el lead y los CTAs a la izquierda; a la derecha, el lienzo de la
   ruta con la tarjeta «Ahora buscas». Debajo (y dentro del mismo bloque), la
   tira con el buscador «¿Desde qué ciudad quieres conectar?» y el selector de
   intención, que enciende los nodos del lienzo. Cierra la franja de olas
   *México · LatAm · USA · Europa · Mundo*.
2. **Mapa de ciudades.** 21 ciudades base en cuatro olas, tarjeta **Tu ciudad ·
   En formación** para cualquier ciudad escrita (con estado/región, país y zona
   horaria), filtro por ola/región, búsqueda por ciudad-estado-país y estado
   vacío honesto. El carrusel móvil vuelve al inicio al filtrar o buscar.
3. **FAQ completo y navbar sobre oscuro.** Las seis respuestas abren a la vez
   (sin repetir ni cortar texto) y la barra cambia a tinta cuando pasa sobre la
   sección anclada, sin costura y con contraste AA.

Nada de esto toca Prisma, los círculos, la academia, el booking ni la tienda.

---

## Cómo verla

```bash
# local
FEATURE_DK_HOLISTIC_LANDING=true npm run dev
#   → http://localhost:3000/red-holistica

# build de revisión
FEATURE_DK_HOLISTIC_LANDING=true npm run build && FEATURE_DK_HOLISTIC_LANDING=true npm start
```

Con el flag apagado:

| Ruta | Respuesta |
| --- | --- |
| `/red-holistica` | 404 |
| `/conexiones` | 404 |
| `POST /api/waitlist` | 404 (JSON, sin distinguir el motivo) |
| Home | Idéntica a antes: la banda «Nuevo · Red social holística» no se pinta |

> **Home es estática.** El flag se resuelve en el build, igual que el resto de
> flags del repositorio; `/red-holistica` se evalúa en cada petición. Si cambias
> la variable en Vercel, haz **Redeploy** para que la banda de Home y la ruta
> queden sincronizadas.

Para revisar sin tocar producción, la variable está definida **solo en el
entorno Preview** de Vercel (`FEATURE_DK_HOLISTIC_LANDING=true`). Cada
despliegue de preview la toma al construir; Production sigue apagada hasta el
visto bueno.

La banda de Home vive en `components/dk/holistic-invite.tsx` y se inserta entre
el hero y la franja lunar **solo** con el flag encendido (`app/page.tsx`). Home
Génesis no se reescribió.

---

## Qué hay en pantalla

| # | Sección | Qué hace |
| --- | --- | --- |
| 1 | **Hero** | Portada editorial a pantalla completa: titular, rueda y constelación con las cuatro intenciones, buscador de ciudad («¿Desde qué ciudad quieres conectar?») y selector de intención que enciende los nodos de la ruta. Debajo, la franja de expansión *México · LatAm · USA · Europa · Mundo*. |
| 2 | **Manifiesto** | Texto fijo a la izquierda; cuatro frases numeradas que aparecen al entrar y la comparativa *Redes de ruido / Red de presencia*. |
| 3 | **Match holístico** | Tres pasos + demo real: selector de intención (`radiogroup` con flechas), pila de tarjetas con arrastre (>90 px) y botones *Pasar / Me interesa*. Nada viaja al servidor. |
| 4 | **Ciudades** | Sección anclada con **21 ciudades base en cuatro olas**, filtro por ola/región, búsqueda («Ciudad, estado o país») y tarjeta **Tu ciudad · En formación** para cualquier ciudad que escriba la persona. En móvil es un carrusel con `scroll-snap`. |
| 5 | **Círculos** | Carrusel con `scroll-snap` (ratón, trackpad, teclado y touch). |
| 6 | **Cozy IA** | Qué hace, tres límites explícitos, conversación de ejemplo con fuentes y controles de privacidad (checkbox nativos). |
| 7 | **Academia** | Cursos, práctica y bitácora privada + cita de cierre. |
| 8 | **Lista de espera** | Tarjeta «todavía no hay cobros» + formulario (nombre, correo, ciudad —incluida «otra»—, intención, consentimiento y aviso LFPDPPP). |
| 9 | **FAQ, cierre y pie** | Seis preguntas en acordeón, banda dorada de cierre y pie con legales reales. |

### Capturas

Retratos completos cosidos desde capturas de viewport (reduced-motion, sin
cabecera fija para que la costura sea limpia). Las capturas actuales son de la
v1; la v2 (Hero con ruta, carrusel con Rosarito/Mérida/Santiago y tarjeta
«Tu ciudad», FAQ y navbar sobre oscuro) se verifica desde el Preview de
Vercel —en el sandbox de desarrollo no hay navegador disponible para
descargar, así que no se fabrican imágenes de respaldo—:

| 1440 | 768 | 360 |
| --- | --- | --- |
| ![Completo 1440](./capturas/red-holistica-1440.webp) | ![Completo 768](./capturas/red-holistica-768.webp) | ![Completo 360](./capturas/red-holistica-360.webp) |

**Hero nuevo y buscador de ciudad**

| Portada 1440 | Intención activa | Ciudad escrita a mano |
| --- | --- | --- |
| ![Inicio 1440](./capturas/inicio-1440.webp) | ![Propósito](./capturas/inicio-intencion-1440.webp) | ![Valle de Guadalupe](./capturas/inicio-ciudad-1440.webp) |

| Portada 768 | Portada 360 |
| --- | --- |
| ![Inicio 768](./capturas/inicio-768.webp) | ![Inicio 360](./capturas/inicio-360.webp) |

**Mapa por olas, «Tu ciudad» y búsqueda**

| Inicio del recorrido | Tu ciudad | Filtro LatAm |
| --- | --- | --- |
| ![Mapa inicio](./capturas/mapa-1440-inicio.webp) | ![Tu ciudad](./capturas/mapa-1440-a.webp) | ![LatAm](./capturas/mapa-latam-1440.webp) |

| Recorrido | Mapa 768 | Carrusel 360 |
| --- | --- | --- |
| ![Mapa b](./capturas/mapa-1440-b.webp) | ![Mapa 768](./capturas/mapa-768.webp) | ![Mapa 360](./capturas/mapa-360.webp) |

| Carrusel deslizado | Búsqueda «chile» |
| --- | --- |
| ![Carrusel](./capturas/mapa-carrito-360.webp) | ![Chile](./capturas/mapa-chile-360.webp) |

**Barra sobre fondo oscuro, FAQ completo y lista de espera**

| Nav oscura 1440 | Nav oscura 360 |
| --- | --- |
| ![Nav oscura 1440](./capturas/navbar-oscuro-1440.webp) | ![Nav oscura 360](./capturas/navbar-oscuro-360.webp) |

| FAQ 1440 (seis abiertas) | FAQ 360 |
| --- | --- |
| ![FAQ completo](./capturas/faq-completo-1440.webp) | ![FAQ 360](./capturas/faq-completo-360.webp) |

| Lista precargada | Registro enviado (temporal) |
| --- | --- |
| ![Lista](./capturas/lista-espera-1440.webp) | ![Enviado](./capturas/lista-espera-enviada-1440.webp) |

![Banda de Home](./capturas/home-banda-1440.webp)

*La banda de Home: entre la franja lunar y «Piedras de los siete chakras». Es el único punto del Home Génesis que cambia, y solo con el flag encendido.*

Más piezas en [`./capturas`](./capturas):

- `manifiesto-1440`, `como-funciona-1440`, `match-holistico-1440`,
  `circulos-1440`, `cozy-1440`, `academia-1440`, `faq-1440`, `cierre-1440`.
- `lista-espera-768`, `lista-espera-360`.
- `foco-teclado-1440`: anillo de foco visible sobre el CTA del hero.

---

## Lista de espera: estados honestos

`POST /api/waitlist` valida con Zod (`nombre`, `correo`, `ciudad`, `intencion`,
`origen`, honeypot `web`) y **nunca cobra ni envía correo**.

| Situación | HTTP | Cuerpo | Qué ve la persona |
| --- | --- | --- | --- |
| Guardado en `CommunityWaitlist` | 201 | `{ ok, almacenamiento: "base-de-datos" }` | «Estás en la lista.» |
| Correo repetido | 200 | `{ ok, duplicado: true }` | «Ya estabas en la lista.» |
| Entorno sin `DATABASE_URL` (vista previa) | 202 | `{ ok, almacenamiento: "temporal" }` | «Tu registro quedó en esta vista previa y es temporal…» |
| Base configurada que falla | 503 | `{ ok: false, code: "SIN_ALMACEN" }` | «No pudimos registrarte ahora.» |
| Datos inválidos | 400 | `{ ok: false, error }` | Mensaje del campo |
| Honeypot relleno | 202 | `{ ok, almacenamiento: "descartado" }` | (no se guarda nada) |

- La tabla es la que ya existe: `CommunityWaitlist` (`email` único + `note`).
  La nota guarda `[red-holistica] nombre · ciudad · intención` y, cuando la
  visitante la escribe, `· estado/región · país · zonaHoraria`, así que el panel
  puede filtrar por origen, ciudad y país sin migración nueva. El formulario
  acepta cualquier ciudad del mundo (con sugerencias del catálogo, países y
  zonas IANA) y llega precargado desde el buscador del Hero (`?ciudad=…`).
- Sin `DATABASE_URL`, los registros viven en memoria del proceso (tope de 500,
  sin repetir correos) y el log solo escribe el correo enmascarado.
- **No se añadió ninguna columna ni migración.** Conectar los círculos y la
  academia a la base queda para después de validar esta landing.

---

## Accesibilidad y movimiento

- Paleta del brief con contrastes calculados (WCAG AA):

  | Uso | Par | Contraste |
  | --- | --- | --- |
  | Texto principal | `#2B211C` / `#F8F4EE` | 14.3:1 |
  | Acento, cejas, enlaces | `#7A5A28` / `#F8F4EE` | 5.8:1 |
  | Acento sobre arena | `#7A5A28` / `#EFE6D8` | 5.1:1 |
  | CTA (oro) | `#2B211C` / `#C49A5A` | 6.1:1 |
  | Secciones oscuras | `#F8F4EE` / `#2B211C` | 14.3:1 |
  | Texto secundario | tinta 78% sobre crema | 7.3:1 |

  El oro puro **no** se usa como texto sobre crema (2.4:1): solo filetes, nodos
  y números decorativos.

- Un solo `h1`; nueve `h2` (una por sección); jerarquía sin saltos.
- Foco visible (`outline` bronce, oro en fondos oscuros) en enlaces, chips,
  botones, tarjeta arrastrable, visor del mapa con sus controles, formulario y acordeón.
- FAQ con `aria-expanded` / `aria-controls`; el panel cerrado usa `hidden`.
- Selector de intención como `radiogroup` con flechas, Home y End.
- Demo y formulario anuncian resultados en `role="status"` / `role="alert"`.
- `prefers-reduced-motion`: sin parallax, sin reveals y sin animaciones de la
  ruta (el mapa ya es carrusel nativo en todos los anchos). Todo el contenido
  queda visible también sin JavaScript (la clase `.rh-js` se añade al montar).
- Navbar siempre sobre fondo crema casi opaco (con sombra al hacer scroll):
  legible sobre secciones oscuras sin cortes; a 360 px el logo se compacta.

---

## QA ejecutado (29 dic 2026)

| Comprobación | Resultado |
| --- | --- |
| `npx tsc --noEmit` | limpio |
| `npm run build` (flag encendido) | compila; `/red-holistica` 8.73 kB · 115 kB first load |
| `npm test` | 383 pruebas, 383 en verde |
| Chromium 1440 / 768 / 360 | `scrollWidth === innerWidth` en los tres; 0 errores de consola |
| Reveals | 27/27 elementos revelados al recorrer la página |
| Mapa | 21 ciudades + «Tu ciudad» + «Mundo»; `LatAm` → «8 de 21 ciudades»; `chile` → Santiago y Viña del Mar («2 de 21 ciudades»); `kyoto` → estado vacío «Todavía no está esa ciudad» |
| FAQ | las seis respuestas abren a la vez (292/192/238/255/340/212 caracteres), sin repetir ni cortar texto |
| Hero | buscador y selector de intención dentro del hero; «Valle de Guadalupe» genera chip y tarjeta; el carrusel vuelve al inicio al filtrar o buscar |
| `prefers-reduced-motion` | sin desbordes; mapa en carrusel; contenido completo visible |
| Flag apagado | `/red-holistica` y `/conexiones` → 404; `POST /api/waitlist` → 404; Home sin banda |
| Rutas existentes | `/`, `/agenda`, `/tienda`, `/planes`, `/mi-cuenta` → 200; `/dashboard` → 307 a login |

Verificado también: el formulario se envía de verdad (estado `temporal` sin base),
el chip de intención cambia la pila de perfiles, el arrastre y los botones avanzan,
y el acordeón abre/cierra.

---

## Archivos

```
app/red-holistica/page.tsx          ruta principal (flag + metadata + 404)
app/conexiones/page.tsx             alias que redirige a /red-holistica
app/api/waitlist/handler.ts         POST de la lista de espera
app/api/[...path]/route.ts          registro de la ruta `waitlist`
lib/holistica/waitlist.ts           validación, nota, estados y memoria temporal
lib/features.ts                     + FEATURE_DK_HOLISTIC_LANDING
components/red-holistica/
  landing-data.ts                   copy ES, ciudades, perfiles, config
  simbolos.tsx                      glifos SVG (sin fuentes exóticas)
  scroll-fx.tsx                     barra de progreso, reveals y sombra de navbar
  match-demo.tsx                    selector + swipe (solo cliente)
  lista-espera.tsx                  formulario (solo cliente)
  faq.tsx                           acordeón (solo cliente)
  hero.tsx                          ruta dorada, selector de intención y buscador de ciudad (cliente)
  mapa.tsx                          carrusel de ciudades por olas + buscador universal (cliente)
  secciones.tsx                     navbar, manifiesto, círculos, cozy, academia, cierre y pie
  red-holistica.tsx                 composición (Server Component)
  red-holistica.css                 estilos con prefijo `rh-`
components/dk/holistic-invite.tsx   banda de Home (solo con el flag)
components/landing/cozy-global-widget.tsx  oculta el botón flotante en la landing
tests/red-holistica.test.mjs        contrato del registro y reglas de la pieza
docs/red-holistica/                 esta guía + capturas
```

---

## Decisiones para validar con Paola

1. **Runas → SVG.** El brief pedía `Noto Sans Runic` para las intenciones. El
   repositorio no empaqueta esa fuente y sin ella los glifos caen en cuadros
   vacíos; cada intención lleva ahora un trazo propio (dos órbitas, tres
   presencias, semilla, respiración). Si se quiere la fuente real, se añade el
   `.woff2` a `app/fonts` y se cambia el glifo por texto.
2. **Cifras por ciudad.** `espera` y `circulos` son opcionales: hoy no se pasa
   ninguna, así que no se muestra ningún número. Cuando existan datos reales,
   `ciudades` acepta ambos campos y la tarjeta los pinta.
3. **Ciudades abiertas y olas.** Cualquier ciudad del mundo puede registrarse
   (ciudad + estado/región + país + zona horaria IANA) y la tarjeta «Tu ciudad»
   aparece al inicio del recorrido. Las 21 base se agrupan en cuatro olas
   (México semilla, LatAm, Norteamérica, Europa) y «Mundo» cierra la pista.
4. **Orden de ciudades.** Se respeta la lista del brief (México → Colombia →
   Argentina → Miami → Madrid → Lisboa). Si Miami debe ir antes que el cono sur,
   se cambia el arreglo en `landing-data.ts` y nada más.
5. **Respuesta a «¿Es solo para mujeres?».** Se redactó una versión abierta a
   quien comparte los valores; conviene confirmar la postura con la fundadora.
6. **Cozy en la landing.** El botón flotante global se oculta en esta ruta
   (tapaba las tarjetas del hero); la sección de Cozy explica el asistente. El
   widget y `/api/cozy` siguen intactos en el resto del sitio.
7. **OG image.** Se reutiliza `public/og/inicio.jpg` hasta tener una pieza propia
   de la red; se genera cuando haya arte final.

## Lo que sigue (no en este PR)

- Conectar círculos y academia a la base de datos **después** de validar esta
  landing en producción.
- Emails de confirmación de la lista de espera (hoy no se envían).
- Panel para leer los registros por ciudad/intención usando el prefijo
  `[red-holistica]` de la nota.
