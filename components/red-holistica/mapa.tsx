"use client";

/**
 * «De América al mundo» · sección anclada con filtro, búsqueda y tu ciudad.
 *
 * - **Cuatro olas.** México semilla, Latinoamérica, Norteamérica y Europa; el
 *   filtro cambia la pista y `scroll-fx.tsx` recalcula el alto de la sección
 *   para que el recorrido lateral siga midiendo lo mismo que la pista.
 * - **Cualquier ciudad.** Si la persona escribió la suya en el hero (o aquí),
 *   aparece como tarjeta «Tu ciudad · En formación» y puede completar estado,
 *   país y zona horaria; esos datos viajan a la lista de espera.
 * - **Honestidad.** Sin lectura real de base de datos no hay cifras: se muestra
 *   «En formación» y «—», y el copy explica que una ciudad se activa al llegar
 *   al umbral de personas o cuando hay anfitriona local. Nunca 182/240/96.
 * - **Móvil.** Es un carrusel con `scroll-snap` que solo atrapa el eje
 *   horizontal: el scroll vertical de la página nunca se bloquea.
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  ciudadesBase,
  copy,
  normalizar,
  regiones,
  ubicacionCorta,
  zonas,
  type Ciudad,
} from "./landing-data";
import { Flecha } from "./simbolos";
import { useSeleccion, type FiltroRegion } from "./seleccion";

function numero(valor?: number): string {
  return valor == null ? "—" : valor.toLocaleString("es-MX");
}

function claveConteo(nombre: string, pais?: string): string {
  const norm = (texto: string) =>
    texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
  return `${norm(nombre)}|${norm(pais ?? "")}`;
}

export function MapaExpansion({
  ciudades = ciudadesBase,
  conteos,
}: {
  ciudades?: Ciudad[];
  /** Conteo real por ciudad desde la BD; `undefined` = sin lectura. */
  conteos?: Record<string, number>;
}) {
  const m = copy.mapa;
  const { ciudad, elegirCiudad, region, elegirRegion } = useSeleccion();
  const [consulta, setConsulta] = useState("");
  const visorRef = useRef<HTMLDivElement>(null);

  /* Al filtrar o buscar, el carrusel vuelve al inicio: si no, quedaba a mitad
     del recorrido anterior y la primera ciudad del filtro no se veía. */
  useEffect(() => {
    if (visorRef.current) visorRef.current.scrollLeft = 0;
  }, [region, consulta]);

  const visibles = useMemo(() => {
    const buscado = normalizar(consulta);
    return ciudades.filter((c) => {
      if (region !== "todas" && c.region !== region) return false;
      if (!buscado) return true;
      return normalizar(`${c.nombre} ${c.estado ?? ""} ${c.pais} ${c.zona}`).includes(buscado);
    });
  }, [ciudades, region, consulta]);

  /** Tarjetas que se recorren (tu ciudad incluida, sin contar «Mundo»). */
  const recorrido = visibles.length + (ciudad ? 1 : 0);
  const total = recorrido + 1;

  /** Completa una ciudad escrita a mano sin inventarle datos. */
  function completar(campo: "estado" | "pais" | "zona", evento: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    if (!ciudad) return;
    elegirCiudad({ ...ciudad, [campo]: evento.currentTarget.value });
  }

  return (
    <section
      id="ciudades"
      className="rh-hz"
      data-hz
      data-nav-oscura
      style={{ ["--n" as string]: total }}
      aria-labelledby="rh-h-mapa"
    >
      <div className="rh-hz-pega">
        <div className="rh-hz-fondo" aria-hidden="true" />

        <div className="rh-hz-cab rh-cont">
          <div>
            <p className="rh-ceja rh-ceja-claro">
              <i aria-hidden="true" />
              {m.ceja}
            </p>
            <h2 id="rh-h-mapa" className="rh-serif rh-h2">
              {m.h2}
            </h2>
          </div>
          <p className="rh-hz-nota">{m.nota}</p>
        </div>

        <div className="rh-hz-controles rh-cont">
          <div className="rh-filtros" role="group" aria-label={m.filtros.etiqueta}>
            <button
              type="button"
              className={region === "todas" ? "is-on" : undefined}
              aria-pressed={region === "todas"}
              onClick={() => elegirRegion("todas")}
            >
              {m.filtros.todas}
            </button>
            {regiones.map((r) => (
              <button
                key={r.id}
                type="button"
                className={region === r.id ? "is-on" : undefined}
                aria-pressed={region === r.id}
                onClick={() => elegirRegion(r.id as FiltroRegion)}
              >
                {r.corto}
                <small>{r.ola}</small>
              </button>
            ))}
          </div>

          <div className="rh-busca-mapa">
            <label className="rh-sr" htmlFor="rh-busca-mapa">
              {m.buscar.etiqueta}
            </label>
            <input
              id="rh-busca-mapa"
              type="search"
              value={consulta}
              placeholder={m.buscar.placeholder}
              maxLength={60}
              onChange={(evento) => setConsulta(evento.currentTarget.value)}
            />
            {consulta && (
              <button type="button" className="rh-busca-mapa-x" onClick={() => setConsulta("")}>
                {m.buscar.limpiar}
              </button>
            )}
            <p className="rh-busca-mapa-cuenta" role="status" aria-live="polite">
              {visibles.length} {m.buscar.cuenta} {ciudades.length} {m.buscar.lista}
            </p>
          </div>
        </div>

        <div className="rh-hz-visor" data-hz-visor tabIndex={0} aria-label={m.h2} ref={visorRef}>
          <ol className="rh-hz-pista" data-hz-pista>
            {ciudad && (
              <li className="rh-ciudad rh-tu-ciudad">
                <span className="rh-nodo" aria-hidden="true" />
                <article>
                  <small>{m.tuCiudad.etiqueta}</small>
                  <h3 className="rh-serif">{ciudad.nombre}</h3>

                  {ciudad.conocida ? (
                    <p className="rh-tu-meta">
                      {[ubicacionCorta(ciudad), ciudad.zona].filter(Boolean).join(" · ")}
                    </p>
                  ) : (
                    <div className="rh-tu-campos">
                      <label>
                        <span>{m.tuCiudad.estado}</span>
                        <input
                          value={ciudad.estado}
                          maxLength={60}
                          placeholder="Baja California"
                          onChange={(evento) => completar("estado", evento)}
                        />
                      </label>
                      <label>
                        <span>{m.tuCiudad.pais}</span>
                        <input
                          value={ciudad.pais}
                          maxLength={60}
                          placeholder="México"
                          onChange={(evento) => completar("pais", evento)}
                        />
                      </label>
                      <label>
                        <span>{m.tuCiudad.zona}</span>
                        <select value={ciudad.zona} onChange={(evento) => completar("zona", evento)}>
                          <option value="">{m.tuCiudad.zonaPendiente}</option>
                          {zonas.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  <p className="rh-tu-estado">
                    {(() => {
                      if (!conteos) return m.enFormacion;
                      const total =
                        conteos[claveConteo(ciudad.nombre, ciudad.pais)] ??
                        (ciudad.pais ? undefined : conteos[claveConteo(ciudad.nombre, "")]);
                      return total && total > 0
                        ? m.enFormacionConteo.replace("{n}", String(total))
                        : m.seDeLasPrimeras.replace("{ciudad}", ciudad.nombre);
                    })()}
                  </p>
                  <p className="rh-tu-nota">{m.tuCiudad.nota}</p>

                  <div className="rh-tu-pie">
                    <a href="#lista">
                      {copy.espera.cta}
                      <Flecha />
                    </a>
                    <button type="button" onClick={() => elegirCiudad(null)}>
                      {m.tuCiudad.quitar}
                    </button>
                  </div>
                </article>
              </li>
            )}

            {visibles.map((c, i) => (
              <li key={c.id} className="rh-ciudad">
                <span className="rh-nodo" aria-hidden="true" />
                <article>
                  <small>
                    {String(i + 1).padStart(2, "0")} · {c.pais}
                    {c.estado ? ` · ${c.estado}` : ""}
                  </small>
                  <h3 className="rh-serif">{c.nombre}</h3>

                  <dl>
                    <div>
                      <dt>{m.etiquetas.espera}</dt>
                      <dd className={c.espera == null ? "rh-serif rh-sin" : "rh-serif"}>{numero(c.espera)}</dd>
                    </div>
                    <div>
                      <dt>{m.etiquetas.circulos}</dt>
                      <dd className={c.circulos == null ? "rh-serif rh-sin" : "rh-serif"}>{numero(c.circulos)}</dd>
                    </div>
                  </dl>

                  <p className="rh-ciudad-estado">
                    <span aria-hidden="true" />
                    {c.anfitriona
                      ? m.anfitriona
                      : c.espera != null && c.espera > 0
                        ? m.enFormacionConteo.replace("{n}", String(c.espera))
                        : conteos
                          ? m.seDeLasPrimeras.replace("{ciudad}", c.nombre)
                          : m.enFormacion}
                  </p>
                  <p className="rh-ciudad-meta">{c.zona}</p>
                  <p className="rh-enc">{c.encuentros.join(" · ")}</p>
                </article>
              </li>
            ))}

            {visibles.length === 0 && (
              <li className="rh-ciudad rh-vacio-ciudad">
                <span className="rh-nodo" aria-hidden="true" />
                <article>
                  <small>{m.buscar.etiqueta}</small>
                  <h3 className="rh-serif">{m.sinResultados.t}</h3>
                  <p>{m.sinResultados.p}</p>
                </article>
              </li>
            )}

            <li className="rh-ciudad rh-mundo">
              <span className="rh-nodo" aria-hidden="true" />
              <article>
                <small>{String(recorrido + 1).padStart(2, "0")}</small>
                <h3 className="rh-serif">{m.mundoT}</h3>
                <p>{m.mundoD}</p>
                <p className="rh-cierre-band rh-serif">
                  {m.cierre[0]} <em>{m.cierre[1]}</em>
                </p>
              </article>
            </li>
          </ol>
        </div>

        <p className="rh-hz-ayuda">
          {m.ayuda}
          <span aria-hidden="true">→</span>
        </p>

        <div className="rh-hz-ruta" aria-hidden="true">
          <div />
        </div>

        <div className="rh-hz-pie" aria-hidden="true">
          <p className="rh-hz-guia">{m.guia}</p>
          <p className="rh-hz-cuenta">
            01 — {String(recorrido).padStart(2, "0")} · América al mundo
          </p>
        </div>
      </div>
    </section>
  );
}
