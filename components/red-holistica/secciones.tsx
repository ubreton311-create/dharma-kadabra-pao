/**
 * Secciones estáticas de la landing «Red holística» · Server Components.
 *
 * Aquí solo hay marcado y copy: el movimiento vive en `scroll-fx.tsx`, el demo
 * en `match-demo.tsx`, el formulario en `lista-espera.tsx`, el acordeón en
 * `faq.tsx`, el Hero en `hero.tsx` y el mapa de ciudades en `mapa.tsx`.
 * Eso mantiene el HTML inicial ligero y el LCP temprano.
 *
 * Sin `dangerouslySetInnerHTML`, sin imágenes base64 y sin cifras inventadas:
 * las ciudades solo muestran números si quien compone la página pasa datos
 * reales (`espera`, `circulos`).
 */
import Link from "next/link";
import { config, copy } from "./landing-data";
import { Check, Flecha } from "./simbolos";

const ROMANOS = ["I", "II", "III", "IV"];

/* ------------------------------- cabecera -------------------------------- */

export function Nav() {
  return (
    <header className="rh-nav">
      <Link className="rh-logo" href={config.hrefInicio} aria-label="Dharma Kadabra · ir al inicio del sitio">
        <span>DHARMA</span> <span className="rh-logo-segunda">KADABRA</span>
      </Link>

      <nav aria-label="Secciones de la red">
        <ul>
          {copy.nav.items.map(([texto, href]) => (
            <li key={href}>
              <a href={href}>{texto}</a>
            </li>
          ))}
        </ul>
      </nav>

      <a className="rh-btn rh-btn-sm rh-btn-oro" href={config.hrefLista}>
        {copy.nav.cta}
      </a>
    </header>
  );
}

/* Hero y mapa viven en islas cliente: `hero.tsx` (ruta e intención) y
   `mapa.tsx` (carrusel de ciudades con buscador universal). Aquí quedan solo
   las secciones estáticas. */

/* ------------------------------- manifiesto ------------------------------- */

export function Manifiesto() {
  const m = copy.manifiesto;
  return (
    <section id="manifiesto" className="rh-sec rh-arena" aria-labelledby="rh-h-man">
      <div className="rh-cont rh-man">
        <div className="rh-fijo" data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {m.ceja}
          </p>
          <h2 id="rh-h-man" className="rh-serif rh-h2-man">
            {m.h2}
          </h2>
        </div>

        <div className="rh-man-der">
          {m.frases.map((frase, i) => (
            <p key={frase} className="rh-frase rh-cormo" data-rv style={{ ["--d" as string]: "60ms" }}>
              <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              {frase}
            </p>
          ))}

          <div className="rh-vs" data-rv>
            {[m.ruido, m.presencia].map((columna, i) => (
              <div key={columna.t} className={i === 0 ? "rh-vs-a" : "rh-vs-b"}>
                <h3 className="rh-serif">{columna.t}</h3>
                <ul>
                  {columna.l.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------- círculos y experiencias ------------------------ */

export function Circulos() {
  const c = copy.circulos;
  return (
    <section id="circulos" className="rh-sec rh-crema" aria-labelledby="rh-h-cir">
      <div className="rh-cont">
        <div className="rh-encab" data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {c.ceja}
          </p>
          <h2 id="rh-h-cir" className="rh-serif rh-h2">
            {c.h2}
          </h2>
          <p className="rh-parrafo">{c.intro}</p>
        </div>
      </div>

      <ul className="rh-snap" tabIndex={0} aria-label={c.h2}>
        {c.items.map(([titulo, texto, etiqueta], i) => (
          <li key={titulo} className="rh-snap-it" data-rv style={{ ["--d" as string]: `${i * 90}ms` }}>
            <article className="rh-carta">
              <span className="rh-carta-n rh-serif" aria-hidden="true">
                {ROMANOS[i]}
              </span>
              <span className="rh-tag">{etiqueta}</span>
              <h3 className="rh-serif">{titulo}</h3>
              <p>{texto}</p>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* --------------------------------- cozy ---------------------------------- */

export function CozyIA() {
  const z = copy.cozy;
  return (
    <section id="cozy" className="rh-sec rh-tinta" aria-labelledby="rh-h-cozy">
      <div className="rh-cont rh-dos">
        <div data-rv>
          <p className="rh-ceja rh-ceja-claro">
            <i aria-hidden="true" />
            {z.ceja}
          </p>
          <h2 id="rh-h-cozy" className="rh-serif rh-h2">
            {z.h2}
          </h2>
          <p className="rh-parrafo-c">{z.p}</p>
          <ul className="rh-limites">
            {z.limites.map((limite) => (
              <li key={limite}>
                <Check />
                {limite}
              </li>
            ))}
          </ul>
        </div>

        <div
          className="rh-chat"
          data-rv
          style={{ ["--d" as string]: "120ms" }}
          role="group"
          aria-label="Ejemplo de conversación con Cozy"
        >
          <div className="rh-chat-cab">
            <span className="rh-avatar" aria-hidden="true">
              ✦
            </span>
            <b className="rh-serif">Cozy</b>
            <small>{z.nota}</small>
          </div>

          {z.chat.map(([quien, texto], i) => (
            <p key={i} className={`rh-burbuja ${quien === "yo" ? "rh-b-yo" : "rh-b-cozy"}`}>
              {texto}
            </p>
          ))}

          <div className="rh-fuentes" aria-label="Fuentes">
            {z.fuentes.map((fuente) => (
              <span key={fuente}>{fuente}</span>
            ))}
          </div>

          <fieldset className="rh-priv">
            <legend>{z.privTit}</legend>
            {z.privacidad.map((texto, i) => (
              <label key={texto}>
                <input type="checkbox" defaultChecked={i === 1} />
                <span className="rh-sw" aria-hidden="true" />
                {texto}
              </label>
            ))}
          </fieldset>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------- academia -------------------------------- */

export function Academia() {
  const a = copy.academia;
  return (
    <section id="academia" className="rh-sec rh-arena" aria-labelledby="rh-h-aca">
      <div className="rh-cont">
        <div className="rh-encab" data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {a.ceja}
          </p>
          <h2 id="rh-h-aca" className="rh-serif rh-h2">
            {a.h2}
          </h2>
          <p className="rh-parrafo">{a.p}</p>
        </div>

        <ul className="rh-tres">
          {a.items.map(([titulo, texto], i) => (
            <li key={titulo} data-rv style={{ ["--d" as string]: `${i * 110}ms` }}>
              <article className="rh-carta">
                <span className="rh-carta-n rh-serif" aria-hidden="true">
                  {ROMANOS[i]}
                </span>
                <h3 className="rh-serif">{titulo}</h3>
                <p>{texto}</p>
              </article>
            </li>
          ))}
        </ul>

        <blockquote className="rh-cita rh-cormo" data-rv>
          “{a.cita}”
        </blockquote>
      </div>
    </section>
  );
}

/* ---------------------------- cierre y pie ------------------------------- */

export function Cierre() {
  const c = copy.cierre;
  return (
    <section className="rh-sec rh-cta" aria-labelledby="rh-h-cierre">
      <div className="rh-cont rh-centro" data-rv>
        <h2 id="rh-h-cierre" className="rh-serif rh-h2">
          {c.h2} <em>{c.h2b}</em>
        </h2>
        <div className="rh-acc rh-centrar">
          <a className="rh-btn rh-btn-oscuro" href={config.hrefLista}>
            {c.cta}
            <Flecha />
          </a>
        </div>
      </div>
    </section>
  );
}

export function Pie() {
  const f = copy.footer;
  return (
    <footer className="rh-footer">
      <div className="rh-cont rh-footer-in">
        <div>
          <Link className="rh-logo" href={config.hrefInicio}>
            <span>DHARMA</span> KADABRA
          </Link>
          <p>{f.lema}</p>
          <ul className="rh-footer-vinculos">
            <li>
              <Link href={config.hrefInicio}>{copy.nav.inicio}</Link>
            </li>
            <li>
              <a href={config.hrefLista}>{copy.nav.cta}</a>
            </li>
          </ul>
        </div>

        <ul aria-label="Legal">
          {f.legales.map(([texto, href]) => (
            <li key={href}>
              <Link href={href}>{texto}</Link>
            </li>
          ))}
        </ul>

        <ul aria-label="Redes sociales">
          {f.redes.map((nombre) => (
            <li key={nombre}>
              <span>
                {nombre} <small>{f.redesNota}</small>
              </span>
            </li>
          ))}
        </ul>

        <p className="rh-copy">
          © {new Date().getFullYear()} Dharma Kadabra · {f.copy}
        </p>
      </div>
    </footer>
  );
}
