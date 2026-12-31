"use client";

/**
 * Hero editorial · «la ruta» que se enciende.
 *
 * Tres piezas interactivas y una ilustración:
 *  1. **Buscador de ciudad** — «¿Desde qué ciudad quieres conectar?». Acepta
 *     cualquier ciudad del mundo (con `datalist` para las sembradas) y la deja
 *     elegida para el mapa y para la lista de espera.
 *  2. **Selector de intención** — cuatro `radio` de verdad, con flechas. Al
 *     cambiar, la ilustración de la ruta enciende los nodos de esa intención.
 *  3. **Franja de expansión** — México · LatAm · USA · Europa · Mundo. Cada
 *     botón filtra la sección de ciudades y baja hasta ella.
 *
 * La ruta es una **ilustración**: los puntos son personas y las ciudades solo
 * nombran el camino. No hay cifras, ni promesas, ni datos de nadie.
 */
import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ciudadesBase,
  copy,
  elegidaDesdeTexto,
  ORDEN_INTENCIONES,
  rutaHero,
  ubicacionCorta,
  type Intencion,
} from "./landing-data";
import { useSeleccion } from "./seleccion";
import { Check, Flecha, GlifoIntencion } from "./simbolos";

const SUGERENCIAS = ["Tijuana", "CDMX", "Bogotá", "Santiago", "Madrid"];

/** Etiqueta corta para las píldoras; el nombre completo va en `aria-label`. */
const CORTO: Record<Intencion, string> = {
  amor: "Amor",
  tribu: "Tribu",
  proposito: "Propósito",
  sanacion: "Práctica",
};

/** Curva suave entre los nodos: control horizontal, sin esquinas duras. */
function rutaPath(puntos: { x: number; y: number }[]): string {
  if (puntos.length < 2) return "";
  let d = `M ${puntos[0].x} ${puntos[0].y}`;
  for (let i = 1; i < puntos.length; i += 1) {
    const a = puntos[i - 1];
    const b = puntos[i];
    const medio = (b.x - a.x) * 0.55;
    d += ` C ${a.x + medio} ${a.y}, ${b.x - medio} ${b.y}, ${b.x} ${b.y}`;
  }
  return d;
}

const PUNTOS_RUTA = rutaPath(rutaHero.map(({ x, y }) => ({ x, y })));
/** Trazos por ola para reforzar el recorrido dorado América → Mundo. */
const SEGMENTOS_OLA: { id: string; d: string; ola: number }[] = rutaHero
  .slice(0, -1)
  .map((a, i) => ({ id: a.id, d: rutaPath([a, rutaHero[i + 1]]), ola: a.ola }));

/** Motas de la constelación: decorativas, posiciones fijas. */
const MOTAS: [number, number, number][] = [
  [12, 84, 0.5],
  [16, 55, 0.35],
  [26, 66, 0.45],
  [30, 96, 0.3],
  [38, 62, 0.4],
  [47, 82, 0.35],
  [55, 62, 0.5],
  [60, 78, 0.3],
  [68, 44, 0.4],
  [72, 62, 0.3],
  [76, 20, 0.35],
  [86, 46, 0.4],
  [90, 28, 0.3],
  [24, 40, 0.28],
  [42, 50, 0.28],
];

export function Hero() {
  const h = copy.hero;
  const b = h.buscador;
  const idLista = useId();
  const { ciudad, elegirCiudad, intencion, elegirIntencion, elegirRegion } = useSeleccion();
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState("");

  function elegir(nombre: string) {
    const elegida = elegidaDesdeTexto(nombre);
    if (elegida.nombre.length < 2) {
      setAviso("Escribe el nombre de tu ciudad.");
      return;
    }
    elegirCiudad(elegida);
    setTexto(elegida.nombre);
    setAviso(b.anuncio(elegida.nombre));
  }

  function enviarBuscador(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    elegir(texto);
  }

  /** Flechas del `radiogroup`: mueven la selección y el foco, como un nativo. */
  function teclaIntencion(evento: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const paso = evento.key === "ArrowRight" || evento.key === "ArrowDown" ? 1 : evento.key === "ArrowLeft" || evento.key === "ArrowUp" ? -1 : 0;
    if (!paso) return;
    evento.preventDefault();
    const siguiente = (indice + paso + ORDEN_INTENCIONES.length) % ORDEN_INTENCIONES.length;
    const valor = ORDEN_INTENCIONES[siguiente];
    elegirIntencion(valor);
    const boton = evento.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role='radio']")[siguiente];
    boton?.focus();
  }

  const activa = copy.intenciones[intencion];

  return (
    <section id="inicio" className="rh-hero" aria-labelledby="rh-h1">
      <div className="rh-hero-luz" aria-hidden="true" style={{ ["--par" as string]: 0.16 }} />
      <div className="rh-hero-brasa" aria-hidden="true" style={{ ["--par" as string]: 0.26 }} />

      <div className="rh-cont rh-hero-grid">
        <div className="rh-hero-texto">
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {h.ceja}
          </p>
          <h1 id="rh-h1" className="rh-serif">
            {h.h1a} <em>{h.h1b}</em>
          </h1>
          <p className="rh-lead">{h.sub}</p>

          <div className="rh-acc">
            <a className="rh-btn" href="#lista">
              {h.cta1}
              <Flecha />
            </a>
            <a className="rh-btn rh-btn-linea" href="#como-funciona">
              {h.cta2}
            </a>
          </div>
          <p className="rh-hero-ficha">{h.ficha}</p>
        </div>

        {/* ----------------------------- la ruta ------------------------------ */}
        <div className="rh-hero-arte" data-int={intencion}>
          <div className="rh-lienzo" style={{ ["--par" as string]: 0.1 }}>
            <svg
              className="rh-lienzo-svg"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <path d={PUNTOS_RUTA} className="rh-lienzo-halo" vectorEffect="non-scaling-stroke" />
              <path d={PUNTOS_RUTA} className="rh-lienzo-trazo" vectorEffect="non-scaling-stroke" />
              {SEGMENTOS_OLA.map((seg) => (
                <path
                  key={seg.id}
                  d={seg.d}
                  className={`rh-lienzo-seg rh-lienzo-seg-${seg.ola}`}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {MOTAS.map(([x, y, r]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={r} className="rh-lienzo-mota" />
              ))}
            </svg>

            <ul className="rh-nodos">
              {rutaHero.map((nodo) => {
                const encendido = nodo.int.includes(intencion);
                return (
                  <li
                    key={nodo.id}
                    className={encendido ? "rh-nodo-ciudad is-on" : "rh-nodo-ciudad"}
                    data-lado={nodo.lado}
                    data-ola={nodo.ola}
                    style={{ ["--x" as string]: `${nodo.x}%`, ["--y" as string]: `${nodo.y}%` }}
                  >
                    <span className="rh-nodo-punto" aria-hidden="true" />
                    <span className="rh-nodo-nombre">{nodo.nombre}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="rh-lienzo-nota">{h.constelacionNota}</p>

          {/* Contexto de la intención y de tu ciudad, en rejilla bajo el mapa:
              nunca flota sobre la ruta (auditoría 1b). */}
          <div className="rh-mini-pares">
            <article className="rh-mini rh-mini-int">
              <span className="rh-mini-ceja">Ahora buscas</span>
              <span className="rh-mini-fila">
                <GlifoIntencion intencion={intencion} size={20} />
                <b className="rh-serif">{activa.t}</b>
              </span>
              <small>{activa.d}</small>
            </article>

            <article className="rh-mini rh-mini-ciudad">
              <span className="rh-mini-ceja">{copy.mapa.tuCiudad.etiqueta}</span>
              <b className="rh-serif">{ciudad?.nombre ?? "Tu ciudad"}</b>
              <small>
                {ciudad
                  ? [ubicacionCorta(ciudad), b.enFormacion].filter(Boolean).join(" · ")
                  : b.placeholder}
              </small>
            </article>
          </div>
        </div>

        {/* ------------------- buscador + selector de intención ------------------ */}
        <div className="rh-hero-tira">
          <form className="rh-busca-hero" onSubmit={enviarBuscador} role="search" aria-label={b.etiqueta}>
            <label className="rh-busca-hero-lbl" htmlFor={`${idLista}-campo`}>
              {b.etiqueta}
            </label>
            <div className="rh-busca-hero-fila">
              <input
                id={`${idLista}-campo`}
                className="rh-busca-hero-in"
                name="ciudad"
                list={idLista}
                autoComplete="off"
                placeholder={b.placeholder}
                value={texto}
                maxLength={80}
                onChange={(evento) => setTexto(evento.currentTarget.value)}
                aria-describedby={`${idLista}-ayuda`}
              />
              <datalist id={idLista}>
                {ciudadesBase.map((c) => (
                  <option key={c.id} value={c.nombre}>
                    {[c.estado, c.pais].filter(Boolean).join(", ")}
                  </option>
                ))}
              </datalist>
              <button className="rh-btn rh-btn-oro rh-busca-hero-btn" type="submit">
                {b.cta}
                <Flecha />
              </button>
            </div>
            <p id={`${idLista}-ayuda`} className="rh-busca-hero-ayuda">
              {b.ayuda}
            </p>

            <ul className="rh-busca-hero-sug" aria-label={b.sugerencias}>
              {SUGERENCIAS.map((nombre) => (
                <li key={nombre}>
                  <button
                    type="button"
                    className={ciudad?.nombre === nombre ? "is-on" : undefined}
                    onClick={() => elegir(nombre)}
                  >
                    {nombre}
                  </button>
                </li>
              ))}
            </ul>

            {ciudad && (
              <p className="rh-busca-hero-listo">
                <Check />
                <span>
                  {b.listo} <b>{ciudad.nombre}</b>
                  <em>
                    {ubicacionCorta(ciudad) ? ` · ${ubicacionCorta(ciudad)} · ` : " · "}
                    {b.enFormacion}
                  </em>
                </span>
                <a href="#lista">{b.aLista}</a>
              </p>
            )}
            <p className="rh-sr" role="status" aria-live="polite">
              {aviso}
            </p>
          </form>

          <div className="rh-int" role="radiogroup" aria-labelledby={`${idLista}-int`}>
            <p id={`${idLista}-int`} className="rh-int-lbl">
              {h.intencionEtiqueta}
            </p>
            <div className="rh-int-fila">
              {ORDEN_INTENCIONES.map((valor, i) => {
                const activo = valor === intencion;
                return (
                  <button
                    key={valor}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    tabIndex={activo ? 0 : -1}
                    className={activo ? "rh-int-op is-on" : "rh-int-op"}
                    onClick={() => elegirIntencion(valor)}
                    onKeyDown={(evento) => teclaIntencion(evento, i)}
                  >
                    <GlifoIntencion intencion={valor} size={18} />
                    <span>{CORTO[valor]}</span>
                    <span className="rh-sr">{copy.intenciones[valor].t}</span>
                  </button>
                );
              })}
            </div>
            <p className="rh-int-ayuda">
              {h.intencionAyuda} <span className="rh-sr">{activa.d}</span>
            </p>
          </div>
        </div>
      </div>

      {/* ------------------------- franja de expansión ------------------------ */}
      <div className="rh-hero-franja-wrap">
        <div className="rh-cont rh-hero-franja">
          <ul aria-label={h.franjaEtiqueta}>
            {h.franja.map((ola) => (
              <li key={ola.id}>
                <button
                  type="button"
                  onClick={() => {
                    elegirRegion(ola.id);
                    document.getElementById("ciudades")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  <b className="rh-serif">{ola.nombre}</b>
                  <small>{ola.detalle}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <a className="rh-scroll" href="#manifiesto">
        <span aria-hidden="true" />
        {h.scroll}
      </a>
    </section>
  );
}

export type { Intencion };
