"use client";

/**
 * Match holístico · mazo interactivo estilo Tinder/Bumble, en versión consciente.
 *
 * Cuatro intenciones (compartidas con el Hero a través de `useSeleccion`) y un
 * mazo de perfiles de ejemplo por intención. Cada tarjeta muestra perfil
 * holístico completo (nombre/inicial, ciudad/país, momento de vida, prácticas,
 * intención, frase y compatibilidad ilustrativa en valores/prácticas/ciudad/ritmo)
 * y el estado real de lista de espera de su ciudad (sin cifras inventadas).
 *
 * Tres caminos para decidir, la misma lógica:
 *  - arrastre con puntero (ratón o táctil, > 90 px),
 *  - botones accesibles «Pasar / Intención especial / Me interesa»,
 *  - teclado cuando el mazo tiene el foco (← pasar · → me interesa · ↑ especial).
 *
 * El interés es **privado** hasta que sea mutuo: el único «match» visible es un
 * ejemplo declarado (`mutuo`) y se presenta con una animación sobria que
 * respeta `prefers-reduced-motion`. Nada se envía a ningún servidor.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  claveConteo,
  ciudadesBase,
  copy,
  ORDEN_INTENCIONES,
  perfilesDemo,
  type Intencion,
  type PerfilDemo,
} from "./landing-data";
import { useSeleccion } from "./seleccion";
import { Flecha, GlifoIntencion } from "./simbolos";

const UMBRAL = 90;

function useMovimientoReducido(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    const cambio = () => setReduce(mq.matches);
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);
  return reduce;
}

/** Estado honesto de la ciudad del perfil: «En formación · N interesadas» o «Sé de las primeras en X». */
function etiquetaCiudad(perfil: PerfilDemo, conteos?: Record<string, number>): string {
  const c = ciudadesBase.find((x) => x.nombre === perfil.ciudad);
  const total = conteos?.[claveConteo(perfil.ciudad, perfil.pais)] ?? conteos?.[claveConteo(perfil.ciudad, "")];
  if (total && total > 0) {
    return copy.mapa.enFormacionConteo.replace("{n}", total.toLocaleString("es-MX"));
  }
  if (c?.anfitriona) return copy.mapa.anfitriona;
  return copy.mapa.seDeLasPrimeras.replace("{ciudad}", perfil.ciudad);
}

function Compatibilidad({ perfil }: { perfil: PerfilDemo }) {
  const c = copy.como;
  return (
    <div className="rh-compat" role="group" aria-label={`${c.compat} · ${c.compatNota}`}>
      <p className="rh-compat-tit">
        {c.compat} <span>· {c.compatNota}</span>
      </p>
      <ul>
        {c.dims.map(([clave, etiqueta]) => {
          const nivel = perfil.compat[clave as keyof PerfilDemo["compat"]];
          return (
            <li key={clave}>
              <span>{etiqueta}</span>
              <i role="img" aria-label={c.niveles[nivel]}>
                <b style={{ transform: `scaleX(${nivel / 3})` }} />
              </i>
              <em>{c.niveles[nivel]}</em>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MatchDemo({ conteos }: { conteos?: Record<string, number> }) {
  const c = copy.como;
  const reduce = useMovimientoReducido();
  const { intencion, elegirIntencion } = useSeleccion();
  const [indice, setIndice] = useState(0);
  const [dx, setDx] = useState(0);
  const [mensaje, setMensaje] = useState("");
  const [especial, setEspecial] = useState(false);
  const [nota, setNota] = useState("");
  const [mutuo, setMutuo] = useState<PerfilDemo | null>(null);
  const inicio = useRef<number | null>(null);
  const chips = useRef<Array<HTMLButtonElement | null>>([]);

  const perfiles = perfilesDemo[intencion];
  const fin = indice >= perfiles.length;
  const actual = perfiles[indice];
  const quedan = perfiles.slice(indice, indice + 3);

  const elegir = useCallback(
    (valor: Intencion) => {
      elegirIntencion(valor);
      setIndice(0);
      setMensaje("");
      setDx(0);
      setEspecial(false);
      setNota("");
      setMutuo(null);
    },
    [elegirIntencion],
  );

  const avanzar = useCallback(
    (interes: boolean, texto?: string) => {
      if (!actual) return;
      setDx(0);
      setEspecial(false);
      setNota("");
      if (interes && actual.mutuo) {
        setMutuo(actual);
        setMensaje("");
      } else {
        setMutuo(null);
        setMensaje(texto ?? (interes ? c.avisoInteres : c.avisoPasar));
      }
      setIndice((valor) => valor + 1);
    },
    [actual, c.avisoInteres, c.avisoPasar],
  );

  const reiniciar = useCallback(() => {
    setIndice(0);
    setMensaje("");
    setDx(0);
    setEspecial(false);
    setNota("");
    setMutuo(null);
  }, []);

  /* Navegación del radiogroup con flechas, como un grupo nativo. */
  function teclaIntencion(evento: KeyboardEvent<HTMLDivElement>) {
    const pos = ORDEN_INTENCIONES.indexOf(intencion);
    const pasarA = (destino: number) => {
      evento.preventDefault();
      const siguiente = (destino + ORDEN_INTENCIONES.length) % ORDEN_INTENCIONES.length;
      elegir(ORDEN_INTENCIONES[siguiente]);
      chips.current[siguiente]?.focus();
    };
    if (evento.key === "ArrowRight" || evento.key === "ArrowDown") pasarA(pos + 1);
    else if (evento.key === "ArrowLeft" || evento.key === "ArrowUp") pasarA(pos - 1);
    else if (evento.key === "Home") pasarA(0);
    else if (evento.key === "End") pasarA(ORDEN_INTENCIONES.length - 1);
  }

  /* Atajos del mazo. Se ignoran cuando el foco está en el campo de nota. */
  function teclaMazo(evento: KeyboardEvent<HTMLDivElement>) {
    if ((evento.target as HTMLElement).tagName === "INPUT") return;
    if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      avanzar(false);
    } else if (evento.key === "ArrowRight") {
      evento.preventDefault();
      avanzar(true);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setEspecial((v) => !v);
    }
  }

  const abajo = (evento: PointerEvent<HTMLElement>) => {
    if (reduce) return;
    inicio.current = evento.clientX;
    evento.currentTarget.setPointerCapture?.(evento.pointerId);
  };

  const mover = (evento: PointerEvent<HTMLElement>) => {
    if (inicio.current === null) return;
    setDx(evento.clientX - inicio.current);
  };

  const soltar = () => {
    if (inicio.current === null) return;
    const desplazamiento = dx;
    inicio.current = null;
    if (Math.abs(desplazamiento) > UMBRAL) avanzar(desplazamiento > 0);
    else setDx(0);
  };

  /** El match consciente lleva a la pestaña de círculos de la comunidad. */
  function irACirculos() {
    setMutuo(null);
    window.dispatchEvent(new CustomEvent("rh:tab", { detail: "circulos" }));
    document.getElementById("cozy")?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    });
  }

  return (
    <section id="como-funciona" className="rh-sec rh-crema" aria-labelledby="rh-h-como">
      <div className="rh-cont">
        <div className="rh-encab" data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {c.ceja}
          </p>
          <h2 id="rh-h-como" className="rh-serif rh-h2">
            {c.h2}
          </h2>
        </div>

        <ol className="rh-pasos">
          {c.pasos.map(([titulo, texto], i) => (
            <li key={titulo} data-rv style={{ ["--d" as string]: `${i * 110}ms` }}>
              <b className="rh-serif" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </b>
              <h3 className="rh-serif">{titulo}</h3>
              <p>{texto}</p>
            </li>
          ))}
        </ol>

        <div className="rh-demo" data-rv>
          <div className="rh-demo-cab">
            <h3 className="rh-serif">{c.demoTitulo}</h3>
            <small>{c.demoNota}</small>
          </div>

          <div
            role="radiogroup"
            aria-label={c.selector}
            className="rh-chips"
            onKeyDown={teclaIntencion}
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
                  className={`rh-chip${activa ? " is-on" : ""}`}
                  onClick={() => elegir(valor)}
                >
                  <GlifoIntencion intencion={valor} size={20} />
                  {copy.intenciones[valor].t}
                </button>
              );
            })}
          </div>

          <div
            className="rh-telefono"
            tabIndex={0}
            role="group"
            aria-label={`${c.demoTitulo}. ${c.teclado}`}
            onKeyDown={teclaMazo}
          >
            <div className={`rh-pila rh-pila-${intencion}`}>
              {fin && !mutuo ? (
                <div className="rh-fin">
                  <GlifoIntencion intencion={intencion} size={30} />
                  <p className="rh-serif">{c.fin}</p>
                  <button
                    type="button"
                    className="rh-btn rh-btn-sm rh-btn-linea"
                    onClick={reiniciar}
                  >
                    {c.repetir}
                  </button>
                </div>
              ) : (
                quedan.map((perfil, capa) => {
                  const frente = capa === 0;
                  return (
                    <article
                      key={`${intencion}-${perfil.nombre}`}
                      className={`rh-perfil rh-int-${intencion}`}
                      aria-hidden={!frente}
                      style={
                        frente
                          ? {
                              transform: `translate3d(${dx}px,0,0) rotate(${reduce ? 0 : dx / 22}deg)`,
                              zIndex: 10,
                              transition:
                                inicio.current === null
                                  ? "transform .45s cubic-bezier(.2,.7,.2,1)"
                                  : "none",
                              touchAction: "pan-y",
                            }
                          : {
                              transform: `translate3d(0,${capa * 14}px,0) scale(${1 - capa * 0.05})`,
                              zIndex: 10 - capa,
                            }
                      }
                      onPointerDown={frente ? abajo : undefined}
                      onPointerMove={frente ? mover : undefined}
                      onPointerUp={frente ? soltar : undefined}
                      onPointerCancel={frente ? soltar : undefined}
                    >
                      <div className="rh-perfil-foto">
                        <span className="rh-serif" aria-hidden="true">
                          {perfil.nombre.slice(0, 1)}
                        </span>
                        <i className="rh-perfil-glifo" aria-hidden="true">
                          <GlifoIntencion intencion={intencion} size={18} />
                        </i>
                      </div>
                      <div className="rh-perfil-cuerpo">
                        <h4 className="rh-serif">{perfil.nombre}</h4>
                        <p className="rh-perfil-ciudad">
                          {perfil.ciudad}, {perfil.pais} · {perfil.momento}
                        </p>
                        <p className="rh-perfil-int">{copy.intenciones[intencion].t}</p>
                        <ul className="rh-perfil-practicas">
                          {perfil.practicas.map((practica) => (
                            <li key={practica}>{practica}</li>
                          ))}
                        </ul>
                        <p className="rh-perfil-frase rh-cormo">“{perfil.frase}”</p>
                        <Compatibilidad perfil={perfil} />
                        <p className="rh-perfil-est">
                          <span aria-hidden="true" />
                          {etiquetaCiudad(perfil, conteos)}
                        </p>
                      </div>
                    </article>
                  );
                })
              )}

              {mutuo && (
                <div className="rh-mutuo" role="status" aria-live="polite">
                  <div className="rh-mutuo-par" aria-hidden="true">
                    <span className="rh-serif">Tú</span>
                    <i />
                    <span className="rh-serif">{mutuo.nombre.slice(0, 1)}</span>
                  </div>
                  <h4 className="rh-serif">
                    {c.mutuoT} · {mutuo.nombre}
                  </h4>
                  <p>{c.mutuoP}</p>
                  <div className="rh-botones rh-botones-mutuo">
                    <button type="button" className="rh-btn rh-btn-sm" onClick={irACirculos}>
                      {c.mutuoCta}
                    </button>
                    <button
                      type="button"
                      className="rh-btn rh-btn-sm rh-btn-linea"
                      onClick={() => setMutuo(null)}
                    >
                      {c.cerrar}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {!fin && !mutuo && (
              <>
                {especial && (
                  <form
                    className="rh-especial"
                    onSubmit={(evento) => {
                      evento.preventDefault();
                      avanzar(true, c.especialOk);
                    }}
                  >
                    <label className="rh-sr" htmlFor="rh-int-esp">
                      {c.especial}
                    </label>
                    <input
                      id="rh-int-esp"
                      maxLength={140}
                      value={nota}
                      onChange={(evento) => setNota(evento.currentTarget.value)}
                      placeholder={c.especialPh}
                      autoFocus
                    />
                    <button className="rh-btn rh-btn-sm" type="submit">
                      {c.especialCta}
                    </button>
                  </form>
                )}
                <div className="rh-botones">
                  <button
                    type="button"
                    className="rh-btn rh-btn-linea"
                    aria-label={`${c.pasar} a ${actual?.nombre ?? ""}`}
                    onClick={() => avanzar(false)}
                  >
                    {c.pasar}
                  </button>
                  <button
                    type="button"
                    className="rh-btn rh-btn-linea rh-btn-esp"
                    aria-label={`${c.especial} para ${actual?.nombre ?? ""}`}
                    aria-expanded={especial}
                    onClick={() => setEspecial((v) => !v)}
                  >
                    <span aria-hidden="true">✦</span> {c.especial}
                  </button>
                  <button
                    type="button"
                    className="rh-btn"
                    aria-label={`${c.interes} en ${actual?.nombre ?? ""}`}
                    onClick={() => avanzar(true)}
                  >
                    {c.interes}
                  </button>
                </div>
              </>
            )}

            <p className="rh-demo-msg" role="status" aria-live="polite">
              {mensaje}
            </p>
            <p className="rh-tecla">{reduce ? "Sin arrastre: usa los botones." : c.teclado}</p>
          </div>

          <p className="rh-recip">{c.recip}</p>
        </div>

        {/* Sensación de red grande: ciudades en formación con cifras solo si son reales. */}
        <div className="rh-comunidad-red" data-rv>
          <div className="rh-comunidad-txt">
            <h3 className="rh-serif">{c.comunidadT}</h3>
            <p>{c.comunidadP}</p>
            <a className="rh-enlace" href="#ciudades">
              {c.verCiudades}
              <Flecha />
            </a>
          </div>
          <ul className="rh-comunidad-hubs" aria-label={c.comunidadT}>
            {c.comunidades.map((nombre) => {
              const total = conteos?.[claveConteo(nombre, "")] ?? conteos?.[claveConteo(nombre)];
              return (
                <li key={nombre}>
                  <span aria-hidden="true" />
                  <b className="rh-serif">{nombre}</b>
                  <small>
                    {total && total > 0
                      ? copy.mapa.enFormacionConteo.replace("{n}", total.toLocaleString("es-MX"))
                      : copy.mapa.seDeLasPrimeras.replace("{ciudad}", nombre)}
                  </small>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
