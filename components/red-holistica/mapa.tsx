"use client";

/**
 * «De América al mundo» · mapa anclado con hubs por ola, ruta dorada y buscador universal.
 *
 * - **Cuatro olas + Mundo.** México semilla (Tijuana, Rosarito, Ensenada,
 *   Mérida…), Latinoamérica (Santiago, Viña del Mar, Lima…), Norteamérica y
 *   Europa; la pista lleva marcadores de ola y un trazo dorado continuo entre
 *   nodos para que se lea como una red, no como tarjetas aisladas.
 * - **Buscador sin acentos.** `normalizar` compara sin tildes ni mayúsculas;
 *   al escribir una ciudad nueva aparece una tarjeta dinámica «Tu ciudad · En
 *   formación» con «Sé de las primeras en [Ciudad]».
 * - **Honestidad.** Sin lectura real de base de datos no hay cifras: se muestra
 *   «En formación» y «—», o «En formación · N interesadas» cuando `conteos`
 *   viene de `CommunityWaitlist`.
 * - **Móvil / tablet / reduced-motion.** Carrusel con `scroll-snap`; no secuestra
 *   el scroll vertical ni deja bloques oscuros vacíos.
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { copyEcosistema } from "./ecosistema-data";
import {
  buscarCiudad,
  claveConteo,
  ciudadesBase,
  copy,
  elegidaDeCiudad,
  normalizar,
  regiones,
  ubicacionCorta,
  zonas,
  type Ciudad,
  type CiudadElegida,
} from "./landing-data";
import { Flecha } from "./simbolos";
import { useSeleccion, type FiltroRegion } from "./seleccion";

function numero(valor?: number): string {
  return valor == null ? "—" : valor.toLocaleString("es-MX");
}

function conteoDe(
  conteos: Record<string, number> | undefined,
  nombre: string,
  pais = "",
): number | undefined {
  return conteos?.[claveConteo(nombre, pais)] ?? (pais ? undefined : conteos?.[claveConteo(nombre)]);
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

  const buscado = normalizar(consulta);

  const visibles = useMemo(() => {
    return ciudades.filter((c) => {
      if (region !== "todas" && c.region !== region) return false;
      if (!buscado) return true;
      return normalizar(`${c.nombre} ${c.estado ?? ""} ${c.pais} ${c.zona}`).includes(buscado);
    });
  }, [ciudades, region, buscado]);

  /** Ciudad escrita en el buscador del mapa: tiene prioridad sobre la del Hero. */
  const escrita: CiudadElegida | null = useMemo(() => {
    const texto = consulta.trim();
    if (texto.length < 3) return null;
    const sembrada = buscarCiudad(texto.split(",")[0], ciudades);
    return sembrada ? elegidaDeCiudad(sembrada) : { nombre: texto, estado: "", pais: "", zona: "", region: "", conocida: false };
  }, [consulta, ciudades]);

  const tuCiudad = escrita ?? ciudad;
  const yaEnPista = tuCiudad ? visibles.some((c) => normalizar(c.nombre) === normalizar(tuCiudad.nombre)) : false;
  const mostrarTuCiudad = Boolean(tuCiudad && !yaEnPista && (region === "todas" || tuCiudad.region === "" || tuCiudad.region === region));
  const totalTarjetas = visibles.length + (mostrarTuCiudad ? 1 : 0) + 1; // + Mundo

  /** Completa una ciudad escrita a mano sin inventarle datos. */
  function completar(campo: "estado" | "pais" | "zona", evento: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    if (!tuCiudad) return;
    elegirCiudad({ ...tuCiudad, [campo]: evento.currentTarget.value });
  }

  function elegirDelMapa(c: Ciudad) {
    elegirCiudad(elegidaDeCiudad(c));
    document.getElementById("lista")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  let olaAnterior = 0;

  return (
    <section
      id="ciudades"
      className="rh-hz"
      data-hz
      data-nav-oscura
      style={{ ["--n" as string]: totalTarjetas }}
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
            <p className="rh-hz-sub">{m.sub}</p>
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

        <ul className="rh-hz-nodos" aria-label={copyEcosistema.nodos.titulo}>
          <li><b>{copyEcosistema.nodos.casa}</b><span>{copyEcosistema.nodos.casaD}</span></li>
          <li><b>{copyEcosistema.nodos.evento}</b><span>{copyEcosistema.nodos.eventoD}</span></li>
          <li><b>{copyEcosistema.nodos.espera}</b><span>{copyEcosistema.nodos.esperaD}</span></li>
        </ul>

        <ul className="rh-hz-olas" aria-label={m.olaPrefijo}>
          {m.olasRuta.map((ola) => (
            <li key={ola.id} className={region !== "todas" && regiones[ola.id - 1]?.id !== region ? "is-dim" : undefined}>
              <span aria-hidden="true" />
              <b>{ola.nombre}</b>
              <small>{ola.detalle}</small>
            </li>
          ))}
        </ul>

        <div className="rh-hz-visor" data-hz-visor tabIndex={0} aria-label={m.h2} ref={visorRef}>
          <ol className="rh-hz-pista" data-hz-pista>
            {mostrarTuCiudad && tuCiudad && (
              <li className="rh-ciudad rh-tu-ciudad es-tuya">
                <span className="rh-nodo" aria-hidden="true" />
                <article>
                  <small>{m.tuCiudad.etiqueta}</small>
                  <h3 className="rh-serif">{tuCiudad.nombre}</h3>

                  {tuCiudad.conocida ? (
                    <p className="rh-tu-meta">
                      {[ubicacionCorta(tuCiudad), tuCiudad.zona].filter(Boolean).join(" · ")}
                    </p>
                  ) : (
                    <div className="rh-tu-campos">
                      <label>
                        <span>{m.tuCiudad.estado}</span>
                        <input
                          value={tuCiudad.estado}
                          maxLength={60}
                          placeholder="Baja California"
                          onChange={(evento) => completar("estado", evento)}
                        />
                      </label>
                      <label>
                        <span>{m.tuCiudad.pais}</span>
                        <input
                          value={tuCiudad.pais}
                          maxLength={60}
                          placeholder="México"
                          onChange={(evento) => completar("pais", evento)}
                        />
                      </label>
                      <label>
                        <span>{m.tuCiudad.zona}</span>
                        <select value={tuCiudad.zona} onChange={(evento) => completar("zona", evento)}>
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
                      const total = conteoDe(conteos, tuCiudad.nombre, tuCiudad.pais);
                      return total && total > 0
                        ? m.enFormacionConteo.replace("{n}", total.toLocaleString("es-MX"))
                        : m.seDeLasPrimeras.replace("{ciudad}", tuCiudad.nombre);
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
                    <a
                      href="#profesionales"
                      onClick={() => elegirCiudad(tuCiudad)}
                    >
                      Proponer casa holística en {tuCiudad.nombre}
                    </a>
                  </div>
                </article>
              </li>
            )}

            {visibles.map((c, i) => {
              const dyAnterior = i > 0 ? (i - 1) % 2 ? 24 : 6 : 6;
              const marca = c.ola !== olaAnterior ? ((olaAnterior = c.ola), `${m.olaPrefijo} ${c.ola}`) : "";
              const dy = i % 2 ? 24 : 6;
              const esTuya = tuCiudad ? normalizar(tuCiudad.nombre) === normalizar(c.nombre) : false;
              const total = c.espera ?? conteoDe(conteos, c.nombre, c.pais);
              return (
                <li
                  key={c.id}
                  className={`rh-ciudad rh-hub${esTuya ? " es-tuya" : ""}`}
                  style={{ ["--dy" as string]: `${dy}px` }}
                >
                  {marca && <span className="rh-ola">{marca}</span>}
                  {i > 0 && (
                    <svg className="rh-seg" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true">
                      <path
                        d={`M 0 ${dyAnterior + 5} C 50 ${dyAnterior + 5}, 50 ${dy + 5}, 100 ${dy + 5}`}
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  )}
                  <span className="rh-nodo" aria-hidden="true" />
                  <article>
                    <small>
                      {esTuya ? `${m.tuCiudad.etiqueta} · ` : `${String(i + 1).padStart(2, "0")} · `}
                      {c.pais}
                      {c.estado ? ` · ${c.estado}` : ""}
                    </small>
                    <h3 className="rh-serif">{c.nombre}</h3>

                    <dl>
                      <div>
                        <dt>{m.etiquetas.espera}</dt>
                        <dd className={total == null ? "rh-serif rh-sin" : "rh-serif"}>{numero(total)}</dd>
                      </div>
                      <div>
                        <dt>{m.etiquetas.circulos}</dt>
                        <dd className={c.circulos == null ? "rh-serif rh-sin" : "rh-serif"}>
                          {numero(c.circulos)}
                        </dd>
                      </div>
                    </dl>

                    <p className="rh-ciudad-estado">
                      <span aria-hidden="true" />
                      {c.anfitriona
                        ? m.anfitriona
                        : total != null && total > 0
                          ? m.enFormacionConteo.replace("{n}", total.toLocaleString("es-MX"))
                          : conteos
                            ? m.seDeLasPrimeras.replace("{ciudad}", c.nombre)
                            : m.enFormacion}
                    </p>
                    <p className="rh-ciudad-meta">{c.zona}</p>
                    <p className="rh-enc">{c.encuentros.join(" · ")}</p>
                    <button type="button" className="rh-btn rh-btn-sm rh-btn-oro" onClick={() => elegirDelMapa(c)}>
                      {m.seDeLasPrimeras.replace("{ciudad}", c.nombre)}
                      <Flecha />
                    </button>
                  </article>
                </li>
              );
            })}

            {visibles.length === 0 && !mostrarTuCiudad && (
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
                <small>{String(totalTarjetas).padStart(2, "0")}</small>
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
            01 — {String(totalTarjetas - 1).padStart(2, "0")} · América al mundo
          </p>
        </div>
      </div>
    </section>
  );
}
