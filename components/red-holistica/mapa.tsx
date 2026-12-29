"use client";

/**
 * «De América al mundo» · carrusel editorial de ciudades (isla cliente).
 *
 * Sustituye al pinned horizontal anterior (secuestraba el scroll vertical y
 * repetía el gesto en cada fotograma): ahora la pista es un carrusel nativo
 * con `scroll-snap` en todos los anchos —ratón, trackpad, teclado y touch—,
 * con botones anterior/siguiente en escritorio y barra de progreso propia.
 *
 * Lógica de ciudades (cuatro olas + buscador universal):
 * - Orden fijo por olas: primero las semillas de México, luego Latinoamérica,
 *   Norteamérica hispana y Europa; cierra la tarjeta «Mundo».
 * - Filtros por región y buscador sin acentos sobre el catálogo completo.
 * - La ciudad escrita por la visitante (Hero o este buscador) entra como
 *   tarjeta dinámica «Tu ciudad»: si está en el catálogo, su tarjeta lleva la
 *   insignia; si no, nace como «Ciudad en formación» tras las semillas.
 * - Sin cifras inventadas: sin lectura real de BD, la tarjeta dice
 *   «En formación · Por confirmar — Sé de las primeras en [Ciudad]».
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  anunciarCiudadVisitada,
  buscarEnCatalogo,
  copy,
  estadoDeCiudad,
  EVENTO_CIUDAD,
  ETIQUETAS_OLA,
  ETIQUETAS_REGION,
  leerCiudadDesdeUrl,
  leerCiudadVisitadaGuardada,
  normalizarTexto,
  resolverCiudadTexto,
  type Ciudad,
  type CiudadVisitada,
  type RegionCiudad,
} from "./landing-data";
import { ChevronDer, ChevronIzq, Flecha, Lupa, Ubicacion } from "./simbolos";

type Filtro = RegionCiudad | "todas";

const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: "todas", etiqueta: copy.mapa.todas },
  { valor: "mexico", etiqueta: ETIQUETAS_REGION.mexico },
  { valor: "latam", etiqueta: ETIQUETAS_REGION.latam },
  { valor: "norteamerica", etiqueta: ETIQUETAS_REGION.norteamerica },
  { valor: "europa", etiqueta: ETIQUETAS_REGION.europa },
  { valor: "mundo", etiqueta: ETIQUETAS_REGION.mundo },
];

const SEMILLAS_Ola1 = 7;

export function MapaExpansion({ ciudades }: { ciudades: Ciudad[] }) {
  const m = copy.mapa;
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busqueda, setBusqueda] = useState("");
  const [visitada, setVisitada] = useState<CiudadVisitada | null>(null);
  const [progreso, setProgreso] = useState(0);
  const visor = useRef<HTMLDivElement | null>(null);

  /* Ciudad del Hero: URL primero, luego sesión; después, eventos en vivo. */
  useEffect(() => {
    const { visitada: desdeUrl } = leerCiudadDesdeUrl();
    setVisitada(desdeUrl ?? leerCiudadVisitadaGuardada());
    const escuchar = (evento: Event) => {
      const detalle = (evento as CustomEvent<CiudadVisitada>).detail;
      if (detalle?.nombre) setVisitada(detalle);
    };
    window.addEventListener(EVENTO_CIUDAD, escuchar);
    return () => window.removeEventListener(EVENTO_CIUDAD, escuchar);
  }, []);

  const consulta = normalizarTexto(busqueda);

  const filtradas = useMemo(() => {
    let base = buscarEnCatalogo(busqueda, ciudades);
    if (filtro !== "todas" && filtro !== "mundo") {
      base = base.filter((ciudad) => ciudad.region === filtro);
    }
    if (filtro === "mundo") base = [];
    return base;
  }, [busqueda, ciudades, filtro]);

  /* Tarjeta dinámica: ciudad del Hero fuera del catálogo, o texto buscado aquí. */
  const { dinamica, dinamicaEsDeBusqueda } = useMemo((): {
    dinamica: CiudadVisitada | null;
    dinamicaEsDeBusqueda: boolean;
  } => {
    if (visitada && !visitada.enCatalogo) {
      const visiblePorFiltro = filtro === "todas" || filtro === visitada.region;
      const visiblePorBusqueda =
        !consulta || normalizarTexto(`${visitada.nombre} ${visitada.pais}`).includes(consulta);
      if (visiblePorFiltro && visiblePorBusqueda) return { dinamica: visitada, dinamicaEsDeBusqueda: false };
      return { dinamica: null, dinamicaEsDeBusqueda: false };
    }
    if (busqueda.trim().length >= 2 && filtradas.length === 0) {
      return {
        dinamica: resolverCiudadTexto(busqueda.trim(), ciudades),
        dinamicaEsDeBusqueda: true,
      };
    }
    return { dinamica: null, dinamicaEsDeBusqueda: false };
  }, [busqueda, ciudades, filtro, filtradas.length, consulta, visitada]);

  const muestraMundo =
    (filtro === "todas" || filtro === "europa" || filtro === "mundo") &&
    (!consulta ||
      "mundo europa espana portugal reino unido alemania".includes(consulta) ||
      consulta.length < 2);

  /** Inserta la tarjeta dinámica tras las semillas de la Ola 1 (o al frente si nace del buscador). */
  const listaConDinamica = useMemo(() => {
    if (!dinamica) return filtradas;
    if (dinamicaEsDeBusqueda) return [dinamica as unknown as Ciudad, ...filtradas];
    const copia = [...filtradas];
    const posicion = Math.min(SEMILLAS_Ola1, copia.length);
    copia.splice(posicion, 0, dinamica as unknown as Ciudad);
    return copia;
  }, [dinamica, dinamicaEsDeBusqueda, filtradas]);

  const totalVisible = listaConDinamica.length + (muestraMundo ? 1 : 0);

  const irALista = (ciudadVisitada: CiudadVisitada) => {
    anunciarCiudadVisitada(ciudadVisitada);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("ciudad", ciudadVisitada.nombre);
      if (ciudadVisitada.pais) url.searchParams.set("pais", ciudadVisitada.pais);
      if (ciudadVisitada.zonaHoraria) url.searchParams.set("zona", ciudadVisitada.zonaHoraria);
      window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}#lista`);
    } catch {
      /* el evento ya lleva el dato al formulario */
    }
    document.getElementById("lista")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  };

  const mover = (direccion: 1 | -1) => {
    const el = visor.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: direccion * Math.max(280, el.clientWidth * 0.8),
      behavior: reduce ? "auto" : "smooth",
    });
  };

  const alDeslizar = () => {
    const el = visor.current;
    if (!el) return;
    const recorrido = el.scrollWidth - el.clientWidth;
    setProgreso(recorrido > 0 ? el.scrollLeft / recorrido : 0);
  };

  const esLaSuya = (ciudad: Ciudad) =>
    Boolean(visitada?.enCatalogo && visitada.idCatalogo === ciudad.id);

  return (
    <section id="ciudades" className="rh-hz" aria-labelledby="rh-h-mapa">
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

      <div className="rh-cont rh-hz-controles">
        <div className="rh-hz-buscador">
          <label htmlFor="rh-mapa-busqueda">
            <Lupa size={16} />
            {m.buscarTitulo}
          </label>
          <input
            id="rh-mapa-busqueda"
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder={m.buscarPlaceholder}
            autoComplete="off"
          />
        </div>

        <div className="rh-hz-filtros" role="group" aria-label={m.filtros}>
          {FILTROS.map((opcion) => {
            const activa = filtro === opcion.valor;
            return (
              <button
                key={opcion.valor}
                type="button"
                aria-pressed={activa}
                className={`rh-hz-filtro${activa ? " is-on" : ""}`}
                onClick={() => setFiltro(opcion.valor)}
              >
                {opcion.etiqueta}
              </button>
            );
          })}
        </div>

        <div className="rh-hz-nav">
          <span className="rh-hz-contador" role="status" aria-live="polite">
            {totalVisible} {m.contador}
          </span>
          <button type="button" className="rh-hz-flecha" aria-label={m.anterior} onClick={() => mover(-1)}>
            <ChevronIzq />
          </button>
          <button type="button" className="rh-hz-flecha" aria-label={m.siguiente} onClick={() => mover(1)}>
            <ChevronDer />
          </button>
        </div>
      </div>

      {totalVisible === 0 && !dinamica ? (
        <div className="rh-cont rh-hz-vacio" role="status">
          <p className="rh-serif">{m.sinResultados}</p>
          <p>{m.sinResultadosD}</p>
        </div>
      ) : (
        <div
          className="rh-hz-visor"
          ref={visor}
          tabIndex={0}
          aria-label={m.h2}
          onScroll={alDeslizar}
        >
          <ol className="rh-hz-pista">
            {listaConDinamica.map((ciudad, i) => {
              const esDinamica =
                dinamica != null &&
                !("ola" in ciudad) &&
                (ciudad as unknown as CiudadVisitada).nombre === dinamica.nombre;
              if (esDinamica) {
                const dyn = dinamica;
                return (
                  <li key="tu-ciudad" className="rh-ciudad rh-ciudad-tu">
                    <span className="rh-nodo" aria-hidden="true" />
                    <article>
                      <small>
                        <Ubicacion size={13} /> {m.tuCiudad} · {m.tuCiudadFormacion}
                      </small>
                      <h3 className="rh-serif">{dyn.nombre}</h3>
                      <p className="rh-ciudad-pais">
                        {[dyn.estadoRegion, dyn.pais].filter(Boolean).join(" · ") || ETIQUETAS_REGION[dyn.region]}
                      </p>
                      {dyn.zonaHoraria && <p className="rh-ciudad-zona">{dyn.zonaHoraria}</p>}
                      <p className="rh-ciudad-estado">
                        <b>En formación · Por confirmar</b>
                        <span>Sé de las primeras en {dyn.nombre}</span>
                      </p>
                      <p className="rh-enc">{m.tuCiudadD}</p>
                      <button
                        type="button"
                        className="rh-ciudad-cta"
                        onClick={() => irALista(dyn)}
                      >
                        {m.unirme} <Flecha size={13} />
                      </button>
                    </article>
                  </li>
                );
              }

              const c = ciudad as Ciudad;
              const estado = estadoDeCiudad(c);
              const suya = esLaSuya(c);
              return (
                <li key={c.id} className={`rh-ciudad${suya ? " is-tu-ciudad" : ""}`}>
                  <span className="rh-nodo" aria-hidden="true" />
                  <article>
                    <small>
                      {String(i + 1).padStart(2, "0")} · {c.pais}
                      {c.estadoRegion ? ` · ${c.estadoRegion}` : ""}
                    </small>
                    {suya && (
                      <span className="rh-tu-badge">
                        <Ubicacion size={13} /> {m.tuCiudad}
                      </span>
                    )}
                    <h3 className="rh-serif">{c.nombre}</h3>
                    <p className="rh-ciudad-ola">{ETIQUETAS_OLA[c.ola]}</p>
                    {c.zonaHoraria && <p className="rh-ciudad-zona">{c.zonaHoraria}</p>}
                    {(c.espera != null || c.circulos != null) && (
                      <dl>
                        {c.espera != null && (
                          <div>
                            <dt>{m.etiquetas.espera}</dt>
                            <dd className="rh-serif">{c.espera.toLocaleString("es-MX")}</dd>
                          </div>
                        )}
                        {c.circulos != null && (
                          <div>
                            <dt>{m.etiquetas.circulos}</dt>
                            <dd className="rh-serif">{c.circulos}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                    <p className="rh-ciudad-estado">
                      <b>{estado.etiqueta}</b>
                      <span>{estado.detalle}</span>
                    </p>
                    <p className="rh-enc">{c.encuentros.join(" · ")}</p>
                    <button
                      type="button"
                      className="rh-ciudad-cta"
                      onClick={() =>
                        irALista({
                          nombre: c.nombre,
                          estadoRegion: c.estadoRegion ?? "",
                          pais: c.pais,
                          zonaHoraria: c.zonaHoraria ?? "",
                          region: c.region,
                          enCatalogo: true,
                          idCatalogo: c.id,
                        })
                      }
                    >
                      {m.unirme} <Flecha size={13} />
                    </button>
                  </article>
                </li>
              );
            })}

            {muestraMundo && (
              <li className="rh-ciudad rh-mundo">
                <span className="rh-nodo" aria-hidden="true" />
                <article>
                  <small>{String(totalVisible).padStart(2, "0")} · Ola 4</small>
                  <h3 className="rh-serif">{m.mundoT}</h3>
                  <p>{m.mundoD}</p>
                  <p className="rh-cierre-band rh-serif">
                    {m.cierre[0]} <em>{m.cierre[1]}</em>
                  </p>
                </article>
              </li>
            )}
          </ol>
        </div>
      )}

      <p className="rh-hz-ayuda">
        {m.ayuda}
        <span aria-hidden="true">→</span>
      </p>

      <div className="rh-hz-progreso" aria-hidden="true">
        <div style={{ transform: `scaleX(${progreso})` }} />
      </div>
    </section>
  );
}
