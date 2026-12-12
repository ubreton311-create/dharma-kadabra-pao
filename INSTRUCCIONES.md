# Dharma Kadabra: rediseño 2027 de la página principal

Instrucciones para el agente que aplica los cambios en el repositorio de `dharma-kadabra.vercel.app`.
El diseño está **aprobado por el dueño del proyecto**. La referencia visual y de comportamiento es `referencia/prototipo.html`.

## 1. Alcance y reglas

- Solo la página principal (`/`). No cambiar `/tienda`, el dashboard ni el backend.
- Conservar los colores institucionales: crema `#F8F5F0`, dorado `#C59B5F`, café `#2C221E`.
- Conservar la información. Si el texto o dato actual del sitio difiere del prototipo, **gana el sitio actual**.
- No romper funciones existentes: sesión, carrito, reservas, newsletter, asistente, enlaces legales.
- Trabajar en una rama nueva y entregar una vista previa antes de publicar en producción.

## 2. Contenido del paquete

| Ruta | Qué es |
|---|---|
| `referencia/prototipo.html` | Prototipo completo en un archivo; abrir en el navegador |
| `fuente/page.html` | Marcado y CSS |
| `fuente/main.js` | Efectos; exporta `mount(A)` y devuelve `destroy()` |
| `fuente/proto.js`, `build.py`, `package.json` | Para regenerar el prototipo |
| `assets/*.webp` | Piezas recortadas sin fondo, fotos y logo |

Regenerar: `cd fuente && npm install && python3 build.py`.

## 3. Antes de escribir código

1. Identificar framework, sistema de estilos, fuentes y componentes de la página actual.
2. Localizar de dónde salen: fase lunar, rituales, guías, precios, diapositivas del banner y textos.
3. Revisar si encabezado y pie son compartidos con otras rutas.
4. Guardar capturas de la página actual (escritorio y celular) para comparar.

## 4. Estructura de la página (en este orden)

| # | Sección | `id` | Efecto |
|---|---|---|---|
| 1 | Banner 3D | `inicio` | Fijo durante `320vh`; 3 escenas ligadas al scroll |
| 2 | Fase lunar y ritual | | Tarjeta con inclinación y luz |
| 3 | Manifiesto | | Palabras que se iluminan al avanzar; foto con paralaje |
| 4 | Paola Hernández | | Retrato en arco con inclinación 3D |
| 5 | Próximos rituales | `agenda` | Geometría sagrada giratoria |
| 6 | Lecturas | `servicios` | Tarjetas en arco con sello animado |
| 7 | Comunidad | `colaboradores` | Retratos con profundidad y zoom |
| 8 | Refugio y pilares | `pilares` | Paralaje e iconos que giran |
| 9 | Beneficios | `beneficios` | Filas que se iluminan |
| 10 | Cierre | | Paralaje |
| 11 | Pie | | Sin efectos nuevos |

Globales: halo de luz en el cursor, polvo dorado, onda al tocar, botones magnéticos, hilo de avance superior, menú flotante (barra inferior por debajo de 1180 px).

Escenas del banner: **1** titular y botones; **2** nombre de la marca con la merkaba al centro y el aro de runas; **3** "Conecta · Transforma · Armoniza".

## 5. Integración

### Estilos
El CSS del prototipo es global (`*`, `body`, `h1`, `h2`, `section`, `header`, `nav`, `footer`). **No pegarlo tal cual.** Limitarlo a un contenedor (`.dk-home`) o convertirlo al sistema del proyecto, para que no afecte `/tienda` ni el dashboard.

- Sustituir las familias `PF` e `IN` por las fuentes ya cargadas en el proyecto (Playfair Display e Inter en el prototipo, a confirmar) mediante `--serif` y `--sans`.
- El banner usa `position: sticky`: ningún ancestro puede tener `overflow: hidden` o `auto`.
- Si encabezado y pie son compartidos, aplicar el estilo nuevo solo en `/` mediante una variante.

### Efectos
- Instalar `three@0.160` si no existe. Si el proyecto ya usa otra versión, probar con esa antes de duplicarla.
- Cargar `main.js` solo en el cliente y bajo demanda, para no engordar otras rutas.
- Llamar `destroy()` al salir de la página.

Ejemplo si el proyecto usa React o Next.js:

```jsx
'use client';
import { useEffect } from 'react';

const A = Object.fromEntries(
  ['flor','yantra','cuadro','ovalo','gota','rombo','aro','moneda',
   'logo','taller','paola','lucia','mateo','isabel','bosque','calma']
  .map(n => [n, `/images/home/${n}.webp`]));

export default function HomeEffects() {
  useEffect(() => {
    let destroy, gone = false;
    import('./main.js').then(m => { if (!gone) destroy = m.mount(A); });
    return () => { gone = true; destroy?.(); };
  }, []);
  return null;
}
```

`mount` busca estos elementos, que deben existir al llamarla: `#inicio`, `#stage`, `#gl`, `#fx`, `#halo`, `#hilo`, `#toast`, `#news`, `#snd` (con un `span`), `#frase`, `#steps button` (3), `#count`, `#prev`, `#next`, `.scene` (3), y las clases `.tilt`, `.btn`, `.par`, además de `[data-nav]` y `[data-img]`.

`mount` modifica el DOM de `#frase` (envuelve cada palabra) y asigna `src` a `[data-img]`. En React, dejar esos nodos estáticos o rehacer ambas cosas dentro del componente.

## 6. Quitar lo que es solo de prototipo

- Atributos `data-demo` y su manejador: conectar cada botón a la ruta o acción que usa hoy el sitio (Quiénes somos, Conoce nuestra historia, Reserva tu sesión, Ver calendario, Comenzar prueba gratis, carrito, Mi Cuenta, redes, políticas, Acceso equipo, botón de la flama).
- Manejador de `#news` que muestra un aviso: usar el envío real y quitar ese bloque de `main.js`.
- `#toast`: usar el sistema de avisos del proyecto o eliminarlo, junto con la función `toast`.
- Fase lunar: el texto, la fecha y el dibujo de la luna (`.orb`) están fijos. Conectarlos al cálculo real.
- Rituales: el prototipo muestra el estado vacío. Mantener la lista dinámica cuando haya eventos.
- Banner: la captura de origen solo mostraba la diapositiva 2 de 3. Revisar en el repositorio las otras dos. Si tienen texto o enlaces propios, **consultar al dueño** antes de eliminarlos.

## 7. Imágenes

Las de `assets/` salen de una captura de pantalla. Para fotos, retratos y logo, **usar los originales del repositorio**. Los talismanes recortados (`flor`, `yantra`, `cuadro`, `ovalo`, `gota`, `rombo`, `aro`, `moneda`) se usan tal cual salvo que existan originales de mayor resolución; en ese caso, entregarlos como WebP o PNG con fondo transparente, hasta 1024 px por lado.

## 8. Rendimiento y accesibilidad

- El texto del titular debe renderizarse en servidor y verse sin esperar al 3D.
- Precargar solo las imágenes del banner; las demás con carga diferida.
- Mantener: `prefers-reduced-motion`, sonido apagado por defecto, respaldo sin WebGL, foco visible.
- Pendiente de agregar: enlace "Saltar al contenido" y textos alternativos según las fotos originales.
- En el prototipo, el 3D deja de dibujarse cuando el banner sale de pantalla; conservarlo así.

## 9. Criterios de aceptación

- [ ] Se ve y se comporta como el prototipo en 1440×900 y 390×844, sin desplazamiento horizontal.
- [ ] Probado en un iPhone y un Android reales: fluidez, scroll táctil y barra inferior.
- [ ] Sin errores en consola.
- [ ] Ir de `/` a `/tienda` y volver varias veces no duplica efectos ni aumenta el consumo de memoria.
- [ ] `/tienda` y el dashboard se ven igual que antes.
- [ ] Todos los botones y el newsletter funcionan de verdad.
- [ ] Ningún aviso de "Prototipo" visible.
- [ ] Lighthouse móvil comparado con el de la página actual; reportar ambos.

## 10. Entrega

Reportar: archivos modificados, enlace de vista previa, resultado de los criterios y cualquier diferencia entre el prototipo y el sitio real que requiera decisión del dueño.
