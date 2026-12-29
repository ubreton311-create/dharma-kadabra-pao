"use client";

/**
 * Lista de espera · isla cliente.
 *
 * No cobra, no manda correos y no promete lo que no pasó: el mensaje de éxito
 * solo aparece cuando `POST /api/waitlist` respondió 2xx con `ok: true`. Si la
 * base de datos no está configurada (vista previa), el servidor responde
 * `almacenamiento: "temporal"` y aquí se dice exactamente eso.
 *
 * Precarga: la ciudad (y, si la persona tocó el selector, la intención) llegan
 * desde el Hero. La ciudad escrita a mano entra por «Otra ciudad» y viaja con
 * estado, país y zona horaria cuando la persona los completó en el mapa.
 *
 * Accesibilidad: campos con etiqueta, error en `role="alert"`, éxito en
 * `role="status"` + `aria-live`, y el botón se bloquea mientras envía para que
 * un doble clic no duplique el registro.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ciudadesBase,
  config,
  copy,
  normalizar,
  ORDEN_INTENCIONES,
  regiones,
  type Intencion,
  type Registro,
} from "./landing-data";
import { useSeleccion } from "./seleccion";
import { Check } from "./simbolos";

type Estado = "idle" | "enviando" | "ok" | "duplicado" | "temporal" | "error";

export function ListaEspera({ endpoint = config.endpointWaitlist }: { endpoint?: string }) {
  const e = copy.espera;
  const { ciudad: elegida, intencion: intencionElegida, intencionTocada } = useSeleccion();
  const [estado, setEstado] = useState<Estado>("idle");
  const [otra, setOtra] = useState(false);
  const [otraTexto, setOtraTexto] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const enviando = estado === "enviando";

  /* La intención solo se precarga si la persona la eligió: el valor por defecto
     del hero es una muestra visual, no una decisión suya. */
  useEffect(() => {
    if (!intencionTocada) return;
    const select = formRef.current?.elements.namedItem("intencion") as HTMLSelectElement | null;
    if (select) select.value = intencionElegida;
  }, [intencionElegida, intencionTocada]);

  /* La ciudad del hero sí se precarga siempre: es explícita. */
  useEffect(() => {
    if (!elegida) return;
    if (elegida.conocida) {
      setOtra(false);
      const select = formRef.current?.elements.namedItem("ciudad") as HTMLSelectElement | null;
      if (select) select.value = elegida.nombre;
    } else {
      setOtra(true);
      setOtraTexto(elegida.nombre);
    }
  }, [elegida]);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;

    const form = evento.currentTarget;
    const datos = new FormData(form);

    // Honeypot: si un bot lo rellena, no se envía nada y tampoco se le avisa.
    if (String(datos.get("web") ?? "").trim() !== "") {
      setEstado("ok");
      form.reset();
      setOtra(false);
      return;
    }

    const ciudadFinal = (otra ? otraTexto : String(datos.get("ciudad") ?? "")).trim();
    const mismaCiudad = Boolean(elegida) && normalizar(elegida?.nombre ?? "") === normalizar(ciudadFinal);
    const registro: Registro = {
      nombre: String(datos.get("nombre") ?? "").trim(),
      correo: String(datos.get("correo") ?? "").trim(),
      ciudad: ciudadFinal,
      intencion: String(datos.get("intencion") ?? "") as Intencion | "",
      origen: "red-holistica",
      ...(mismaCiudad && elegida
        ? { estado: elegida.estado, pais: elegida.pais, zona: elegida.zona }
        : {}),
    };

    setEstado("enviando");
    try {
      const respuesta = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...registro, consentimiento: datos.get("consentimiento") != null, web: "" }),
      });

      if (!respuesta.ok) throw new Error(String(respuesta.status));

      const cuerpo = (await respuesta.json().catch(() => null)) as
        | { ok?: boolean; duplicado?: boolean; almacenamiento?: string }
        | null;
      if (!cuerpo?.ok) throw new Error("sin confirmación");

      setEstado(
        cuerpo.duplicado ? "duplicado" : cuerpo.almacenamiento === "temporal" ? "temporal" : "ok",
      );
      form.reset();
      setOtra(false);
      setOtraTexto("");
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
          <h2 id="rh-h-lista" className="rh-serif rh-h2">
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
          ref={formRef}
          onSubmit={enviar}
          data-rv
          style={{ ["--d" as string]: "120ms" }}
          noValidate={false}
        >
          {elegida && (
            <p className="rh-precarga">
              <Check />
              <span>
                {e.precarga} <b>{elegida.nombre}</b>
                <small>{e.precargaNota}</small>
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
            <select
              name="ciudad"
              required={!otra}
              defaultValue=""
              disabled={otra}
              onChange={(evento) => setOtra(evento.currentTarget.value === "__otra")}
            >
              <option value="" disabled>
                {e.campos.elige}
              </option>
              {regiones.map((region) => (
                <optgroup key={region.id} label={region.nombre}>
                  {ciudadesBase
                    .filter((ciudad) => ciudad.region === region.id)
                    .map((ciudad) => (
                      <option key={ciudad.id} value={ciudad.nombre}>
                        {ciudad.nombre} · {ciudad.pais}
                      </option>
                    ))}
                </optgroup>
              ))}
              <option value="__otra">{e.campos.otra}</option>
            </select>
          </label>

          {otra && (
            <label>
              {e.campos.otraCampo}
              <input
                name="ciudad_otra"
                required
                maxLength={80}
                autoFocus
                value={otraTexto}
                onChange={(evento) => setOtraTexto(evento.currentTarget.value)}
              />
            </label>
          )}

          <label>
            {e.campos.intencion}
            <select name="intencion" required defaultValue="">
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
