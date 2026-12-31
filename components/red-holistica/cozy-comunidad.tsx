"use client";

/**
 * Cozy + Círculos + Encuentros · experiencia viva de comunidad (isla cliente).
 *
 * Tres pestañas accesibles sobre una misma red privada:
 *  1. **Cozy IA** — sugerencias clicables, respuesta con fuentes citadas y
 *     memoria opt-in (apagada por defecto; el texto lo dice sin ambigüedad).
 *  2. **Círculos** — grupos pequeños de 6 a 10 personas con cupo y próxima
 *     sesión calculada en la zona horaria IANA de su ciudad.
 *  3. **Encuentros** — tipos de encuentros por ciudad, precargados desde la
 *     selección compartida del Hero/Mapa.
 *
 * Todo es una demostración con ejemplos: no se envía nada a ningún servidor y
 * las fechas/cupos se declaran ilustrativos hasta que existan datos reales.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cargasCozy, copyEcosistema, type CargaCozy } from "./ecosistema-data";
import { ciudadesBase, copy, circulosDemo, type CirculoDemo } from "./landing-data";
import { useSeleccion } from "./seleccion";
import { Check } from "./simbolos";
import { PanelCrisis, PorQueSugiero } from "@/components/dk/member/cozy-transparencia";
import { razonesDeSugerencia, type CozyReason } from "@/lib/cozy/razones";

type SugerenciaUI = { tipo?: string; titulo: string; detalle: string; destino: string; cta?: string; ciudad?: string };
type Mensaje = {
  de: "yo" | "cozy";
  t: string;
  fuentes?: string[];
  sugerencia?: SugerenciaUI;
  sugerencias?: SugerenciaUI[];
  /** PR 7A: por qué se sugiere (transparencia en la demo pública). */
  razones?: CozyReason[];
};

const TIPO_SUGERENCIA_LABEL: Record<string, string> = {
  experiencia: "Experiencia",
  casa: "Casa",
  circulo: "Círculo",
  nodo: "Nodo de ciudad",
  curso: "Curso",
  profesional: "Profesional / Casa verificada",
  espera: "Lista de espera",
};
type Pestaña = "cozy" | "circulos" | "encuentros";

/** Hora de pared en una zona IANA → instante UTC (sin librerías). */
function desplazamientoMin(tz: string, fecha: Date): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(fecha);
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value ?? 0);
  return (
    (Date.UTC(
      valor("year"),
      valor("month") - 1,
      valor("day"),
      valor("hour"),
      valor("minute"),
      valor("second"),
    ) -
      fecha.getTime()) /
    60000
  );
}

/** Próxima ocurrencia de (dia, h, mi) en la zona horaria dada. */
export function proximaSesion(tz: string, dia: number, h: number, mi: number): Date | null {
  const ahora = Date.now();
  for (let k = 0; k < 9; k += 1) {
    const base = new Date(ahora + k * 86400000);
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
    }).formatToParts(base);
    const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
    if (["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(valor("weekday")) !== dia) continue;
    const estimado = Date.UTC(Number(valor("year")), Number(valor("month")) - 1, Number(valor("day")), h, mi);
    const instante = estimado - desplazamientoMin(tz, new Date(estimado)) * 60000;
    if (instante > ahora) return new Date(instante);
  }
  return null;
}

const formatearSesion = (fecha: Date, tz: string) =>
  new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
    timeZoneName: "short",
  }).format(fecha);

export function CozyComunidad({ circulos = circulosDemo }: { circulos?: CirculoDemo[] }) {
  const z = copy.cozy;
  const { ciudad } = useSeleccion();
  const [pestana, setPestana] = useState<Pestaña>("cozy");
  const [chat, setChat] = useState<Mensaje[]>([]);
  const [escribiendo, setEscribiendo] = useState(false);
  const [memoria, setMemoria] = useState(false);
  const [practicas, setPracticas] = useState(true);
  const [horas, setHoras] = useState<Record<string, string>>({});
  const fin = useRef<HTMLDivElement>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* El match consciente del mazo salta directo a la pestaña de círculos. */
  useEffect(() => {
    const abrir = (evento: Event) => {
      const destino = (evento as CustomEvent<string>).detail;
      if (z.tabs.some(([id]) => id === destino)) setPestana(destino as Pestaña);
    };
    window.addEventListener("rh:tab", abrir);
    return () => window.removeEventListener("rh:tab", abrir);
  }, [z.tabs]);

  /* Fechas calculadas en cliente para no desajustar la hidratación del servidor. */
  useEffect(() => {
    const mapa: Record<string, string> = {};
    for (const circulo of circulos) {
      const c = ciudadesBase.find((x) => x.id === circulo.ciudadId);
      if (!c) continue;
      const fecha = proximaSesion(c.zona, circulo.dia, circulo.h, circulo.mi);
      if (fecha) mapa[circulo.id] = formatearSesion(fecha, c.zona);
    }
    setHoras(mapa);
  }, [circulos]);

  useEffect(() => {
    fin.current?.scrollTo({ top: fin.current.scrollHeight });
  }, [chat, escribiendo]);

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  function preguntar(id: string) {
    const guion = z.guion.find((g) => g.id === id);
    if (!guion) return;
    setChat((prev) => [...prev, { de: "yo", t: guion.q }]);
    setEscribiendo(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(
      () => {
        setEscribiendo(false);
        setChat((prev) => [...prev, { de: "cozy", t: guion.a, fuentes: guion.fuentes }]);
      },
      reduce ? 0 : 850,
    );
  }

  /**
   * Selecciona una carga: PRIMERO consulta casas ACTIVAS, experiencias
   * PUBLICADAS, círculos y CityHub reales de la ciudad. Solo sugiere lo que
   * existe; si no hay coincidencia real lo dice y ofrece la lista de espera.
   * Los ejemplos semilla nunca se presentan como propuesta confirmada.
   */
  async function elegirCarga(id: string) {
    const carga = cargasCozy.find((x) => x.id === id);
    if (!carga) return;
    setChat((prev) => [...prev, { de: "yo", t: carga.etiqueta }]);
    setEscribiendo(true);
    let respuesta = carga.respuesta;
    let fuentes: string[] = [copyEcosistema.cargas.nota];
    let sugerencias: SugerenciaUI[] = [
      {
        titulo: "Consultando la red de tu ciudad…",
        detalle: "Leyendo casas, experiencias, círculos, cursos y profesionales publicados.",
        destino: "#lista",
        cta: "Lista de espera",
      },
    ];
    try {
      const url = `/api/holistica/match/cozy?carga=${encodeURIComponent(id)}&ciudad=${encodeURIComponent(ciudad?.nombre ?? "")}`;
      const peticion = await fetch(url, { cache: "no-store" });
      const datos = await peticion.json();
      const lista: SugerenciaUI[] = Array.isArray(datos.sugerencias) ? datos.sugerencias : [];
      const primera = lista[0];
      if (datos.sinDatos || !primera) {
        respuesta = `${carga.respuesta} Ahora mismo no encontramos círculos, casas, experiencias, cursos ni profesionales publicados para esta carga${ciudad?.nombre ? ` en ${ciudad.nombre}` : ""}. Puedes dejar tu interés en la lista de espera y te avisamos cuando abra.`;
        sugerencias = [
          {
            titulo: primera?.titulo ?? "Todavía no hay una propuesta publicada",
            detalle: primera?.detalle ?? "Sin coincidencia real en la base; no inventamos fechas, precios ni cupos.",
            destino: "#lista",
            cta: "Dejar mi interés en la lista de espera",
          },
        ];
        fuentes = ["Sin coincidencia real en la base", copyEcosistema.cargas.nota];
      } else {
        // PR 6 · tarjetas reales (hasta 3): casa/experiencia, círculo, curso
        // o profesional verificado, tal como salen de la base.
        sugerencias = lista.slice(0, 3).map((s) => ({
          tipo: s.tipo,
          titulo: s.titulo,
          detalle: s.detalle,
          destino: s.destino,
          ciudad: s.ciudad,
          cta: s.destino === "#cozy" ? copyEcosistema.cargas.verCirculos : copyEcosistema.cargas.verCasa,
        }));
        fuentes = [
          `Red real de ${datos.ciudad || "tu ciudad"} · ${lista.length} propuesta(s)`,
          copyEcosistema.cargas.nota,
        ];
      }
    } catch {
      respuesta = `${carga.respuesta} En este momento no pudimos consultar la red presencial; no te voy a sugerir algo que no pueda confirmar. Puedes dejar tu interés en la lista de espera.`;
      sugerencias = [
        {
          titulo: "Sin lectura de la red en este momento",
          detalle: "Inténtalo de nuevo en unos minutos; mientras tanto, la lista de espera está abierta.",
          destino: "#lista",
          cta: "Dejar mi interés en la lista de espera",
        },
      ];
      fuentes = ["Sin lectura de la base", copyEcosistema.cargas.nota];
    }
    setEscribiendo(false);
    /* PR 7A · transparencia: práctica elegida, ciudad y fuente de la primera propuesta real. */
    const razones: CozyReason[] = [
      {
        clave: "practica",
        titulo: "Práctica detectada",
        detalle: `Elegiste «${carga.etiqueta}» y buscamos coincidencias en la base pública.`,
      },
      ...(sugerencias[0] && sugerencias[0].tipo
        ? razonesDeSugerencia(
            {
              tipo: sugerencias[0].tipo,
              titulo: sugerencias[0].titulo,
              detalle: sugerencias[0].detalle,
              ciudad: sugerencias[0].ciudad ?? "",
              esDemo: /ejemplo|semilla/i.test(sugerencias[0].detalle),
            },
            { ciudad: sugerencias[0].ciudad ? ciudad?.nombre : undefined },
          ).filter((r) => r.clave !== "practica")
        : []),
    ];
    setChat((prev) => [...prev, { de: "cozy", t: respuesta, fuentes, sugerencias, razones }]);
  }

  function teclasPestana(evento: KeyboardEvent<HTMLDivElement>) {
    const ids = z.tabs.map(([id]) => id);
    const pos = ids.indexOf(pestana);
    if (evento.key === "ArrowRight") {
      evento.preventDefault();
      setPestana(ids[(pos + 1) % ids.length] as Pestaña);
    } else if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      setPestana(ids[(pos + ids.length - 1) % ids.length] as Pestaña);
    }
  }

  const ciudadTxt = ciudad?.nombre ?? "tu ciudad";

  return (
    <section id="cozy" className="rh-sec rh-tinta" aria-labelledby="rh-h-cozy" data-nav-oscura>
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
          <p className="rh-cozy-viva">
            <span aria-hidden="true" />
            {ciudadTxt} · red privada en formación
          </p>
        </div>

        <div className="rh-chat" data-rv style={{ ["--d" as string]: "120ms" }}>
          <div role="tablist" aria-label="Comunidad" className="rh-tabs" onKeyDown={teclasPestana}>
            {z.tabs.map(([id, etiqueta]) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`rh-tab-${id}`}
                aria-selected={pestana === id}
                aria-controls={`rh-pan-${id}`}
                tabIndex={pestana === id ? 0 : -1}
                className={pestana === id ? "is-on" : undefined}
                onClick={() => setPestana(id as Pestaña)}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          <p className="rh-chat-nota">{z.nota}</p>

          {/* PR 7A · aviso de seguridad visible en la demo pública, igual que en /mi-cuenta/cozy. */}
          <div className="mb-4">
            <PanelCrisis />
          </div>

          <div
            role="tabpanel"
            id="rh-pan-cozy"
            aria-labelledby="rh-tab-cozy"
            hidden={pestana !== "cozy"}
          >
            <div className="rh-cargas">
              <h3 className="rh-serif rh-sub-t">{copyEcosistema.cargas.ceja}</h3>
              <p className="rh-mini-t">{copyEcosistema.cargas.sub}</p>
              <div className="rh-cargas-chips" role="group" aria-label={copyEcosistema.cargas.ceja}>
                {cargasCozy.map((carga) => (
                  <button key={carga.id} type="button" className="rh-carga" onClick={() => void elegirCarga(carga.id)}>
                    {carga.etiqueta}
                  </button>
                ))}
              </div>
              <p className="rh-cargas-nota">{copyEcosistema.cargas.nota}</p>
              <p className="rh-cargas-nota">
                Las propuestas se leen de la base (casas activas, experiencias publicadas, círculos y nodos).
                Los ejemplos se etiquetan «Ejemplo / Semilla» y nunca se presentan como datos confirmados.
              </p>
            </div>

            <div
              className="rh-chat-log"
              ref={fin}
              role="log"
              aria-live="polite"
              tabIndex={0}
              aria-label="Conversación con Cozy"
            >
              {chat.length === 0 && (
                <p className="rh-burbuja rh-b-cozy">
                  Hola, soy Cozy. Puedo ayudarte a descubrir afinidades en {ciudadTxt}. ¿Por dónde
                  empezamos?
                </p>
              )}
              {chat.map((m, i) => (
                <div key={i} className={m.de === "yo" ? "rh-msg rh-msg-yo" : "rh-msg"}>
                  <p className={`rh-burbuja ${m.de === "yo" ? "rh-b-yo" : "rh-b-cozy"}`}>{m.t}</p>
                  {m.de === "cozy" && m.razones && m.razones.length > 0 ? <PorQueSugiero razones={m.razones} /> : null}
                  {m.fuentes && (
                    <div className="rh-fuentes" aria-label="Fuentes">
                      {m.fuentes.map((fuente) => (
                        <span key={fuente}>{fuente}</span>
                      ))}
                    </div>
                  )}
                  {(m.sugerencias ?? (m.sugerencia ? [m.sugerencia] : [])).map((sug, k) => (
                    <div className="rh-sug-nodo" key={`${sug.titulo}-${k}`}>
                      <span className="rh-mini-t">
                        {copyEcosistema.cargas.sugerenciaT}
                        {sug.tipo ? ` · ${TIPO_SUGERENCIA_LABEL[sug.tipo] ?? sug.tipo}` : ""}
                      </span>
                      <b className="rh-serif">{sug.titulo}</b>
                      <small>{sug.detalle}</small>
                      {sug.ciudad ? <small>{sug.ciudad}</small> : null}
                      {sug.destino === "#cozy" ? (
                        <button
                          type="button"
                          className="rh-enlace rh-enlace-btn"
                          onClick={() => setPestana("circulos")}
                        >
                          {sug.cta ?? copyEcosistema.cargas.verCirculos}
                        </button>
                      ) : /^https?:\/\//i.test(sug.destino) ? (
                        <a className="rh-enlace" href={sug.destino} target="_blank" rel="noreferrer noopener">
                          {sug.cta ?? copyEcosistema.cargas.verCasa}
                        </a>
                      ) : (
                        <a className="rh-enlace" href={sug.destino}>
                          {sug.cta ?? copyEcosistema.cargas.verCasa}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              ))}
              {escribiendo && (
                <p className="rh-burbuja rh-b-cozy rh-escribe" aria-label={z.escribiendo}>
                  <i />
                  <i />
                  <i />
                </p>
              )}
            </div>

            <p className="rh-mini-t">{z.sugerenciasT}</p>
            <div className="rh-sugs">
              {z.guion.map((g) => (
                <button key={g.id} type="button" className="rh-sug" onClick={() => preguntar(g.id)}>
                  {g.q}
                </button>
              ))}
            </div>

            <fieldset className="rh-priv">
              <legend>{z.privTit}</legend>
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  checked={memoria}
                  onChange={(evento) => setMemoria(evento.currentTarget.checked)}
                />
                <span className="rh-sw" aria-hidden="true" />
                {z.memoria}
              </label>
              <p className="rh-priv-n" role="status">
                {memoria ? z.memoriaOn : z.memoriaOff}
              </p>
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  checked={practicas}
                  onChange={(evento) => setPracticas(evento.currentTarget.checked)}
                />
                <span className="rh-sw" aria-hidden="true" />
                {z.prac}
              </label>
            </fieldset>
          </div>

          <div
            role="tabpanel"
            id="rh-pan-circulos"
            aria-labelledby="rh-tab-circulos"
            hidden={pestana !== "circulos"}
          >
            <h3 className="rh-serif rh-sub-t">{z.circulosT}</h3>
            <p className="rh-mini-t">{z.circulosNota}</p>
            <ul className="rh-circ">
              {circulos.map((c) => {
                const ciu = ciudadesBase.find((x) => x.id === c.ciudadId);
                return (
                  <li key={c.id}>
                    <div className="rh-circ-cab">
                      <b className="rh-serif">{c.tema}</b>
                      <span>{ciu ? `${ciu.nombre}, ${ciu.pais}` : c.ciudadId}</span>
                    </div>
                    <div
                      className="rh-cupo"
                      role="img"
                      aria-label={`${c.ocupados} de ${c.tam} lugares ocupados`}
                    >
                      {Array.from({ length: c.tam }, (_, k) => (
                        <i key={k} className={k < c.ocupados ? "on" : undefined} />
                      ))}
                    </div>
                    <p className="rh-cupo-txt">{c.ocupados} de {c.tam} lugares ocupados</p>
                    <p className="rh-prox">
                      {z.proxima}: <b>{horas[c.id] ?? "Por anunciar"}</b>
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>

          <div
            role="tabpanel"
            id="rh-pan-encuentros"
            aria-labelledby="rh-tab-encuentros"
            hidden={pestana !== "encuentros"}
          >
            <h3 className="rh-serif rh-sub-t">
              {z.encuentrosT} · {ciudadTxt}
            </h3>
            <p className="rh-mini-t">{z.encuentrosNota}</p>
            <ul className="rh-enc-g">
              {z.encuentrosTipos.map(([titulo, descripcion]) => (
                <li key={titulo}>
                  <b className="rh-serif">{titulo}</b>
                  <span>{descripcion}</span>
                </li>
              ))}
            </ul>
            <a className="rh-btn rh-btn-sm rh-btn-oro rh-enc-cta" href="#lista">
              {z.explorar}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
