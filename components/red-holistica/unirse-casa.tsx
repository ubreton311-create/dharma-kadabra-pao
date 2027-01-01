"use client";

/**
 * Únete como Casa Holística o Profesional · sección del hub `/red-holistica`.
 *
 * Formulario de propuesta (casa, anfitriona, terapeuta, coach o facilitador)
 * PR 2: guarda en `HouseProfessionalApplication` vía
 * `/api/holistica/solicitudes-casa` (con fila de compatibilidad en
 * `CommunityWaitlist`). Si el despliegue aún no tiene ese endpoint, cae al
 * endpoint de PR 1 y declara el estado honesto que devuelva. Sin cobro, junto con
 * un directorio de nodos SEMILLA para mostrar el formato de la red local.
 * Si la persona eligió una ciudad en el Hero o en el Mapa, se precarga aquí
 * («Proponer casa holística en [Ciudad]»).
 */
import { useState, type FormEvent } from "react";
import type { ProfesionalPublico } from "../../lib/holistica/directorio";
import { agendaTexto, etiquetaKind } from "../../lib/holistica/agenda";
import { casasSemilla, copyEcosistema, profesionalesSemilla } from "./ecosistema-data";
import { zonas } from "./landing-data";
import { useSeleccion } from "./seleccion";

export function UnirseComoCasa({
  datosReales = false,
  profesionales = [],
}: {
  /** PR 4: `true` solo cuando la lectura de Postgres fue real. */
  datosReales?: boolean;
  /** Profesionales/casas APPROVED reales; con datos, sustituyen a las semillas. */
  profesionales?: ProfesionalPublico[];
}) {
  const c = copyEcosistema.unirse;
  const { ciudad } = useSeleccion();
  const [estado, setEstado] = useState<"idle" | "enviando" | "ok" | "temporal" | "duplicado" | "error">("idle");
  const [mensajeError, setMensajeError] = useState("");

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = evento.currentTarget;
    const fd = new FormData(form);
    if (String(fd.get("web") || "")) return;
    setEstado("enviando");
    setMensajeError("");
    try {
      const cuerpo: Record<string, unknown> = {
        nombre: String(fd.get("nombre") || "").trim(),
        correo: String(fd.get("correo") || "").trim(),
        ciudad: String(fd.get("ciudad") || "").trim(),
        estado: String(fd.get("estado") || "").trim(),
        pais: String(fd.get("pais") || "").trim(),
        zona: String(fd.get("zona") || "").trim(),
        perfil: String(fd.get("perfil") || ""),
        descripcion: String(fd.get("descripcion") || "").trim(),
        consentimiento: fd.get("consentimiento") === "on",
        origen: "red-holistica",
        web: String(fd.get("web") || ""),
      };
      const post = (url: string, datos: Record<string, unknown>) =>
        fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) });
      let respuesta = await post("/api/holistica/solicitudes-casa", cuerpo);
      // Compatibilidad con despliegues que aún no registran el endpoint nuevo.
      if (respuesta.status === 404) {
        respuesta = await post("/api/holistica/solicitudes", { ...cuerpo, tipo: "casa-profesional" });
      }
      const datos = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; estado?: string; duplicado?: boolean; error?: string };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? c.err);
      setEstado(datos.estado === "temporal" ? "temporal" : datos.duplicado ? "duplicado" : "ok");
      form.reset();
    } catch (error) {
      setEstado("error");
      setMensajeError(error instanceof Error ? error.message : c.err);
    }
  }

  return (
    <section id="profesionales" className="rh-sec rh-tinta" aria-labelledby="rh-h-uni" data-nav-oscura>
      <div className="rh-cont rh-dos">
        <div data-rv>
          <p className="rh-ceja rh-ceja-claro">
            <i aria-hidden="true" />
            {c.ceja}
          </p>
          <h2 id="rh-h-uni" className="rh-serif rh-h2">
            {c.h2}
          </h2>
          <p className="rh-parrafo-c">{c.sub}</p>

          <h3 className="rh-serif rh-sub-t rh-sub-t-claro">{c.semillaT}</h3>
          {/* PR 4: con perfiles APPROVED reales la lista muestra la red viva;
              las semillas «Ejemplo / Semilla» solo quedan sin datos. */}
          {datosReales && profesionales.length > 0 ? (
            /* PR 6 · perfiles APPROVED reales: nombre, ciudad/país, enfoque y
               prácticas, descripción, agenda si existe y CTA. Nada se inventa:
               lo que no está publicado se dice «por confirmar». El sello es
               «Perfil aprobado» (la solicitud pasó revisión); el distintivo
               «Verificada» se reserva a casas con `isVerified`. */
            <ul className="rh-pro-list">
              {profesionales.slice(0, 8).map((pro) => {
                const agenda = agendaTexto(pro.schedule);
                return (
                  <li key={pro.id}>
                    <span className="rh-tag rh-tag-claro">Perfil aprobado</span>
                    {pro.verificada ? <span className="rh-tag rh-tag-claro">Verificada</span> : null}
                    <b className="rh-serif">{pro.name}</b>
                    <small>
                      {[pro.city, pro.stateRegion, pro.country].filter(Boolean).join(", ") || "Ciudad por confirmar"}
                      {" · "}
                      {etiquetaKind(pro.kind)}
                      {pro.focus ? ` · ${pro.focus}` : ""}
                    </small>
                    {pro.practices.length > 0 ? (
                      <small>{pro.practices.slice(0, 4).join(" · ")}</small>
                    ) : null}
                    {pro.description ? <small>{pro.description}</small> : null}
                    {agenda ? <small>Agenda: {agenda}</small> : null}
                    {pro.bookingUrl ? (
                      <a
                        className="rh-enlace"
                        href={pro.bookingUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        Agendar cita
                      </a>
                    ) : (
                      <a className="rh-enlace" href="#profesionales">
                        Solicitar acompañamiento
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="rh-pro-list">
              {[...casasSemilla.slice(0, 3), ...profesionalesSemilla.slice(1, 3)].map((item) => (
                <li key={item.id}>
                  <span className="rh-tag rh-tag-claro">{copyEcosistema.casas.semilla}</span>
                  <b className="rh-serif">{"casa" in item ? item.casa : item.nombre}</b>
                  <small>
                    {"casa" in item
                      ? `${item.ciudad}, ${item.pais} · ${item.anfitriona}`
                      : `${item.ciudad}, ${item.pais} · ${item.rol}`}
                  </small>
                </li>
              ))}
            </ul>
          )}
          <p className="rh-pro-nota">{c.nota}</p>
        </div>

        <div className="rh-pro-form-wrap" data-rv style={{ ["--d" as string]: "120ms" }}>
          <h3 className="rh-serif rh-sub-t">{c.formTit}</h3>
          {ciudad?.nombre && (
            <p className="rh-pro-precarga" role="status">
              {c.precarga} <b>{ciudad.nombre}</b>
              {[ciudad.estado, ciudad.pais].filter(Boolean).length
                ? ` · ${[ciudad.estado, ciudad.pais].filter(Boolean).join(", ")}`
                : ""}
            </p>
          )}

          {estado === "ok" || estado === "temporal" || estado === "duplicado" ? (
            <div className="rh-pro-estado" role="status" aria-live="polite">
              <p>
                {estado === "ok"
                  ? c.ok
                  : estado === "temporal"
                    ? c.okTemporal
                    : c.okDuplicado}
              </p>
              <button type="button" className="rh-btn rh-btn-sm rh-btn-linea" onClick={() => setEstado("idle")}>
                Enviar otra propuesta
              </button>
            </div>
          ) : (
            <form className="rh-form rh-form-eco" onSubmit={enviar}>
              <label>
                {c.tipo}
                <select name="perfil" required defaultValue="Casa holística">
                  {c.tipos.map((tipo) => (
                    <option key={tipo} value={tipo}>{tipo}</option>
                  ))}
                </select>
              </label>
              <label>
                {c.nombre}
                <input name="nombre" required minLength={2} maxLength={80} autoComplete="name" />
              </label>
              <label>
                {c.correo}
                <input name="correo" type="email" required maxLength={160} autoComplete="email" />
              </label>
              <div className="rh-form-dos">
                <label>
                  {c.ciudad}
                  <input name="ciudad" required minLength={2} maxLength={80} defaultValue={ciudad?.nombre ?? ""} />
                </label>
                <label>
                  {c.estado}
                  <input name="estado" maxLength={60} defaultValue={ciudad?.estado ?? ""} />
                </label>
              </div>
              <div className="rh-form-dos">
                <label>
                  {c.pais}
                  <input name="pais" maxLength={60} defaultValue={ciudad?.pais ?? ""} />
                </label>
                <label>
                  {c.zona}
                  <select name="zona" defaultValue={ciudad?.zona ?? ""}>
                    <option value="">Por confirmar</option>
                    {zonas.map((z) => (
                      <option key={z.id} value={z.id}>{z.nombre}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                {c.descripcion}
                <textarea name="descripcion" required minLength={10} maxLength={400} rows={4} />
              </label>
              <input className="rh-hp" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <label className="rh-check">
                <input type="checkbox" name="consentimiento" required />
                <span>{c.consentimiento}</span>
              </label>
              <button className="rh-btn rh-btn-oro" type="submit" disabled={estado === "enviando"}>
                {estado === "enviando" ? c.enviando : c.cta}
              </button>
              {estado === "error" && (
                <p className="rh-estado is-err" role="alert">
                  {mensajeError || c.err}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
