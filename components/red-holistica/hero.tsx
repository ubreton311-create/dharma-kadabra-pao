"use client";

/**
 * Hero cinematográfico de la red holística · isla cliente.
 *
 * Tres piezas vivas sobre la identidad fija (crema, oro, tinta, bronce):
 * 1. **Ruta dorada de fondo**: constelación editorial que conecta
 *    Tijuana/Rosarito → CDMX → Bogotá → Santiago → Buenos Aires → Miami →
 *    Madrid → Mundo, con parallax suave (`--par`) y aura orgánica cálida.
 * 2. **Selector rápido de intención**: al elegir (amor, tribu, propósito o
 *    práctica) los nodos de la ruta se «encienden» y el aviso se comparte con
 *    el demo de match y con el formulario de lista de espera.
 * 3. **Mini-buscador de ciudad**: cualquier ciudad del mundo. Al enviar,
 *    guarda la ciudad elegida, la refleja en la URL (`?ciudad=…`) y lleva a
 *    la lista de espera con la ciudad ya precargada.
 *
 * Todo el movimiento se apaga con `prefers-reduced-motion` (CSS + clase
 * `.rh-rm` de `scroll-fx.tsx`); el contenido se lee sin JavaScript porque el
 * marcado inicial ya trae el titular, la ruta etiquetada y los enlaces.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  anunciarCiudadVisitada,
  anunciarIntencion,
  ciudadesCatalogo,
  config,
  copy,
  leerCiudadDesdeUrl,
  nodosRutaHero,
  ORDEN_INTENCIONES,
  resolverCiudadTexto,
  sv,
  type Intencion,
} from "./landing-data";
import { Flecha, GlifoIntencion, Rueda, Ubicacion } from "./simbolos";

/** Coordenadas editoriales de la ruta en el lienzo 760 × 520 (orden fijo). */
const PUNTOS_RUTA: { x: number; y: number; dx: number; dy: number; anchor: "start" | "middle" | "end"; movilOculta?: boolean }[] = [
  { x: 96, y: 98, dx: 0, dy: -18, anchor: "middle" },
  { x: 178, y: 188, dx: -16, dy: 4, anchor: "end" },
  { x: 258, y: 278, dx: -16, dy: 4, anchor: "end" },
  { x: 332, y: 418, dx: -16, dy: 6, anchor: "end" },
  { x: 458, y: 468, dx: 0, dy: 28, anchor: "middle" },
  { x: 548, y: 288, dx: 18, dy: 4, anchor: "start" },
  { x: 658, y: 152, dx: 0, dy: -18, anchor: "middle" },
  { x: 712, y: 82, dx: 0, dy: 30, anchor: "middle" },
];

const RUTA_D =
  "M96 98 C138 128 152 154 178 188 C202 226 228 248 258 278 C288 316 308 368 332 418 C360 456 406 466 458 468 C506 452 532 372 548 288 C562 226 606 176 658 152 C684 128 700 106 712 82";

/** Motas de aura alrededor de la ruta: deterministas, sin aleatoriedad. */
const MOTAS: [number, number, number][] = [
  [150, 70, 2.2], [230, 130, 1.6], [310, 220, 2.4], [410, 330, 1.8], [500, 200, 2.1],
  [610, 250, 1.5], [660, 340, 2.3], [520, 410, 1.6], [380, 140, 1.4], [90, 260, 1.7],
  [700, 180, 1.4], [240, 350, 1.5], [440, 90, 1.3], [590, 90, 1.6],
];

/** Ejemplos clicables del mini-buscador (una semilla, una escondida, una lejana). */
const EJEMPLOS_CIUDAD = ["Rosarito", "Mérida", "Santiago de Chile"] as const;

function RutaMapa({ encendida }: { encendida: boolean }) {
  const nodos = nodosRutaHero();
  return (
    <svg
      viewBox="0 0 760 520"
      className={`rh-ruta-svg${encendida ? " is-viva" : ""}`}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="rh-ruta-degradado" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c49a5a" />
          <stop offset="55%" stopColor="#a87f3f" />
          <stop offset="100%" stopColor="#7a5a28" />
        </linearGradient>
      </defs>

      {/* Aura orgánica: halos suaves tras los extremos de la ruta. */}
      <circle cx="150" cy="140" r="120" className="rh-ruta-aura" />
      <circle cx="620" cy="180" r="140" className="rh-ruta-aura" />
      <circle cx="400" cy="420" r="150" className="rh-ruta-aura rh-ruta-aura-suave" />

      {MOTAS.map(([x, y, r], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} className="rh-ruta-mota" style={{ animationDelay: `${(i % 5) * 0.9}s` }} />
      ))}

      {/* Línea de ruta fantasma + ruta dorada principal. */}
      <path d={RUTA_D} fill="none" className="rh-ruta-linea-fantasma" strokeWidth="1.4" />
      <path d={RUTA_D} fill="none" stroke="url(#rh-ruta-degradado)" className="rh-ruta-linea" strokeWidth="2.2" strokeLinecap="round" />

      {PUNTOS_RUTA.map((punto, i) => {
        const nodo = nodos[i];
        if (!nodo) return null;
        const esMundo = nodo.id === "mundo";
        return (
          <g key={nodo.id} className={`rh-ruta-nodo${esMundo ? " rh-ruta-nodo-mundo" : ""}`}>
            <circle cx={punto.x} cy={punto.y} r={esMundo ? 17 : 12} className="rh-ruta-halo" style={{ animationDelay: `${i * 0.45}s` }} />
            <circle
              cx={punto.x}
              cy={punto.y}
              r={esMundo ? 7.5 : 5}
              className="rh-ruta-punto"
              style={{ animationDelay: `${i * 0.45}s` }}
            />
            <text
              x={punto.x + punto.dx}
              y={punto.y + punto.dy}
              textAnchor={punto.anchor}
              className={`rh-ruta-etiqueta${punto.movilOculta ? " rh-ruta-etiqueta-oculta-movil" : ""}`}
            >
              {nodo.nombre}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function Hero() {
  const h = copy.hero;
  const [intencion, setIntencion] = useState<Intencion>("amor");
  const [ciudadTexto, setCiudadTexto] = useState("");
  const [errorCiudad, setErrorCiudad] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const chips = useRef<Array<HTMLButtonElement | null>>([]);

  /* Intención llegada por URL (`?intencion=`) al cargar. */
  useEffect(() => {
    const { intencion: desdeUrl } = leerCiudadDesdeUrl();
    if (desdeUrl) setIntencion(desdeUrl);
  }, []);

  const elegirIntencion = useCallback((valor: Intencion) => {
    setIntencion(valor);
    anunciarIntencion(valor);
  }, []);

  const teclasChips = (evento: KeyboardEvent<HTMLDivElement>) => {
    const actual = ORDEN_INTENCIONES.indexOf(intencion);
    const mover = (destino: number) => {
      evento.preventDefault();
      const siguiente = (destino + ORDEN_INTENCIONES.length) % ORDEN_INTENCIONES.length;
      elegirIntencion(ORDEN_INTENCIONES[siguiente]);
      chips.current[siguiente]?.focus();
    };
    if (evento.key === "ArrowRight" || evento.key === "ArrowDown") mover(actual + 1);
    else if (evento.key === "ArrowLeft" || evento.key === "ArrowUp") mover(actual - 1);
    else if (evento.key === "Home") mover(0);
    else if (evento.key === "End") mover(ORDEN_INTENCIONES.length - 1);
  };

  /** Lleva a la lista de espera con la ciudad (y la intención) ya puestas. */
  const irAListaConCiudad = useCallback(
    (texto: string): boolean => {
      const limpio = texto.trim();
      if (limpio.length < 2) {
        setErrorCiudad(h.ciudadVacia);
        setConfirmacion("");
        return false;
      }
      const visitada = resolverCiudadTexto(limpio, ciudadesCatalogo);
      anunciarCiudadVisitada(visitada);
      anunciarIntencion(intencion);
      setErrorCiudad("");
      setConfirmacion(`${h.ciudadOk} ${visitada.nombre}${visitada.pais ? ` · ${visitada.pais}` : ""}.`);

      try {
        const url = new URL(window.location.href);
        url.searchParams.set("ciudad", visitada.nombre);
        if (visitada.pais) url.searchParams.set("pais", visitada.pais);
        if (visitada.zonaHoraria) url.searchParams.set("zona", visitada.zonaHoraria);
        url.searchParams.set("intencion", intencion);
        window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}#lista`);
      } catch {
        /* sin URL manipulable, el evento + la sesión siguen llevando el dato */
      }

      const destino = document.getElementById("lista");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      destino?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      window.setTimeout(() => document.getElementById("rh-h-lista")?.focus({ preventScroll: true }), reduce ? 0 : 450);
      return true;
    },
    [h.ciudadOk, h.ciudadVacia, intencion],
  );

  const enviarCiudad = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    irAListaConCiudad(ciudadTexto);
  };

  const intencionActual = copy.intenciones[intencion];

  return (
    <section id="inicio" className="rh-hero" data-intencion={intencion} aria-labelledby="rh-h1">
      <div className="rh-hero-aura" aria-hidden="true" style={sv({ "--par": 0.18 })}>
        <span className="rh-hero-aura-1" />
        <span className="rh-hero-aura-2" />
        <span className="rh-hero-rueda">
          <Rueda />
        </span>
      </div>

      <div className="rh-cont rh-hero-grid">
        <div className="rh-hero-texto" style={sv({ "--par": 0.05 })}>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {h.ceja}
          </p>
          <h1 id="rh-h1" className="rh-serif">
            {h.h1a} <em>{h.h1b}</em>
          </h1>
          <p className="rh-lead">{h.sub}</p>

          <div className="rh-hero-intenciones">
            <p className="rh-hero-int-titulo" id="rh-hero-int-titulo">
              {h.intencionTitulo}
            </p>
            <div
              role="radiogroup"
              aria-labelledby="rh-hero-int-titulo"
              aria-describedby="rh-hero-int-desc"
              className="rh-hero-chips"
              onKeyDown={teclasChips}
            >
              {ORDEN_INTENCIONES.map((valor, i) => {
                const activa = intencion === valor;
                return (
                  <button
                    key={valor}
                    ref={(el) => {
                      chips.current[i] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={activa}
                    tabIndex={activa ? 0 : -1}
                    className={`rh-hero-chip${activa ? " is-on" : ""}`}
                    onClick={() => elegirIntencion(valor)}
                  >
                    <GlifoIntencion intencion={valor} size={19} />
                    {copy.intenciones[valor].t}
                  </button>
                );
              })}
            </div>
            <p className="rh-hero-int-desc" id="rh-hero-int-desc" role="status" aria-live="polite">
              <b>{intencionActual.t}.</b> {intencionActual.d} {h.intencionAyuda}
            </p>
          </div>

          <form className="rh-hero-buscador" onSubmit={enviarCiudad} role="search" aria-label={h.ciudadTitulo}>
            <label className="rh-hero-buscador-label" htmlFor="rh-hero-ciudad">
              <Ubicacion size={16} />
              {h.ciudadTitulo}
            </label>
            <div className="rh-hero-buscador-row">
              <input
                id="rh-hero-ciudad"
                name="ciudad_hero"
                type="text"
                value={ciudadTexto}
                onChange={(evento) => {
                  setCiudadTexto(evento.target.value);
                  if (errorCiudad) setErrorCiudad("");
                }}
                placeholder={h.ciudadPlaceholder}
                list="rh-hero-ciudades-sugeridas"
                autoComplete="off"
                aria-invalid={errorCiudad ? true : undefined}
                aria-describedby={errorCiudad ? "rh-hero-ciudad-error" : "rh-hero-ciudad-ayuda"}
              />
              <datalist id="rh-hero-ciudades-sugeridas">
                {ciudadesCatalogo.map((ciudad) => (
                  <option key={ciudad.id} value={`${ciudad.nombre}, ${ciudad.pais}`}>
                    {ciudad.nombre} · {ciudad.pais}
                  </option>
                ))}
              </datalist>
              <button className="rh-btn rh-btn-oro rh-hero-buscador-btn" type="submit">
                {h.ciudadBoton}
                <Flecha />
              </button>
            </div>
            <p className="rh-hero-buscador-ayuda" id="rh-hero-ciudad-ayuda">
              {h.ciudadEjemplos}{" "}
              {EJEMPLOS_CIUDAD.map((ejemplo, i) => (
                <span key={ejemplo}>
                  <button
                    type="button"
                    className="rh-hero-ejemplo"
                    onClick={() => {
                      setCiudadTexto(ejemplo);
                      irAListaConCiudad(ejemplo);
                    }}
                  >
                    {ejemplo}
                  </button>
                  {i < EJEMPLOS_CIUDAD.length - 1 ? " · " : ""}
                </span>
              ))}
              . Cualquier ciudad del mundo cuenta: si aún no está en la ruta, nace contigo.
            </p>
            {errorCiudad && (
              <p className="rh-hero-buscador-error" id="rh-hero-ciudad-error" role="alert">
                {errorCiudad}
              </p>
            )}
            {confirmacion && !errorCiudad && (
              <p className="rh-hero-buscador-ok" role="status" aria-live="polite">
                {confirmacion}
              </p>
            )}
          </form>

          <div className="rh-acc">
            <a className="rh-btn" href={config.hrefLista}>
              {h.cta1}
              <Flecha />
            </a>
            <a className="rh-btn rh-btn-linea" href="#como-funciona">
              {h.cta2}
            </a>
          </div>
          <p className="rh-hero-ficha">{h.ficha}</p>
        </div>

        <div className="rh-hero-mapa" style={sv({ "--par": 0.11 })}>
          <div className="rh-hero-mapa-cab">
            <p className="rh-hero-mapa-titulo rh-serif">{h.rutaTitulo}</p>
            <p className="rh-hero-mapa-ayuda">{h.rutaAyuda}</p>
          </div>
          <RutaMapa encendida />
          <p className="rh-hero-mapa-pie" aria-hidden="true">
            Tijuana · Rosarito <span>→</span> CDMX <span>→</span> Bogotá <span>→</span> Santiago{" "}
            <span>→</span> Buenos Aires <span>→</span> Miami <span>→</span> Madrid <span>→</span> Mundo
          </p>
          <ol className="rh-sr">
            {nodosRutaHero().map((nodo) => (
              <li key={nodo.id}>
                {nodo.nombre} · {nodo.pais}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="rh-hero-confianza">
        <p className="rh-cont rh-hero-confianza-in">{h.confianza}</p>
      </div>

      <a className="rh-scroll" href="#manifiesto">
        <span aria-hidden="true" />
        {h.scroll}
      </a>
    </section>
  );
}
