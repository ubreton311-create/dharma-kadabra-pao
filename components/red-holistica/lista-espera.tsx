"use client";

/**
 * Lista de espera · isla cliente.
 *
 * No cobra, no manda correos y no promete lo que no pasó: el mensaje de éxito
 * solo aparece cuando `POST /api/waitlist` respondió 2xx con `ok: true`. Si la
 * base de datos no está configurada (vista previa), el servidor responde
 * `almacenamiento: "temporal"` y aquí se dice exactamente eso.
 *
 * Accesibilidad: campos con etiqueta, error en `role="alert"`, éxito en
 * `role="status"` + `aria-live`, y el botón se bloquea mientras envía para que
 * un doble clic no duplique el registro.
 */
import { useState, type FormEvent } from "react";
import {
  ciudadesBase,
  config,
  copy,
  ORDEN_INTENCIONES,
  type Intencion,
  type Registro,
} from "./landing-data";
import { Check } from "./simbolos";

type Estado = "idle" | "enviando" | "ok" | "duplicado" | "temporal" | "error";

export function ListaEspera({ endpoint = config.endpointWaitlist }: { endpoint?: string }) {
  const e = copy.espera;
  const [estado, setEstado] = useState<Estado>("idle");
  const [otra, setOtra] = useState(false);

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
      setOtra(false);
      return;
    }

    const ciudadOtra = String(datos.get("ciudad_otra") ?? "").trim();
    const registro: Registro = {
      nombre: String(datos.get("nombre") ?? "").trim(),
      correo: String(datos.get("correo") ?? "").trim(),
      ciudad: (otra ? ciudadOtra : String(datos.get("ciudad") ?? "")).trim(),
      intencion: String(datos.get("intencion") ?? "") as Intencion | "",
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
      form.reset();
      setOtra(false);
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
          onSubmit={enviar}
          data-rv
          style={{ ["--d" as string]: "120ms" }}
          noValidate={false}
        >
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
              {ciudadesBase.map((ciudad) => (
                <option key={ciudad.id} value={ciudad.nombre}>
                  {ciudad.nombre} · {ciudad.pais}
                </option>
              ))}
              <option value="__otra">{e.campos.otra}</option>
            </select>
          </label>

          {otra && (
            <label>
              {e.campos.otraCampo}
              <input name="ciudad_otra" required maxLength={80} autoFocus />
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
