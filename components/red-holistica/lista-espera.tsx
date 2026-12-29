"use client";

/**
 * Lista de espera · isla cliente.
 *
 * No cobra, no manda correos y no promete lo que no pasó: el mensaje de éxito
 * solo aparece cuando `POST /api/waitlist` respondió 2xx con `ok: true`. Si la
 * base de datos no está configurada (vista previa), el servidor responde
 * `almacenamiento: "temporal"` y aquí se dice exactamente eso.
 *
 * Ciudad mundial: la visitante puede escribir **cualquier** ciudad —con su
 * estado/región, país y zona horaria IANA—; el Hero y el mapa precargan estos
 * campos (URL `?ciudad=…`, evento en vivo o sesión de la pestaña) y el aviso
 * «Desde tu búsqueda» lo muestra sin aplicar nada a escondidas.
 *
 * Accesibilidad: campos con etiqueta, error en `role="alert"`, éxito en
 * `role="status"` + `aria-live`, y el botón se bloquea mientras envía para que
 * un doble clic no duplique el registro.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  anunciarIntencion,
  ciudadesCatalogo,
  config,
  copy,
  EVENTO_CIUDAD,
  EVENTO_INTENCION,
  leerCiudadDesdeUrl,
  leerCiudadVisitadaGuardada,
  ORDEN_INTENCIONES,
  resolverCiudadTexto,
  type CiudadVisitada,
  type Intencion,
  type Registro,
} from "./landing-data";
import { Check, Ubicacion } from "./simbolos";

type Estado = "idle" | "enviando" | "ok" | "duplicado" | "temporal" | "error";

const PAISES_SUGERIDOS = Array.from(new Set(ciudadesCatalogo.map((c) => c.pais)));

const ZONAS_BASE = Array.from(
  new Set(ciudadesCatalogo.map((c) => c.zonaHoraria).filter(Boolean) as string[]),
).concat(["America/Mexico_City", "America/Tijuana", "America/Merida", "America/Santiago"]);

export function ListaEspera({ endpoint = config.endpointWaitlist }: { endpoint?: string }) {
  const e = copy.espera;
  const [estado, setEstado] = useState<Estado>("idle");
  const [ciudad, setCiudad] = useState("");
  const [estadoRegion, setEstadoRegion] = useState("");
  const [pais, setPais] = useState("");
  const [zonaHoraria, setZonaHoraria] = useState("");
  const [intencion, setIntencion] = useState<Intencion | "">("");
  const [desdeBusqueda, setDesdeBusqueda] = useState<CiudadVisitada | null>(null);

  const zonasSugeridas = useMemo<string[]>(() => {
    try {
      const soportadas = (
        Intl as unknown as { supportedValuesOf?: (clave: string) => string[] }
      ).supportedValuesOf?.("timeZone");
      if (soportadas?.length) return soportadas;
    } catch {
      /* navegadores sin la API: quedan las zonas del catálogo */
    }
    return ZONAS_BASE;
  }, []);

  const aplicarVisitada = (visitada: CiudadVisitada) => {
    setCiudad(visitada.nombre);
    setEstadoRegion(visitada.estadoRegion);
    setPais(visitada.pais);
    setZonaHoraria(visitada.zonaHoraria);
    setDesdeBusqueda(visitada);
  };

  /* Precarga: enlace compartido (`?ciudad=…`) o sesión del Hero; luego eventos. */
  useEffect(() => {
    const { visitada, intencion: intencionUrl } = leerCiudadDesdeUrl();
    const inicial = visitada ?? leerCiudadVisitadaGuardada();
    if (inicial) aplicarVisitada(inicial);
    if (intencionUrl) setIntencion(intencionUrl);

    const alCambiarCiudad = (evento: Event) => {
      const detalle = (evento as CustomEvent<CiudadVisitada>).detail;
      if (detalle?.nombre) aplicarVisitada(detalle);
    };
    const alCambiarIntencion = (evento: Event) => {
      const detalle = (evento as CustomEvent<Intencion>).detail;
      if (detalle) setIntencion(detalle);
    };
    window.addEventListener(EVENTO_CIUDAD, alCambiarCiudad);
    window.addEventListener(EVENTO_INTENCION, alCambiarIntencion);
    return () => {
      window.removeEventListener(EVENTO_CIUDAD, alCambiarCiudad);
      window.removeEventListener(EVENTO_INTENCION, alCambiarIntencion);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enviando = estado === "enviando";

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;

    const form = evento.currentTarget;
    const datos = new FormData(form);

    // Honeypot: si un bot lo rellena, no se envía nada y tampoco se le avisa.
    if (String(datos.get("web") ?? "").trim() !== "") {
      setEstado("ok");
      form.reset();
      setCiudad(""); setEstadoRegion(""); setPais(""); setZonaHoraria(""); setIntencion("");
      return;
    }

    // Si escribió «Rosarito, México» se normaliza al nombre canónico del catálogo.
    const resuelta = resolverCiudadTexto(ciudad, ciudadesCatalogo, zonaHoraria || undefined);
    const registro: Registro = {
      nombre: String(datos.get("nombre") ?? "").trim(),
      correo: String(datos.get("correo") ?? "").trim(),
      ciudad: resuelta.enCatalogo ? resuelta.nombre : ciudad.trim(),
      estadoRegion: (estadoRegion || resuelta.estadoRegion).trim(),
      pais: (pais || resuelta.pais).trim(),
      zonaHoraria: (zonaHoraria || resuelta.zonaHoraria).trim(),
      intencion,
      origen: "red-holistica",
    };

    setEstado("enviando");
    try {
      const respuesta = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...registro, web: "" }),
      });

      if (!respuesta.ok) throw new Error(String(respuesta.status));

      const cuerpo = (await respuesta.json().catch(() => null)) as
        | { ok?: boolean; duplicado?: boolean; almacenamiento?: string }
        | null;
      if (!cuerpo?.ok) throw new Error("sin confirmación");

      setEstado(
        cuerpo.duplicado ? "duplicado" : cuerpo.almacenamiento === "temporal" ? "temporal" : "ok",
      );
      if (intencion) anunciarIntencion(intencion);
      form.reset();
      setCiudad(""); setEstadoRegion(""); setPais(""); setZonaHoraria(""); setIntencion("");
      setDesdeBusqueda(null);
    } catch {
      setEstado("error");
    }
  }

  return (
    <section id="lista" className="rh-sec rh-crema" aria-labelledby="rh-h-lista">
      <div className="rh-cont rh-dos rh-dos-acceso">
        <div data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {e.ceja}
          </p>
          <h2 id="rh-h-lista" className="rh-serif rh-h2" tabIndex={-1}>
            {e.h2}
          </h2>

          <article className="rh-acceso">
            <h3 className="rh-serif">{e.tarjeta.t}</h3>
            <p>{e.tarjeta.p}</p>
            <ul>
              {e.tarjeta.incluye.map((item) => (
                <li key={item}>
                  <Check />
                  {item}
                </li>
              ))}
            </ul>
          </article>
        </div>

        <form
          className="rh-form"
          onSubmit={enviar}
          data-rv
          style={{ ["--d" as string]: "120ms" }}
        >
          {desdeBusqueda && (
            <p className="rh-desde-busqueda" role="status" aria-live="polite">
              <Ubicacion size={15} />
              <span>
                {e.desdeBusqueda}{" "}
                <b>
                  {desdeBusqueda.nombre}
                  {desdeBusqueda.pais ? ` · ${desdeBusqueda.pais}` : ""}
                  {desdeBusqueda.zonaHoraria ? ` (${desdeBusqueda.zonaHoraria})` : ""}
                </b>
              </span>
            </p>
          )}

          <label>
            {e.campos.nombre}
            <input name="nombre" required autoComplete="given-name" minLength={2} maxLength={80} />
          </label>

          <label>
            {e.campos.correo}
            <input name="correo" type="email" required autoComplete="email" maxLength={120} />
          </label>

          <label>
            {e.campos.ciudad}
            <input
              name="ciudad"
              required
              value={ciudad}
              onChange={(evento) => setCiudad(evento.target.value)}
              list="rh-lista-ciudades-sugeridas"
              autoComplete="off"
              aria-describedby="rh-lista-ciudad-ayuda"
              maxLength={80}
              placeholder={copy.hero.ciudadPlaceholder}
            />
            <datalist id="rh-lista-ciudades-sugeridas">
              {ciudadesCatalogo.map((c) => (
                <option key={c.id} value={`${c.nombre}, ${c.pais}`}>
                  {c.nombre} · {c.pais}
                </option>
              ))}
            </datalist>
            <small className="rh-form-ayuda" id="rh-lista-ciudad-ayuda">
              {e.campos.ciudadAyuda}
            </small>
          </label>

          <div className="rh-form-fila">
            <label>
              {e.campos.estadoRegion}
              <input
                name="estadoRegion"
                value={estadoRegion}
                onChange={(evento) => setEstadoRegion(evento.target.value)}
                autoComplete="address-level1"
                maxLength={80}
                placeholder="Ej. Baja California"
              />
            </label>
            <label>
              {e.campos.pais}
              <input
                name="pais"
                value={pais}
                onChange={(evento) => setPais(evento.target.value)}
                list="rh-lista-paises-sugeridos"
                autoComplete="country-name"
                maxLength={80}
                placeholder="Ej. México"
              />
              <datalist id="rh-lista-paises-sugeridos">
                {PAISES_SUGERIDOS.map((nombrePais) => (
                  <option key={nombrePais} value={nombrePais} />
                ))}
              </datalist>
            </label>
          </div>

          <label>
            {e.campos.zonaHoraria}
            <input
              name="zonaHoraria"
              value={zonaHoraria}
              onChange={(evento) => setZonaHoraria(evento.target.value)}
              list="rh-lista-zonas-sugeridas"
              autoComplete="off"
              maxLength={60}
              placeholder="America/Tijuana"
              aria-describedby="rh-lista-zona-ayuda"
            />
            <datalist id="rh-lista-zonas-sugeridas">
              {zonasSugeridas.map((zona) => (
                <option key={zona} value={zona} />
              ))}
            </datalist>
            <small className="rh-form-ayuda" id="rh-lista-zona-ayuda">
              {e.campos.zonaAyuda}
            </small>
          </label>

          <label>
            {e.campos.intencion}
            <select
              name="intencion"
              required
              value={intencion}
              onChange={(evento) => setIntencion(evento.target.value as Intencion | "")}
            >
              <option value="" disabled>
                {e.campos.elige}
              </option>
              {ORDEN_INTENCIONES.map((valor) => (
                <option key={valor} value={valor}>
                  {copy.intenciones[valor].t}
                </option>
              ))}
            </select>
          </label>

          <input
            className="rh-hp"
            name="web"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            defaultValue=""
          />

          <label className="rh-check">
            <input type="checkbox" required name="consentimiento" />
            <span>{e.consentimiento}</span>
          </label>

          <p className="rh-priv-txt">
            {e.priv} <a href={config.hrefPrivacidad}>{e.aviso}</a>
          </p>

          <button className="rh-btn rh-btn-oscuro" type="submit" disabled={enviando}>
            {enviando ? e.enviando : e.cta}
          </button>

          <div className="rh-estado-cont">
            {estado === "ok" && (
              <p className="rh-estado" role="status" aria-live="polite">
                {e.ok}
              </p>
            )}
            {estado === "duplicado" && (
              <p className="rh-estado" role="status" aria-live="polite">
                {e.okDuplicado}
              </p>
            )}
            {estado === "temporal" && (
              <p className="rh-estado" role="status" aria-live="polite">
                {e.okTemporal}
              </p>
            )}
            {estado === "error" && (
              <p className="rh-estado is-err" role="alert">
                {e.err}
              </p>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
