"use client";

/**
 * Match holístico · demo interactiva (isla cliente, sin backend).
 *
 * Dos formas de decidir, la misma lógica:
 *  - puntero (arrastre > 90px), y
 *  - botones «Pasar / Me interesa», que son también el camino de teclado y de
 *    lector de pantalla.
 *
 * Los perfiles son ficticios y la tarjeta lo dice: `demoNota`. Nada se envía a
 * ningún lado; el interés vive solo en memoria y el aviso recuerda que la
 * conexión real es recíproca.
 */
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { copy, ORDEN_INTENCIONES, perfilesDemo, type Intencion } from "./landing-data";
import { GlifoIntencion } from "./simbolos";

const UMBRAL = 90;

export function MatchDemo() {
  const c = copy.como;
  const [intencion, setIntencion] = useState<Intencion>("amor");
  const [indice, setIndice] = useState(0);
  const [mensaje, setMensaje] = useState("");
  const [dx, setDx] = useState(0);
  const arrastre = useRef<{ inicio: number; activo: boolean }>({ inicio: 0, activo: false });
  const chips = useRef<Array<HTMLButtonElement | null>>([]);

  const perfiles = perfilesDemo[intencion];
  const quedan = perfiles.slice(indice, indice + 3);
  const fin = indice >= perfiles.length;

  const elegir = useCallback((valor: Intencion) => {
    setIntencion(valor);
    setIndice(0);
    setMensaje("");
    setDx(0);
  }, []);

  const avanzar = useCallback(
    (interes: boolean) => {
      setMensaje(interes ? c.avisoInteres : c.avisoPasar);
      setDx(0);
      setIndice((valor) => valor + 1);
    },
    [c.avisoInteres, c.avisoPasar],
  );

  /* Teclado del radiogroup: flechas y Home/End, como un grupo nativo. */
  const teclas = (evento: KeyboardEvent<HTMLDivElement>) => {
    const actual = ORDEN_INTENCIONES.indexOf(intencion);
    const mover = (destino: number) => {
      evento.preventDefault();
      const siguiente = (destino + ORDEN_INTENCIONES.length) % ORDEN_INTENCIONES.length;
      elegir(ORDEN_INTENCIONES[siguiente]);
      chips.current[siguiente]?.focus();
    };
    if (evento.key === "ArrowRight" || evento.key === "ArrowDown") mover(actual + 1);
    else if (evento.key === "ArrowLeft" || evento.key === "ArrowUp") mover(actual - 1);
    else if (evento.key === "Home") mover(0);
    else if (evento.key === "End") mover(ORDEN_INTENCIONES.length - 1);
  };

  const abajo = (evento: PointerEvent<HTMLElement>) => {
    arrastre.current = { inicio: evento.clientX, activo: true };
    evento.currentTarget.setPointerCapture?.(evento.pointerId);
  };

  const mover = (evento: PointerEvent<HTMLElement>) => {
    if (!arrastre.current.activo) return;
    setDx(evento.clientX - arrastre.current.inicio);
  };

  const soltar = () => {
    if (!arrastre.current.activo) return;
    arrastre.current.activo = false;
    if (Math.abs(dx) > UMBRAL) avanzar(dx > 0);
    else setDx(0);
  };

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

          <div role="radiogroup" aria-label={c.selector} className="rh-chips" onKeyDown={teclas}>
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

          <div className="rh-telefono">
            <div className={`rh-pila rh-pila-${intencion}`}>
              {fin ? (
                <div className="rh-fin">
                  <GlifoIntencion intencion={intencion} size={30} />
                  <p className="rh-serif">{c.fin}</p>
                  <button
                    type="button"
                    className="rh-btn rh-btn-sm rh-btn-linea"
                    onClick={() => {
                      setIndice(0);
                      setMensaje("");
                      setDx(0);
                    }}
                  >
                    {c.repetir}
                  </button>
                </div>
              ) : (
                quedan.map((perfil, capa) => {
                  const frente = capa === 0;
                  return (
                    <article
                      key={`${intencion}-${indice + capa}`}
                      className={`rh-perfil rh-int-${intencion}`}
                      aria-hidden={!frente}
                      style={
                        frente
                          ? {
                              transform: `translate3d(${dx}px,0,0) rotate(${dx / 22}deg)`,
                              // La tarjeta de arriba manda sobre las de atrás.
                              zIndex: 10,
                              transition: arrastre.current.activo
                                ? "none"
                                : "transform .45s cubic-bezier(.2,.7,.2,1)",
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
                          {perfil.ciudad} · {perfil.momento}
                        </p>
                        <p className="rh-perfil-int">{copy.intenciones[intencion].t}</p>
                        <ul className="rh-perfil-practicas">
                          {perfil.practicas.map((practica) => (
                            <li key={practica}>{practica}</li>
                          ))}
                        </ul>
                        <p className="rh-perfil-frase rh-cormo">“{perfil.frase}”</p>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {!fin && (
              <div className="rh-botones">
                <button type="button" className="rh-btn rh-btn-linea" onClick={() => avanzar(false)}>
                  {c.pasar}
                </button>
                <button type="button" className="rh-btn" onClick={() => avanzar(true)}>
                  {c.interes}
                </button>
              </div>
            )}

            <p className="rh-demo-msg" role="status" aria-live="polite">
              {mensaje}
            </p>
          </div>

          <p className="rh-recip">{c.recip}</p>
        </div>
      </div>
    </section>
  );
}
