"use client";

/**
 * FAQ · acordeón accesible.
 *
 * `button` con `aria-expanded` + `aria-controls`, panel con `role="region"`.
 * La respuesta cerrada usa `hidden`, así que un lector de pantalla no lee
 * contenido que no se ve (y el foco del teclado no cae dentro).
 */
import { useState } from "react";
import { copy } from "./landing-data";
import { Mas } from "./simbolos";

export function Faq() {
  const f = copy.faq;
  const [abierta, setAbierta] = useState<number | null>(0);

  return (
    <section id="preguntas" className="rh-sec rh-arena" aria-labelledby="rh-h-faq">
      <div className="rh-cont rh-dos rh-faq-grid">
        <div className="rh-fijo" data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {f.ceja}
          </p>
          <h2 id="rh-h-faq" className="rh-serif rh-h2">
            {f.h2}
          </h2>
        </div>

        <ul className="rh-faq">
          {f.items.map(([pregunta, respuesta], i) => {
            const activa = abierta === i;
            return (
              <li key={pregunta} className={activa ? "is-on" : undefined}>
                <h3>
                  <button
                    type="button"
                    id={`rh-q${i}`}
                    aria-expanded={activa}
                    aria-controls={`rh-a${i}`}
                    onClick={() => setAbierta(activa ? null : i)}
                  >
                    <span className="rh-serif">{pregunta}</span>
                    <Mas />
                  </button>
                </h3>
                <div
                  id={`rh-a${i}`}
                  role="region"
                  aria-labelledby={`rh-q${i}`}
                  className="rh-fq-c"
                  hidden={!activa}
                >
                  <div>
                    <p>{respuesta}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
