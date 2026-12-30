"use client";

/**
 * Experiencias y Casas Holísticas · sección del hub `/red-holistica`.
 *
 * Muestra casas y formatos SEMILLA claramente etiquetados («Ejemplo / Semilla»),
 * con anfitriona, ubicación, tipo, cupo, precio MXN, patrón horario en zona
 * IANA y CTA «Quiero asistir / Apartar lugar». El CTA abre un diálogo de
 * **solicitud manual de interés** (sin cobro ni Stripe) que persiste en
 * `CommunityWaitlist` vía `/api/holistica/solicitudes`, con estados honestos.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { casasSemilla, copyEcosistema, precioMXN, type CasaSemilla, type TipoExperiencia } from "./ecosistema-data";
import { regiones } from "./landing-data";
import { useSeleccion } from "./seleccion";
import { Flecha } from "./simbolos";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const TIPOS: TipoExperiencia[] = ["Cena de conexión", "Café", "Círculo", "Retiro", "Taller"];

function horarioEjemplo(casa: CasaSemilla): string {
  const { dia, h, mi } = casa.horario;
  return `${DIAS[dia]}s ${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")} · ${casa.zona}`;
}

export function CasasYExperiencias() {
  const c = copyEcosistema.casas;
  const { ciudad } = useSeleccion();
  const [region, setRegion] = useState<string>("todas");
  const [tipo, setTipo] = useState<string>("todos");
  const [seleccionada, setSeleccionada] = useState<CasaSemilla | null>(null);
  const [estado, setEstado] = useState<"idle" | "enviando" | "ok" | "temporal" | "duplicado" | "error">("idle");
  const [mensajeError, setMensajeError] = useState("");
  const primerCampo = useRef<HTMLInputElement>(null);

  /* Cerrar el diálogo con Escape y devolver el foco a la tarjeta origen. */
  useEffect(() => {
    if (!seleccionada) return;
    const anterior = document.activeElement as HTMLElement | null;
    primerCampo.current?.focus();
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setSeleccionada(null);
    };
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      anterior?.focus();
    };
  }, [seleccionada]);

  const visibles = casasSemilla.filter(
    (casa) =>
      (region === "todas" || casa.region === region) &&
      (tipo === "todos" || casa.tipo === tipo),
  );

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!seleccionada) return;
    const form = evento.currentTarget;
    const fd = new FormData(form);
    if (String(fd.get("web") || "")) return;
    setEstado("enviando");
    setMensajeError("");
    try {
      const respuesta = await fetch("/api/holistica/solicitudes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: "reserva",
          nombre: String(fd.get("nombre") || "").trim(),
          correo: String(fd.get("correo") || "").trim(),
          ciudad: seleccionada.ciudad,
          estado: seleccionada.estadoRegion,
          pais: seleccionada.pais,
          zona: seleccionada.zona,
          casaId: seleccionada.id,
          experienciaTitulo: seleccionada.titulo,
          precioMXN: seleccionada.precioMXN,
          cupoMax: seleccionada.cupoMax,
          comentario: String(fd.get("comentario") || "").trim(),
          consentimiento: fd.get("consentimiento") === "on",
          origen: "red-holistica",
          web: String(fd.get("web") || ""),
        }),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; estado?: string; duplicado?: boolean; error?: string };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? c.formulario.err);
      setEstado(datos.estado === "temporal" ? "temporal" : datos.duplicado ? "duplicado" : "ok");
      form.reset();
    } catch (error) {
      setEstado("error");
      setMensajeError(error instanceof Error ? error.message : c.formulario.err);
    }
  }

  return (
    <section id="casas" className="rh-sec rh-arena" aria-labelledby="rh-h-casas">
      <div className="rh-cont">
        <div className="rh-encab" data-rv>
          <p className="rh-ceja">
            <i aria-hidden="true" />
            {c.ceja}
          </p>
          <h2 id="rh-h-casas" className="rh-serif rh-h2">
            {c.h2}
          </h2>
          <p className="rh-parrafo">{c.sub}</p>
        </div>

        <div className="rh-eco-filtros" data-rv>
          <div className="rh-eco-filtro-grupo" role="group" aria-label={c.filtros.region}>
            <span className="rh-mini-t">{c.filtros.region}</span>
            <div className="rh-chips">
              <button
                type="button"
                className={`rh-chip${region === "todas" ? " is-on" : ""}`}
                aria-pressed={region === "todas"}
                onClick={() => setRegion("todas")}
              >
                {c.filtros.todas}
              </button>
              {regiones.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`rh-chip${region === r.id ? " is-on" : ""}`}
                  aria-pressed={region === r.id}
                  onClick={() => setRegion(r.id)}
                >
                  {r.corto}
                </button>
              ))}
            </div>
          </div>
          <div className="rh-eco-filtro-grupo" role="group" aria-label={c.filtros.tipo}>
            <span className="rh-mini-t">{c.filtros.tipo}</span>
            <div className="rh-chips">
              <button
                type="button"
                className={`rh-chip${tipo === "todos" ? " is-on" : ""}`}
                aria-pressed={tipo === "todos"}
                onClick={() => setTipo("todos")}
              >
                {c.filtros.todos}
              </button>
              {TIPOS.map((valor) => (
                <button
                  key={valor}
                  type="button"
                  className={`rh-chip${tipo === valor ? " is-on" : ""}`}
                  aria-pressed={tipo === valor}
                  onClick={() => setTipo(valor)}
                >
                  {valor}
                </button>
              ))}
            </div>
          </div>
        </div>

        {ciudad?.nombre ? (
          <p className="rh-eco-precarga" role="status">
            {c.filtros.region}: <b>{ciudad.nombre}</b> · las casas semilla aparecen por región, no por disponibilidad real.
          </p>
        ) : null}

        {visibles.length === 0 ? (
          <p className="rh-eco-vacio" role="status">{c.sinResultados}</p>
        ) : (
          <ul className="rh-casas">
            {visibles.map((casa, i) => (
              <li key={casa.id} data-rv style={{ ["--d" as string]: `${i * 80}ms` }}>
                <article className="rh-casa">
                  <div className="rh-casa-cab">
                    <span className="rh-tag">{c.semilla}</span>
                    <span className="rh-casa-tipo">{casa.tipo}</span>
                  </div>
                  <p className="rh-casa-lugar">
                    {casa.ciudad}, {casa.estadoRegion} · {casa.pais}
                  </p>
                  <h3 className="rh-serif">{casa.casa}</h3>
                  <p className="rh-casa-anf">Anfitriona: {casa.anfitriona}</p>
                  <p className="rh-casa-tit">{casa.titulo}</p>
                  <p className="rh-casa-desc">{casa.descripcion}</p>

                  <dl className="rh-casa-datos">
                    <div>
                      <dt>{c.campos.cupo}</dt>
                      <dd>{casa.cupoMax} personas</dd>
                    </div>
                    <div>
                      <dt>{c.campos.precio}</dt>
                      <dd className="rh-serif">{precioMXN(casa.precioMXN)}</dd>
                    </div>
                    {casa.extraMXN != null ? (
                      <div>
                        <dt>{c.campos.extra}</dt>
                        <dd>
                          {casa.extraEtiqueta ?? "Extra"} · {precioMXN(casa.extraMXN)}
                        </dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{c.campos.horario}</dt>
                      <dd>{horarioEjemplo(casa)}</dd>
                    </div>
                  </dl>

                  <p className="rh-casa-fecha">
                    <span aria-hidden="true" />
                    {c.porConfirmar} · {c.semilla}
                  </p>

                  <button type="button" className="rh-btn rh-btn-sm rh-btn-oro" onClick={() => { setSeleccionada(casa); setEstado("idle"); setMensajeError(""); }}>
                    {c.cta}
                    <Flecha />
                  </button>
                </article>
              </li>
            ))}
          </ul>
        )}

        <p className="rh-eco-nota">{c.notaPrecios}</p>
      </div>

      {seleccionada && (
        <div className="rh-modal-fondo" onClick={() => setSeleccionada(null)}>
          <div
            className="rh-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rh-modal-tit"
            onClick={(evento) => evento.stopPropagation()}
          >
            <button
              type="button"
              className="rh-modal-x"
              aria-label={c.formulario.cerrar}
              onClick={() => setSeleccionada(null)}
            >
              ×
            </button>
            <p className="rh-ceja">
              <i aria-hidden="true" />
              {c.semilla}
            </p>
            <h3 id="rh-modal-tit" className="rh-serif">
              {c.formulario.titulo}
            </h3>
            <p className="rh-casa-modal-ref">
              {seleccionada.casa} · {seleccionada.titulo} · {seleccionada.ciudad}, {seleccionada.pais} ·{" "}
              {precioMXN(seleccionada.precioMXN)}
            </p>
            <p className="rh-modal-intro">{c.formulario.intro}</p>

            {estado === "ok" || estado === "temporal" || estado === "duplicado" ? (
              <div className="rh-modal-estado" role="status" aria-live="polite">
                <p>
                  {estado === "ok"
                    ? c.formulario.ok
                    : estado === "temporal"
                      ? c.formulario.okTemporal
                      : c.formulario.okDuplicado}
                </p>
                <button type="button" className="rh-btn rh-btn-sm rh-btn-linea" onClick={() => setSeleccionada(null)}>
                  {c.formulario.cerrar}
                </button>
              </div>
            ) : (
              <form className="rh-form rh-form-eco" onSubmit={enviar}>
                <label>
                  {c.formulario.nombre}
                  <input ref={primerCampo} name="nombre" required autoComplete="name" maxLength={80} />
                </label>
                <label>
                  {c.formulario.correo}
                  <input name="correo" type="email" required autoComplete="email" maxLength={160} />
                </label>
                <label>
                  {c.formulario.comentario}
                  <textarea name="comentario" rows={3} maxLength={240} />
                </label>
                <input className="rh-hp" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" />
                <label className="rh-check">
                  <input type="checkbox" name="consentimiento" required />
                  <span>{c.formulario.consentimiento}</span>
                </label>
                <button className="rh-btn rh-btn-oscuro" type="submit" disabled={estado === "enviando"}>
                  {estado === "enviando" ? c.formulario.enviando : c.formulario.enviar}
                </button>
                {estado === "error" && (
                  <p className="rh-estado is-err" role="alert">
                    {mensajeError || c.formulario.err}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
