"use client";

/**
 * Constelación de Prácticas y Necesidades · hub `/red-holistica`.
 *
 * Visual y buscador adaptado a Dharma Kadabra (tinta, oro y bronce; sin
 * morado/azul): une prácticas (Reiki, respiración, meditación, runas…) con
 * necesidades (duelo, sueño, burnout, soledad…) y las conecta con casas,
 * experiencias, círculos y profesionales SEMILLA de cada ciudad.
 */
import { useMemo, useState } from "react";
import type { CasaPublica, ExperienciaPublica } from "../../lib/holistica/ecosistema";
import type { ProfesionalPublico } from "../../lib/holistica/directorio";
import { etiquetaKind } from "../../lib/holistica/agenda";
import { coincideConConsulta } from "../../lib/holistica/catalogo";
import {
  casasSemilla,
  copyEcosistema,
  nodosConstelacion,
  profesionalesSemilla,
} from "./ecosistema-data";
import { circulosDemo, ciudadesBase } from "./landing-data";
import { Flecha } from "./simbolos";

/** Posiciones fijas de los nodos en el lienzo (porcentaje), sin cifras. */
const POSICIONES: [number, number][] = [
  [14, 22], [30, 14], [48, 26], [68, 14], [84, 28],
  [20, 52], [40, 48], [60, 56], [80, 58],
  [14, 80], [34, 84], [56, 80], [78, 84],
];
const ENLACES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [1, 6], [2, 6], [2, 7], [3, 8], [4, 8],
  [5, 6], [6, 7], [7, 8], [5, 9], [6, 10], [7, 11], [8, 12], [9, 10], [10, 11], [11, 12],
];

type Resultado = {
  id: string;
  tipo: "casa" | "circulo" | "profesional";
  titulo: string;
  lugar: string;
  detalle: string;
  destino: string;
  etiquetas: string[];
  /** PR 4: `true` cuando el destino es un bookingUrl externo publicado. */
  externo?: boolean;
};

export function Constelacion({
  casas = [],
  experiencias = [],
  datosReales = false,
  profesionales = [],
}: {
  /** Casas ACTIVE y experiencias PUBLICadas leídas de Postgres. */
  casas?: CasaPublica[];
  experiencias?: ExperienciaPublica[];
  datosReales?: boolean;
  /** PR 4: perfiles APPROVED reales; sustituyen a las semillas de #profesionales. */
  profesionales?: ProfesionalPublico[];
}) {
  const c = copyEcosistema.constelacion;
  const [consulta, setConsulta] = useState("");
  const [ciudadFiltro, setCiudadFiltro] = useState("todas");
  const [activo, setActivo] = useState<string | null>(null);

  const hayProfesionales = profesionales.length > 0;
  const hayReales =
    (datosReales && (casas.length > 0 || experiencias.length > 0)) || hayProfesionales;
  const ciudades = useMemo(
    () => Array.from(new Set([
      ...(hayReales
        ? [...casas.map((x) => x.ciudad), ...experiencias.map((x) => x.ciudad), ...profesionales.map((x) => x.city)]
        : [...casasSemilla.map((x) => x.ciudad), ...profesionalesSemilla.map((x) => x.ciudad)]),
    ])).sort(),
    [hayReales, casas, experiencias, profesionales],
  );

  const Practicas = nodosConstelacion.filter((n) => n.categoria === "practica");
  const Necesidades = nodosConstelacion.filter((n) => n.categoria === "necesidad");
  const nodoActivo = nodosConstelacion.find((n) => n.id === activo) ?? null;
  const termino = nodoActivo ? nodoActivo.etiqueta : consulta;
  /* PR 6 · el lienzo dibuja los 13 nodos históricos; el catálogo completo
     (43) vive en los chips y en la búsqueda con alias, sin acentos. */
  const nodosVisor = nodosConstelacion.slice(0, POSICIONES.length);
  const coincideTermino = (etiquetas: string[]) => coincideConConsulta(etiquetas, termino);

  const resultados = useMemo<Resultado[]>(() => {
    const enCiudad = (nombreCiudad: string) => ciudadFiltro === "todas" || ciudadFiltro === nombreCiudad;
    const out: Resultado[] = [];

    /* PR 2: con registros reales, la constelación conecta a casas y
       experiencias publicadas; las semillas solo quedan si no hay base.
       Una entrada por CASA: sus experiencias se pliegan dentro, así la
       misma casa nunca aparece dos veces en los resultados. */
    if (hayReales) {
      const experienciasPorCasa = new Map<string, typeof experiencias>();
      for (const exp of experiencias) {
        const clave = exp.casaId ?? `nombre:${exp.casaNombre}`;
        const lista = experienciasPorCasa.get(clave);
        if (lista) lista.push(exp);
        else experienciasPorCasa.set(clave, [exp]);
      }
      for (const casa of casas) {
        if (!enCiudad(casa.ciudad)) continue;
        const propias = experienciasPorCasa.get(casa.id) ?? [];
        const etiquetas = [
          ...casa.practicas, ...casa.necesidades, casa.tipo, casa.nombre,
          ...propias.flatMap((exp) => [...exp.practicas, ...exp.necesidades, exp.tipo, exp.titulo]),
        ];
        if (coincideTermino(etiquetas)) {
          const agenda = propias.length > 0
            ? `${propias.length} ${propias.length === 1 ? "experiencia" : "experiencias"}`
            : "agenda en formación";
          out.push({
            id: casa.id,
            tipo: "casa",
            titulo: casa.nombre,
            lugar: `${casa.ciudad}, ${casa.pais}`,
            detalle: `${casa.esDemo ? copyEcosistema.casas.semilla : copyEcosistema.casas.real} · ${casa.anfitriona || "anfitriona por confirmar"} · cupo ${casa.capacidad} · ${agenda}`,
            destino: "#casas",
            etiquetas: [...new Set([...casa.practicas, ...casa.necesidades, ...propias.flatMap((exp) => [...exp.practicas, ...exp.necesidades])])],
          });
        }
      }
      /* Experiencia publicada cuya casa no está en la lectura: una entrada
         propia, sin duplicar las de las casas ya listadas. */
      for (const exp of experiencias) {
        if (!enCiudad(exp.ciudad)) continue;
        if (exp.casaId && casas.some((casa) => casa.id === exp.casaId)) continue;
        const etiquetas = [...exp.practicas, ...exp.necesidades, exp.tipo, exp.titulo, exp.casaNombre];
        if (coincideTermino(etiquetas)) {
          out.push({
            id: exp.id,
            tipo: "casa",
            titulo: `${exp.casaNombre || exp.ciudad} · ${exp.titulo}`,
            lugar: `${exp.ciudad}, ${exp.pais}`,
            detalle: `${exp.esDemo ? copyEcosistema.casas.semilla : copyEcosistema.casas.real} · ${exp.cupoRestante} de ${exp.cupoMax} lugares libres`,
            destino: "#casas",
            etiquetas: [...exp.practicas, ...exp.necesidades],
          });
        }
      }
      /* PR 4: profesionales y casas APPROVED reales de la constelación. */
      if (hayProfesionales) {
        for (const pro of profesionales) {
          if (!enCiudad(pro.city)) continue;
          const etiquetas = [...pro.practices, pro.focus, pro.kind, pro.name, pro.description];
          if (coincideTermino(etiquetas)) {
            const lugar = [pro.city, pro.stateRegion].filter(Boolean).join(", ");
            out.push({
              id: pro.id,
              tipo: "profesional",
              titulo: pro.name,
              lugar: `${lugar}${pro.country ? `, ${pro.country}` : ""}`,
              detalle: `${copyEcosistema.casas.real} · ${etiquetaKind(pro.kind)}${pro.focus ? ` · ${pro.focus}` : ""}`,
              destino: pro.bookingUrl ?? "#profesionales",
              externo: Boolean(pro.bookingUrl),
              etiquetas: pro.practices,
            });
          }
        }
      }
      return out;
    }

    for (const casa of casasSemilla) {
      if (!enCiudad(casa.ciudad)) continue;
      const etiquetas = [...casa.practicas, ...casa.necesidades, casa.tipo, casa.titulo];
      if (coincideTermino(etiquetas)) {
        out.push({
          id: casa.id,
          tipo: "casa",
          titulo: `${casa.casa} · ${casa.titulo}`,
          lugar: `${casa.ciudad}, ${casa.pais}`,
          detalle: `${copyEcosistema.casas.semilla} · ${casa.anfitriona} · cupo ${casa.cupoMax}`,
          destino: "#casas",
          etiquetas: [...casa.practicas, ...casa.necesidades],
        });
      }
    }

    for (const pro of profesionalesSemilla) {
      if (!enCiudad(pro.ciudad)) continue;
      const etiquetas = [...pro.practicas, ...pro.necesidades, pro.rol, pro.nombre];
      if (coincideTermino(etiquetas)) {
        out.push({
          id: pro.id,
          tipo: "profesional",
          titulo: pro.nombre,
          lugar: `${pro.ciudad}, ${pro.pais}`,
          detalle: `${copyEcosistema.casas.semilla} · ${pro.rol}`,
          destino: "#profesionales",
          etiquetas: [...pro.practicas, ...pro.necesidades],
        });
      }
    }

    for (const circulo of circulosDemo) {
      const ciu = ciudadesBase.find((x) => x.id === circulo.ciudadId);
      if (!ciu || !enCiudad(ciu.nombre)) continue;
      const etiquetas = [circulo.tema, ciu.nombre, "Respiración", "Escritura", "Propósito"];
      if (coincideTermino(etiquetas)) {
        out.push({
          id: circulo.id,
          tipo: "circulo",
          titulo: circulo.tema,
          lugar: `${ciu.nombre}, ${ciu.pais}`,
          detalle: `${copyEcosistema.casas.semilla} · ${circulo.ocupados} de ${circulo.tam} lugares (ejemplo)`,
          destino: "#cozy",
          etiquetas: ["Respiración", "Círculo"],
        });
      }
    }
    return out;
  }, [ciudadFiltro, termino, hayReales, hayProfesionales, casas, experiencias, profesionales]);

  const tipoLabel = { casa: c.tipoCasa, circulo: c.tipoCirculo, profesional: c.tipoProfesional };

  return (
    <section id="constelacion" className="rh-sec rh-crema" aria-labelledby="rh-h-const">
      <div className="rh-cont">
        <div className="rh-encab" data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {c.ceja}
          </p>
          <h2 id="rh-h-const" className="rh-serif rh-h2">
            {c.h2}
          </h2>
          <p className="rh-parrafo">{c.sub}</p>
        </div>

        <div className="rh-const-grid" data-rv>
          {/* Visual en tinta/bronce/oro: cada punto une prácticas y necesidades. */}
          <div className="rh-const-visor">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="rh-const-svg-map" aria-hidden="true" focusable="false">
              {ENLACES.map(([a, b]) => (
                <line
                  key={`${a}-${b}`}
                  x1={POSICIONES[a][0]}
                  y1={POSICIONES[a][1]}
                  x2={POSICIONES[b][0]}
                  y2={POSICIONES[b][1]}
                  className={activo === nodosVisor[a]?.id || activo === nodosVisor[b]?.id ? "is-on" : undefined}
                />
              ))}
              {nodosVisor.map((nodo, i) => (
                <circle
                  key={nodo.id}
                  cx={POSICIONES[i][0]}
                  cy={POSICIONES[i][1]}
                  r={activo === nodo.id ? 2.1 : 1.3}
                  className={`rh-const-pt is-${nodo.categoria}${activo === nodo.id ? " is-on" : ""}`}
                />
              ))}
            </svg>
            <p className="rh-const-leyenda">{c.leyenda}</p>
          </div>

          <div className="rh-const-panel">
            <label className="rh-const-busca">
              <span className="rh-mini-t">{c.buscar}</span>
              <input
                type="search"
                value={consulta}
                maxLength={60}
                onChange={(evento) => {
                  setConsulta(evento.currentTarget.value);
                  setActivo(null);
                }}
                placeholder="Reiki, duelo, burnout, sueño…"
              />
            </label>
            <label className="rh-const-ciudad">
              <span className="rh-mini-t">{c.filtrarCiudad}</span>
              <select value={ciudadFiltro} onChange={(evento) => setCiudadFiltro(evento.currentTarget.value)}>
                <option value="todas">{c.todas}</option>
                {ciudades.map((nombre) => (
                  <option key={nombre} value={nombre}>{nombre}</option>
                ))}
              </select>
            </label>

            <div className="rh-const-grupo" role="group" aria-label={c.practicas}>
              <p className="rh-mini-t">{c.practicas}</p>
              <div className="rh-chips">
                {Practicas.map((nodo) => (
                  <button
                    key={nodo.id}
                    type="button"
                    className={`rh-chip${activo === nodo.id ? " is-on" : ""}`}
                    aria-pressed={activo === nodo.id}
                    onClick={() => setActivo(activo === nodo.id ? null : nodo.id)}
                  >
                    {nodo.etiqueta}
                  </button>
                ))}
              </div>
            </div>

            <div className="rh-const-grupo" role="group" aria-label={c.necesidades}>
              <p className="rh-mini-t">{c.necesidades}</p>
              <div className="rh-chips">
                {Necesidades.map((nodo) => (
                  <button
                    key={nodo.id}
                    type="button"
                    className={`rh-chip${activo === nodo.id ? " is-on" : ""}`}
                    aria-pressed={activo === nodo.id}
                    onClick={() => setActivo(activo === nodo.id ? null : nodo.id)}
                  >
                    {nodo.etiqueta}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="rh-const-res">
          <h3 className="rh-serif rh-sub-t">{c.resultados}</h3>
          {resultados.length === 0 ? (
            <p className="rh-eco-vacio" role="status">{c.sinResultados}</p>
          ) : (
            <ul className="rh-const-lista">
              {resultados.map((r) => (
                <li key={r.id}>
                  <article>
                    <span className="rh-tag">{tipoLabel[r.tipo]}</span>
                    <h4 className="rh-serif">{r.titulo}</h4>
                    <p className="rh-casa-lugar">{r.lugar}</p>
                    <p className="rh-const-det">{r.detalle}</p>
                    <div className="rh-const-etiquetas">
                      {r.etiquetas.slice(0, 4).map((et) => (
                        <span key={et}>{et}</span>
                      ))}
                    </div>
                    <a
                      href={r.destino}
                      className="rh-enlace"
                      {...(r.externo ? { target: "_blank", rel: "noreferrer noopener" } : {})}
                    >
                      {r.externo ? "Agendar" : tipoLabel[r.tipo] === tipoLabel.profesional ? "Solicitar acompañamiento" : copyEcosistema.cargas.verCasa}
                      <Flecha />
                    </a>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
