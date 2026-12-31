"use client";

/**
 * Match holístico REAL · mazo swipeable conectado a la base (PR 3).
 *
 * Ya no depende de los perfiles de ejemplo estáticos: consume `/api/holistica/match/perfiles`
 * (perfiles `isDiscoverable`, sin datos privados) y solo completa con cuatro
 * semillas de código «Ejemplo / Semilla» cuando faltan reales. Filtros por las
 * cuatro intenciones y por ciudad. «Me interesa»/«Intención especial» guarda
 * un `MatchInterest` PRIVADO; «Pasar» guarda DECLINED para no repetir; solo
 * `MUTUAL` muestra «Match consciente» con enlace al círculo/experiencia de su
 * ciudad. El formulario crea/edita el perfil propio con visibilidad opt-in.
 *
 * Tres caminos para decidir, como antes: arrastre con puntero (> 90 px),
 * botones accesibles y teclado (← pasar · → me interesa · ↑ especial).
 * `prefers-reduced-motion` respetado; sin base, degradación honesta.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  claveConteo,
  ciudadesBase,
  copy,
  ORDEN_INTENCIONES,
  type Intencion,
} from "./landing-data";
import { useSeleccion } from "./seleccion";
import { Flecha, GlifoIntencion } from "./simbolos";
import type { PerfilMatch, MutuoMatch } from "../../lib/holistica/match";
import type { MazoMatch } from "../../lib/holistica/match-servidor";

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

/** Estado honesto de la ciudad: «En formación · N interesadas» o «Sé de las primeras en X». */
function etiquetaCiudad(perfil: PerfilMatch, conteos?: Record<string, number>): string {
  const c = ciudadesBase.find((x) => x.nombre === perfil.city);
  const total = conteos?.[claveConteo(perfil.city, perfil.country)] ?? conteos?.[claveConteo(perfil.city, "")];
  if (total && total > 0) {
    return copy.mapa.enFormacionConteo.replace("{n}", total.toLocaleString("es-MX"));
  }
  if (c?.anfitriona) return copy.mapa.anfitriona;
  return copy.mapa.seDeLasPrimeras.replace("{ciudad}", perfil.city || "tu ciudad");
}

/** Compatibilidad ilustrativa SOLO en semillas; nunca se presenta como cálculo real. */
function Compatibilidad({ compat }: { compat: NonNullable<PerfilMatch["compat"]> }) {
  const c = copy.como;
  return (
    <div className="rh-compat" role="group" aria-label={`${c.compat} · ${c.compatNota}`}>
      <p className="rh-compat-tit">
        {c.compat} <span>· {c.compatNota}</span>
      </p>
      <ul>
        {c.dims.map(([clave, etiqueta]) => {
          const nivel = compat[clave as keyof typeof compat];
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

type Formulario = {
  displayName: string;
  ageRange: string;
  city: string;
  stateRegion: string;
  country: string;
  timezone: string;
  intentions: Intencion[];
  practices: string;
  lifeMoment: string;
  frase: string;
  isDiscoverable: boolean;
  showCity: boolean;
};

const FORMULARIO_VACIO: Formulario = {
  displayName: "", ageRange: "", city: "", stateRegion: "", country: "México", timezone: "",
  intentions: [], practices: "", lifeMoment: "", frase: "", isDiscoverable: false, showCity: true,
};

export function MatchDemo({ conteos, mazoInicial }: { conteos?: Record<string, number>; mazoInicial?: MazoMatch }) {
  const router = useRouter();
  const c = copy.como;
  const reduce = useMovimientoReducido();
  const { intencion, elegirIntencion, ciudad: ciudadSeleccion } = useSeleccion();
  const [ciudad, setCiudad] = useState("");
  const [perfiles, setPerfiles] = useState<PerfilMatch[]>(mazoInicial?.perfiles ?? []);
  const [ciudades, setCiudades] = useState<string[]>(mazoInicial?.ciudades ?? []);
  const [datosReales, setDatosReales] = useState(Boolean(mazoInicial?.datosReales));
  const [mutuos, setMutuos] = useState<MutuoMatch[]>(mazoInicial?.mutuos ?? []);
  const [perfilPropio, setPerfilPropio] = useState<PerfilMatch | null>(mazoInicial?.perfilPropio ?? null);
  const [cargando, setCargando] = useState(!mazoInicial);
  const [indice, setIndice] = useState(0);
  const [dx, setDx] = useState(0);
  const [mensaje, setMensaje] = useState("");
  const [especial, setEspecial] = useState(false);
  const [nota, setNota] = useState("");
  const [mutuo, setMutuo] = useState<{ perfil: PerfilMatch; destino: string } | null>(null);
  const [formulario, setFormulario] = useState(false);
  const [form, setForm] = useState<Formulario>(FORMULARIO_VACIO);
  const [guardando, setGuardando] = useState(false);
  const inicio = useRef<number | null>(null);
  const chips = useRef<Array<HTMLButtonElement | null>>([]);

  /* La ciudad elegida en el Hero/Mapa se convierte en filtro inicial. */
  useEffect(() => {
    if (ciudadSeleccion?.nombre) setCiudad(ciudadSeleccion.nombre);
  }, [ciudadSeleccion]);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const respuesta = await fetch(`/api/holistica/match/perfiles?intencion=${intencion}&ciudad=${encodeURIComponent(ciudad)}`, {
        cache: "no-store",
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error ?? "sin lectura");
      setPerfiles(Array.isArray(datos.perfiles) ? datos.perfiles : []);
      setCiudades(Array.isArray(datos.ciudades) ? datos.ciudades : []);
      setDatosReales(Boolean(datos.datosReales));
      setMutuos(Array.isArray(datos.mutuos) ? datos.mutuos : []);
      setPerfilPropio(datos.perfilPropio ?? null);
      setMensaje(datos.aviso ?? "");
    } catch {
      setPerfiles([]);
      setDatosReales(false);
      setMensaje("Ahora mismo no pudimos leer el mazo. Inténtalo de nuevo en unos minutos.");
    } finally {
      setCargando(false);
      setIndice(0);
      setDx(0);
      setMutuo(null);
    }
  }, [intencion, ciudad]);

  useEffect(() => {
    /* Con datos del servidor la primera lectura se refresca en silencio. */
    void cargar(Boolean(mazoInicial));
  }, [cargar, mazoInicial]);

  /* Cargar el perfil propio en el formulario cuando exista. */
  useEffect(() => {
    if (!perfilPropio) return;
    setForm({
      displayName: perfilPropio.displayName,
      ageRange: perfilPropio.ageRange ?? "",
      city: perfilPropio.city,
      stateRegion: perfilPropio.stateRegion,
      country: perfilPropio.country,
      timezone: perfilPropio.timezone,
      intentions: perfilPropio.intentions,
      practices: perfilPropio.practices.join(", "),
      lifeMoment: perfilPropio.lifeMoment,
      frase: perfilPropio.frase,
      isDiscoverable: true,
      showCity: perfilPropio.showCity,
    });
  }, [perfilPropio]);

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
    async (interes: boolean, texto?: string) => {
      if (!actual || guardando) return;
      const accion = interes ? "interes" : "pasar";
      setDx(0);
      setEspecial(false);
      const notaActual = nota;
      setNota("");
      setGuardando(true);
      try {
        const respuesta = await fetch("/api/holistica/match/intereses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ toProfileId: actual.id, intention: intencion, accion, nota: notaActual }),
        });
        const datos = await respuesta.json();
        if (respuesta.status === 401) {
          setMensaje("Inicia sesión en /mi-cuenta para guardar tu intención. Mientras tanto puedes explorar los ejemplos.");
        } else if (!respuesta.ok) {
          setMensaje(datos.error ?? "No pudimos guardar tu intención.");
        } else if (datos.estado === "MUTUAL") {
          setMutuo({ perfil: actual, destino: `/red-holistica?ciudad=${encodeURIComponent(actual.city)}#casas` });
          setMensaje("Match consciente: ambas personas declararon la misma intención.");
        } else {
          setMutuo(null);
          setMensaje(texto ?? datos.mensaje ?? (interes ? c.avisoInteres : c.avisoPasar));
        }
      } catch {
        setMensaje("No pudimos guardar tu intención. Inténtalo en unos minutos.");
      } finally {
        setGuardando(false);
      }
      setIndice((valor) => valor + 1);
    },
    [actual, guardando, nota, intencion, c.avisoInteres, c.avisoPasar],
  );

  const reiniciar = useCallback(() => {
    setIndice(0);
    setMensaje("");
    setDx(0);
    setEspecial(false);
    setNota("");
    setMutuo(null);
  }, []);

  async function guardarPerfil(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setGuardando(true);
    try {
      const respuesta = await fetch("/api/holistica/match/perfil", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: form.displayName,
          ageRange: form.ageRange,
          city: form.city,
          stateRegion: form.stateRegion,
          country: form.country,
          timezone: form.timezone,
          intentions: form.intentions,
          practices: form.practices.split(",").map((x) => x.trim()).filter(Boolean),
          lifeMoment: form.lifeMoment,
          frase: form.frase,
          isDiscoverable: form.isDiscoverable,
          showCity: form.showCity,
        }),
      });
      const datos = await respuesta.json();
      setMensaje(
        respuesta.status === 401
          ? "Inicia sesión en /mi-cuenta para publicar tu perfil holístico."
          : datos.mensaje ?? datos.error ?? "No pudimos guardar tu perfil.",
      );
      if (respuesta.ok) {
        setFormulario(false);
        await cargar();
      }
    } catch {
      setMensaje("No pudimos guardar tu perfil. Inténtalo en unos minutos.");
    } finally {
      setGuardando(false);
    }
  }

  function alternarIntencion(valor: Intencion) {
    setForm((previo) => ({
      ...previo,
      intentions: previo.intentions.includes(valor)
        ? previo.intentions.filter((x) => x !== valor)
        : [...previo.intentions, valor],
    }));
  }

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
      void avanzar(false);
    } else if (evento.key === "ArrowRight") {
      evento.preventDefault();
      void avanzar(true);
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
    if (Math.abs(desplazamiento) > UMBRAL) void avanzar(desplazamiento > 0);
    else setDx(0);
  };

  /** El match consciente lleva a la pestaña de círculos de la comunidad. */
  /** PR 4: abre la conversación solo si el servidor confirma el MUTUAL. */
  async function enviarMensaje(perfilId: string, intention: string) {
    setMensaje("Abriendo tu conversación consciente…");
    try {
      const respuesta = await fetch("/api/holistica/match/conversaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toProfileId: perfilId, intention }),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; conversacionId?: string; error?: string };
      if (respuesta.status === 401) {
        router.push("/mi-cuenta?callbackUrl=%2Fmi-cuenta%2Fconversaciones");
        return;
      }
      if (!respuesta.ok || !datos.ok || !datos.conversacionId) {
        throw new Error(datos.error ?? "No pudimos abrir la conversación.");
      }
      router.push(`/mi-cuenta/conversaciones?c=${encodeURIComponent(datos.conversacionId)}`);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No pudimos abrir la conversación.");
    }
  }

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
      {/* Ancla corta para los accesos «Ir al Match holístico» (#match). */}
      <span id="match" className="block h-0 scroll-mt-[92px]" aria-hidden="true" />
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
            <small>
              {datosReales
                ? "Perfiles reales con visibilidad autorizada. Las semillas se etiquetan «Ejemplo / Semilla»."
                : c.demoNota}
            </small>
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

          <div className="rh-match-filtros" role="group" aria-label="Filtros del mazo">
            <label htmlFor="rh-match-ciudad">Ciudad</label>
            <select
              id="rh-match-ciudad"
              value={ciudad}
              onChange={(evento) => setCiudad(evento.currentTarget.value)}
            >
              <option value="">Todas las ciudades</option>
              {ciudades.map((nombre) => (
                <option key={nombre} value={nombre}>{nombre}</option>
              ))}
            </select>
            <button
              type="button"
              className="rh-btn rh-btn-sm rh-btn-linea"
              aria-expanded={formulario}
              onClick={() => setFormulario((v) => !v)}
            >
              {perfilPropio ? "Editar mi perfil" : "Crear mi perfil"}
            </button>
          </div>

          {formulario && (
            <form className="rh-match-form" onSubmit={guardarPerfil}>
              <p className="rh-mini-t">
                Tu perfil es privado hasta que actives la visibilidad (opt-in). No compartimos correo ni contacto.
              </p>
              <div className="rh-match-form-campos">
                <label>
                  Nombre público
                  <input required minLength={2} maxLength={60} value={form.displayName}
                    onChange={(e) => setForm({ ...form, displayName: e.currentTarget.value })} />
                </label>
                <label>
                  Rango de edad (opcional)
                  <input maxLength={20} value={form.ageRange}
                    onChange={(e) => setForm({ ...form, ageRange: e.currentTarget.value })} />
                </label>
                <label>
                  Ciudad
                  <input required minLength={2} maxLength={80} value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.currentTarget.value })} />
                </label>
                <label>
                  Estado / región
                  <input maxLength={60} value={form.stateRegion}
                    onChange={(e) => setForm({ ...form, stateRegion: e.currentTarget.value })} />
                </label>
                <label>
                  País
                  <input maxLength={60} value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.currentTarget.value })} />
                </label>
                <label>
                  Zona horaria IANA
                  <input maxLength={64} placeholder="America/Tijuana" value={form.timezone}
                    onChange={(e) => setForm({ ...form, timezone: e.currentTarget.value })} />
                </label>
                <label>
                  Momento de vida
                  <input maxLength={120} value={form.lifeMoment}
                    onChange={(e) => setForm({ ...form, lifeMoment: e.currentTarget.value })} />
                </label>
                <label>
                  Prácticas (separadas por coma)
                  <input maxLength={300} value={form.practices}
                    onChange={(e) => setForm({ ...form, practices: e.currentTarget.value })} />
                </label>
                <label className="rh-match-form-ancho">
                  Una frase tuya
                  <input maxLength={200} value={form.frase}
                    onChange={(e) => setForm({ ...form, frase: e.currentTarget.value })} />
                </label>
              </div>
              <fieldset className="rh-match-form-ints">
                <legend>Intenciones</legend>
                {ORDEN_INTENCIONES.map((valor) => (
                  <label key={valor}>
                    <input type="checkbox" checked={form.intentions.includes(valor)}
                      onChange={() => alternarIntencion(valor)} />
                    {copy.intenciones[valor].t}
                  </label>
                ))}
              </fieldset>
              <div className="rh-match-form-optin">
                <label>
                  <input type="checkbox" checked={form.isDiscoverable}
                    onChange={(e) => setForm({ ...form, isDiscoverable: e.currentTarget.checked })} />
                  Quiero aparecer en el mazo (visibilidad opt-in)
                </label>
                <label>
                  <input type="checkbox" checked={form.showCity}
                    onChange={(e) => setForm({ ...form, showCity: e.currentTarget.checked })} />
                  Mostrar mi ciudad
                </label>
              </div>
              <button type="submit" className="rh-btn rh-btn-sm" disabled={guardando}>
                {guardando ? "Guardando…" : "Guardar perfil"}
              </button>
            </form>
          )}

          {mutuos.length > 0 && (
            <div className="rh-match-mutuos-wrap" role="status" aria-live="polite">
              <ul className="rh-match-mutuos">
                {mutuos.map((m) => (
                  <li key={`${m.perfilId}-${m.intention}`}>
                    <b className="rh-serif">Match consciente · {m.displayName}</b>
                    <span>{m.ciudad || "Ciudad no compartida"} · {copy.intenciones[m.intention as Intencion]?.t ?? m.intention}</span>
                    <button
                      type="button"
                      className="rh-enlace"
                      onClick={() => void enviarMensaje(m.perfilId, m.intention)}
                    >
                      Enviar mensaje <Flecha />
                    </button>
                    <a className="rh-enlace" href={m.destino}>Ver círculo / experiencia de su ciudad <Flecha /></a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div
            className="rh-telefono"
            tabIndex={0}
            role="group"
            aria-label={`${c.demoTitulo}. ${c.teclado}`}
            onKeyDown={teclaMazo}
          >
            <div className={`rh-pila rh-pila-${intencion}`}>
              {cargando ? (
                <div className="rh-fin" role="status"><p className="rh-serif">Leyendo perfiles reales…</p></div>
              ) : fin && !mutuo ? (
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
                      key={`${intencion}-${perfil.id}`}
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
                          {perfil.displayName.slice(0, 1)}
                        </span>
                        <i className="rh-perfil-glifo" aria-hidden="true">
                          <GlifoIntencion intencion={intencion} size={18} />
                        </i>
                      </div>
                      <div className="rh-perfil-cuerpo">
                        <h4 className="rh-serif">{perfil.displayName}</h4>
                        {perfil.isDemo && (
                          <p className="rh-perfil-semilla">Ejemplo / Semilla</p>
                        )}
                        <p className="rh-perfil-ciudad">
                          {perfil.city || "Ciudad no compartida"}
                          {perfil.country ? `, ${perfil.country}` : ""} · {perfil.lifeMoment || "Momento por compartir"}
                        </p>
                        <p className="rh-perfil-int">{copy.intenciones[intencion].t}</p>
                        <ul className="rh-perfil-practicas">
                          {perfil.practices.map((practica) => (
                            <li key={practica}>{practica}</li>
                          ))}
                        </ul>
                        {perfil.frase && <p className="rh-perfil-frase rh-cormo">“{perfil.frase}”</p>}
                        {perfil.isDemo && perfil.compat && <Compatibilidad compat={perfil.compat} />}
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
                    <span className="rh-serif">{mutuo.perfil.displayName.slice(0, 1)}</span>
                  </div>
                  <h4 className="rh-serif">
                    {c.mutuoT} · Match consciente · {mutuo.perfil.displayName}
                  </h4>
                  <p>{c.mutuoP}</p>
                  <div className="rh-botones rh-botones-mutuo">
                    <button type="button" className="rh-btn rh-btn-sm" onClick={irACirculos}>
                      {c.mutuoCta}
                    </button>
                    <button
                      type="button"
                      className="rh-btn rh-btn-sm rh-btn-linea"
                      onClick={() => void enviarMensaje(mutuo.perfil.id, intencion)}
                    >
                      Enviar mensaje
                    </button>
                    <a className="rh-btn rh-btn-sm rh-btn-linea" href={mutuo.destino}>
                      Ver experiencias de su ciudad
                    </a>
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

            {!cargando && !fin && !mutuo && (
              <>
                {especial && (
                  <form
                    className="rh-especial"
                    onSubmit={(evento) => {
                      evento.preventDefault();
                      void avanzar(true, c.especialOk);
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
                    <button className="rh-btn rh-btn-sm" type="submit" disabled={guardando}>
                      {c.especialCta}
                    </button>
                  </form>
                )}
                <div className="rh-botones">
                  <button
                    type="button"
                    className="rh-btn rh-btn-linea"
                    aria-label={`${c.pasar} a ${actual?.displayName ?? ""}`}
                    onClick={() => void avanzar(false)}
                    disabled={guardando}
                  >
                    {c.pasar}
                  </button>
                  <button
                    type="button"
                    className="rh-btn rh-btn-linea rh-btn-esp"
                    aria-label={`${c.especial} para ${actual?.displayName ?? ""}`}
                    aria-expanded={especial}
                    onClick={() => setEspecial((v) => !v)}
                  >
                    <span aria-hidden="true">✦</span> {c.especial}
                  </button>
                  <button
                    type="button"
                    className="rh-btn"
                    aria-label={`${c.interes} en ${actual?.displayName ?? ""}`}
                    onClick={() => void avanzar(true)}
                    disabled={guardando}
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
