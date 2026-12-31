"use client";

/**
 * Experiencias y Casas Holísticas · sección del hub `/red-holistica` (PR 2).
 *
 * Dos modos honestos:
 *  - **Con BD**: tarjetas de `HolisticExperience` PUBLICadas con cupo real,
 *    precio MXN, copa opcional y fecha en zona IANA. El CTA abre el formulario
 *    de reserva manual → `POST /api/holistica/reservas`, que valida cupo en
 *    transacción y devuelve folio + lugares libres. Sin cobro ni Stripe.
 *  - **Sin BD**: caen las 5 semillas «Ejemplo / Semilla» de PR 1 y su
 *    intención manual en `CommunityWaitlist` (`/api/holistica/solicitudes`).
 *
 * Un registro `isDemo` se etiqueta igual que una semilla: nunca se presenta
 * como evento real. Filtros por región y tipo funcionan en ambos modos.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { CasaPublica, ExperienciaPublica } from "../../lib/holistica/ecosistema";
import { agendaTexto } from "../../lib/holistica/agenda";
import { casasSemilla, copyEcosistema, precioMXN, timeZoneLabel, type TipoExperiencia } from "./ecosistema-data";
import { normalizar, regiones } from "./landing-data";
import { useSeleccion } from "./seleccion";
import { Flecha } from "./simbolos";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const TIPOS: TipoExperiencia[] = ["Cena de conexión", "Café", "Círculo", "Retiro", "Taller"];

/** Etiqueta humana para la clase de casa (kinds crudos de la base). */
const TIPOS_CASA: Record<string, string> = {
  CASA: "Casa",
  ESTUDIO: "Estudio",
  CAFE: "Café",
  CENTRO: "Centro",
  TIENDA: "Tienda",
};
function tipoCasaLabel(tipo: string): string {
  return TIPOS_CASA[tipo] ?? tipo;
}

type Tarjeta = {
  id: string;
  casa: string;
  anfitriona: string;
  ciudad: string;
  estadoRegion: string;
  pais: string;
  zona: string;
  tipo: string;
  titulo: string;
  descripcion: string;
  cupoMax: number;
  cupoRestante?: number;
  precioMXN: number | null;
  extraMXN: number | null;
  extraEtiqueta: string;
  horario: string;
  etiqueta: string;
  esReal: boolean;
  experienciaId?: string;
  /** Casa a la que pertenece la experiencia (id real de `HolisticHouse` o id semilla). */
  casaId?: string;
  region: string;
};

function fechaLocal(iso: string | null, zona: string): string {
  if (!iso) return copyEcosistema.casas.fechaPorConfirmar;
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return copyEcosistema.casas.fechaPorConfirmar;
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
      timeZone: zona || "UTC",
    }).format(fecha);
  } catch {
    return new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(fecha);
  }
}

function deSemilla(casa: (typeof casasSemilla)[number]): Tarjeta {
  const { dia, h, mi } = casa.horario;
  return {
    id: casa.id,
    casa: casa.casa,
    anfitriona: casa.anfitriona,
    ciudad: casa.ciudad,
    estadoRegion: casa.estadoRegion,
    pais: casa.pais,
    zona: casa.zona,
    tipo: casa.tipo,
    titulo: casa.titulo,
    descripcion: casa.descripcion,
    cupoMax: casa.cupoMax,
    precioMXN: casa.precioMXN,
    extraMXN: casa.extraMXN ?? null,
    extraEtiqueta: casa.extraEtiqueta ?? "Extra opcional",
    horario: `${DIAS[dia]}s ${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")} · ${timeZoneLabel(casa.zona)}`,
    etiqueta: copyEcosistema.casas.semilla,
    esReal: false,
    casaId: casa.id,
    region: casa.region,
  };
}

function deExperiencia(exp: ExperienciaPublica): Tarjeta {
  const pais = normalizar(exp.pais);
  const region = pais === "méxico" || pais === "mexico" ? "mexico" : ["chile", "argentina", "colombia", "perú", "peru", "brasil"].includes(pais) ? "latam" : ["estados unidos", "canadá", "canada"].includes(pais) ? "norteamerica" : "europa";
  return {
    id: exp.id,
    casa: exp.casaNombre || "Casa por confirmar",
    anfitriona: exp.anfitriona,
    ciudad: exp.ciudad,
    estadoRegion: exp.estadoRegion,
    pais: exp.pais,
    zona: exp.zona,
    tipo: exp.tipo,
    titulo: exp.titulo,
    descripcion: exp.descripcion || exp.incluye || "Experiencia presencial de cupo reducido.",
    cupoMax: exp.cupoMax,
    cupoRestante: exp.cupoRestante,
    precioMXN: exp.precioMXN,
    extraMXN: exp.extraCopaMXN,
    extraEtiqueta: "Copa de vino opcional",
    horario: `${fechaLocal(exp.inicio, exp.zona)} · ${timeZoneLabel(exp.zona)}`,
    etiqueta: exp.esDemo ? copyEcosistema.casas.semilla : copyEcosistema.casas.real,
    esReal: true,
    experienciaId: exp.id,
    casaId: exp.casaId ?? `nombre:${normalizar(exp.casaNombre || exp.ciudad)}`,
    region,
  };
}

type Confirmacion = { folio: string; cupoRestante: number; importe: number | null; esDemo: boolean };

/** Encabezado de casa; sus experiencias viven dentro como `Tarjeta`. */
type GrupoCasa = {
  id: string;
  nombre: string;
  ciudad: string;
  estadoRegion: string;
  pais: string;
  anfitriona: string;
  cupoMax: number | null;
  tipo: string;
  etiqueta: string;
  /** Casa ACTIVE real: `true` para etiquetar con datos leídos de la base. */
  esReal: boolean;
  verificada: boolean;
  bookingUrl: string | null;
  agenda: string;
  descripcion: string;
  practicas: string[];
  necesidades: string[];
  tarjetas: Tarjeta[];
};

export function CasasYExperiencias({
  experiencias = [],
  datosReales = false,
  casas = [],
}: {
  /** Experiencias PUBLICadas leídas de Postgres en el servidor. */
  experiencias?: ExperienciaPublica[];
  /** `true` solo si la lectura de base fue real. */
  datosReales?: boolean;
  /** PR 4: casas ACTIVE reales; se listan con su agenda y CTA de contacto/reserva. */
  casas?: CasaPublica[];
}) {
  const c = copyEcosistema.casas;
  const { ciudad } = useSeleccion();
  const [region, setRegion] = useState<string>("todas");
  const [tipo, setTipo] = useState<string>("todos");
  const [seleccionada, setSeleccionada] = useState<Tarjeta | null>(null);
  const [estado, setEstado] = useState<"idle" | "enviando" | "ok" | "temporal" | "duplicado" | "error">("idle");
  const [mensajeError, setMensajeError] = useState("");
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null);
  const primerCampo = useRef<HTMLInputElement>(null);

  const tarjetas = useMemo<Tarjeta[]>(
    () => (datosReales && experiencias.length > 0 ? experiencias.map(deExperiencia) : casasSemilla.map(deSemilla)),
    [datosReales, experiencias],
  );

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

  /**
   * Una tarjeta por CASA, con sus experiencias dentro: la jerarquía
   * Casa → Experiencia se ve en todas las tarjetas y no se duplica nada
   * (la misma experiencia jamás aparece en dos sitios).
   */
  const grupos = useMemo<GrupoCasa[]>(() => {
    const visibles = tarjetas.filter(
      (t) =>
        (region === "todas" || t.region === region) &&
        (tipo === "todos" || t.tipo === tipo),
    );
    const porCasa = new Map<string, Tarjeta[]>();
    for (const t of visibles) {
      const clave = t.casaId ?? t.id;
      const lista = porCasa.get(clave);
      if (lista) lista.push(t);
      else porCasa.set(clave, [t]);
    }

    const salir: GrupoCasa[] = [];
    const vistas = new Set<string>();

    if (datosReales) {
      for (const casa of casas) {
        const propias = porCasa.get(casa.id) ?? [];
        vistas.add(casa.id);
        if (propias.length === 0 && (tipo !== "todos" || region !== "todas")) continue;
        salir.push({
          id: casa.id,
          nombre: casa.nombre,
          ciudad: casa.ciudad,
          estadoRegion: casa.estadoRegion,
          pais: casa.pais,
          anfitriona: casa.anfitriona,
          cupoMax: casa.capacidad,
          tipo: casa.tipo,
          etiqueta: casa.esDemo ? copyEcosistema.casas.semilla : copyEcosistema.casas.real,
          esReal: true,
          verificada: casa.verificada,
          bookingUrl: casa.bookingUrl?.trim() ? casa.bookingUrl : null,
          agenda: agendaTexto(casa.schedule),
          descripcion: casa.descripcion,
          practicas: casa.practicas,
          necesidades: casa.necesidades,
          tarjetas: propias,
        });
      }
    }

    for (const [clave, propias] of porCasa) {
      if (vistas.has(clave)) continue;
      const primera = propias[0];
      if (datosReales) {
        /* Experiencia publicada cuya casa no vino en la lectura: se muestra
           igual, con el encabezado de casa tomado de la experiencia. */
        salir.push({
          id: clave,
          nombre: primera.casa,
          ciudad: primera.ciudad,
          estadoRegion: primera.estadoRegion,
          pais: primera.pais,
          anfitriona: primera.anfitriona,
          cupoMax: null,
          tipo: "",
          etiqueta: primera.etiqueta,
          esReal: true,
          verificada: false,
          bookingUrl: null,
          agenda: "",
          descripcion: primera.descripcion,
          practicas: [],
          necesidades: [],
          tarjetas: propias,
        });
      } else {
        const semilla = casasSemilla.find((s) => s.id === clave);
        salir.push({
          id: clave,
          nombre: primera.casa,
          ciudad: primera.ciudad,
          estadoRegion: primera.estadoRegion,
          pais: primera.pais,
          anfitriona: primera.anfitriona,
          cupoMax: semilla?.cupoMax ?? primera.cupoMax,
          tipo: "",
          etiqueta: copyEcosistema.casas.semilla,
          esReal: false,
          verificada: false,
          bookingUrl: null,
          agenda: "",
          descripcion: primera.descripcion,
          practicas: [],
          necesidades: [],
          tarjetas: propias,
        });
      }
    }
    return salir;
  }, [tarjetas, casas, datosReales, region, tipo]);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!seleccionada) return;
    const form = evento.currentTarget;
    const fd = new FormData(form);
    if (String(fd.get("web") || "")) return;
    setEstado("enviando");
    setMensajeError("");
    const comun = {
      nombre: String(fd.get("nombre") || "").trim(),
      correo: String(fd.get("correo") || "").trim(),
      consentimiento: fd.get("consentimiento") === "on",
      origen: "red-holistica",
      web: String(fd.get("web") || ""),
    };
    const cuerpo = seleccionada.experienciaId
      ? {
          ...comun,
          experienciaId: seleccionada.experienciaId,
          telefono: String(fd.get("telefono") || "").trim(),
          partySize: Number(fd.get("partySize") || 1),
          wantsCopa: fd.get("wantsCopa") === "on",
          notas: String(fd.get("comentario") || "").trim(),
        }
      : {
          ...comun,
          tipo: "reserva",
          ciudad: seleccionada.ciudad,
          estado: seleccionada.estadoRegion,
          pais: seleccionada.pais,
          zona: seleccionada.zona,
          casaId: seleccionada.id,
          experienciaTitulo: seleccionada.titulo,
          precioMXN: seleccionada.precioMXN,
          cupoMax: seleccionada.cupoMax,
          comentario: String(fd.get("comentario") || "").trim(),
        };
    try {
      const respuesta = await fetch(
        seleccionada.experienciaId ? "/api/holistica/reservas" : "/api/holistica/solicitudes",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) },
      );
      const datos = (await respuesta.json().catch(() => ({}))) as {
        ok?: boolean; estado?: string; duplicado?: boolean; error?: string;
        folio?: string; cupoRestante?: number; importeEstimado?: number | null; esDemo?: boolean;
      };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? (seleccionada.experienciaId ? c.formulario.err : c.formulario.err));
      if (datos.folio) {
        setConfirmacion({
          folio: datos.folio,
          cupoRestante: datos.cupoRestante ?? 0,
          importe: datos.importeEstimado ?? null,
          esDemo: Boolean(datos.esDemo),
        });
        setEstado("ok");
      } else {
        setEstado(datos.estado === "temporal" ? "temporal" : datos.duplicado ? "duplicado" : "ok");
      }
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
              <button type="button" className={`rh-chip${region === "todas" ? " is-on" : ""}`} aria-pressed={region === "todas"} onClick={() => setRegion("todas")}>
                {c.filtros.todas}
              </button>
              {regiones.map((r) => (
                <button key={r.id} type="button" className={`rh-chip${region === r.id ? " is-on" : ""}`} aria-pressed={region === r.id} onClick={() => setRegion(r.id)}>
                  {r.corto}
                </button>
              ))}
            </div>
          </div>
          <div className="rh-eco-filtro-grupo" role="group" aria-label={c.filtros.tipo}>
            <span className="rh-mini-t">{c.filtros.tipo}</span>
            <div className="rh-chips">
              <button type="button" className={`rh-chip${tipo === "todos" ? " is-on" : ""}`} aria-pressed={tipo === "todos"} onClick={() => setTipo("todos")}>
                {c.filtros.todos}
              </button>
              {TIPOS.map((valor) => (
                <button key={valor} type="button" className={`rh-chip${tipo === valor ? " is-on" : ""}`} aria-pressed={tipo === valor} onClick={() => setTipo(valor)}>
                  {valor}
                </button>
              ))}
            </div>
          </div>
        </div>

        {ciudad?.nombre ? (
          <p className="rh-eco-precarga" role="status">
            {c.filtros.region}: <b>{ciudad.nombre}</b> ·{" "}
            {datosReales ? "las experiencias publicadas se leen de la base; los filtros son por región y tipo." : "las casas semilla aparecen por región, no por disponibilidad real."}
          </p>
        ) : null}

        {grupos.length === 0 ? (
          <p className="rh-eco-vacio" role="status">{c.sinResultados}</p>
        ) : (
          <ul className="rh-casas">
            {grupos.map((grupo, i) => (
              <li key={grupo.id} data-rv style={{ ["--d" as string]: `${i * 80}ms` }}>
                <article className="rh-casa" aria-labelledby={`rh-casa-${grupo.id}`}>
                  <div className="rh-casa-cab">
                    <span className="rh-tag">{grupo.etiqueta}</span>
                    {grupo.tipo ? <span className="rh-casa-tipo">{tipoCasaLabel(grupo.tipo)}</span> : null}
                    {grupo.esReal && grupo.verificada ? <span className="rh-tag">Verificada</span> : null}
                  </div>
                  <p className="rh-casa-lugar">
                    {[grupo.ciudad, grupo.estadoRegion].filter(Boolean).join(", ")}
                    {grupo.pais ? `, ${grupo.pais}` : ""}
                  </p>
                  <h3 id={`rh-casa-${grupo.id}`} className="rh-serif">{grupo.nombre}</h3>
                  {grupo.anfitriona ? <p className="rh-casa-anf">Anfitriona: {grupo.anfitriona}</p> : null}
                  {grupo.esReal && grupo.descripcion ? (
                    <p className="rh-casa-desc">{grupo.descripcion}</p>
                  ) : null}
                  {grupo.esReal ? (
                    <p className="rh-casa-anf">
                      {grupo.cupoMax != null ? `Cupo de la casa: ${grupo.cupoMax}` : "Cupo por confirmar"}
                      {grupo.agenda ? ` · ${grupo.agenda}` : ""}
                    </p>
                  ) : null}
                  {grupo.esReal && (grupo.practicas.length > 0 || grupo.necesidades.length > 0) ? (
                    <div className="rh-const-etiquetas" aria-label="Prácticas y necesidades">
                      {[...grupo.practicas, ...grupo.necesidades].slice(0, 6).map((et) => (
                        <span key={et}>{et}</span>
                      ))}
                    </div>
                  ) : null}
                  {grupo.bookingUrl ? (
                    <a
                      className="rh-enlace"
                      href={grupo.bookingUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      Agendar en la casa
                      <Flecha />
                    </a>
                  ) : grupo.esReal ? (
                    <a className="rh-enlace" href="#profesionales">
                      Contactar / solicitar lugar
                      <Flecha />
                    </a>
                  ) : null}

                  {grupo.tarjetas.length === 0 ? (
                    <p className="rh-casa-fecha">
                      <span aria-hidden="true" />
                      Agenda en formación
                    </p>
                  ) : (
                    <ul className="rh-eventos" aria-label={`Experiencias de ${grupo.nombre}`}>
                      {grupo.tarjetas.map((casa) => (
                        <li key={casa.id} className="rh-evento">
                          <p className="rh-casa-tit">
                            {!casa.titulo.toLocaleLowerCase("es").startsWith(casa.tipo.toLocaleLowerCase("es")) ? (
                              <span className="rh-casa-tipo">{casa.tipo}</span>
                            ) : null}
                            {casa.titulo}
                          </p>
                          <p className="rh-casa-desc">{casa.descripcion}</p>

                          <dl className="rh-casa-datos">
                            <div>
                              <dt>{c.campos.cupo}</dt>
                              <dd className="rh-num">{casa.cupoMax} personas</dd>
                            </div>
                            {casa.cupoRestante != null ? (
                              <div>
                                <dt>{c.cupoRestante}</dt>
                                <dd className="rh-num">{casa.cupoRestante} lugares</dd>
                              </div>
                            ) : null}
                            <div>
                              <dt>{c.campos.precio}</dt>
                              <dd className="rh-num">{precioMXN(casa.precioMXN)}</dd>
                            </div>
                            {casa.extraMXN != null ? (
                              <div>
                                <dt>{c.campos.extra}</dt>
                                <dd className="rh-num">{casa.extraEtiqueta} · {precioMXN(casa.extraMXN)}</dd>
                              </div>
                            ) : null}
                            <div>
                              <dt>{casa.esReal ? c.fechaLocal : c.campos.horario}</dt>
                              <dd>{casa.horario}</dd>
                            </div>
                          </dl>

                          {!casa.esReal ? (
                            <p className="rh-casa-fecha">
                              <span aria-hidden="true" />
                              {c.porConfirmar} · {c.semilla}
                            </p>
                          ) : null}

                          <button
                            type="button"
                            className="rh-btn rh-btn-sm rh-btn-oro"
                            disabled={casa.esReal && casa.cupoRestante === 0}
                            onClick={() => { setSeleccionada(casa); setEstado("idle"); setMensajeError(""); setConfirmacion(null); }}
                          >
                            {casa.esReal && casa.cupoRestante === 0 ? "Cupo completo" : c.cta}
                            <Flecha />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              </li>
            ))}
          </ul>
        )}

        <p className="rh-eco-nota">{datosReales ? c.realNota : c.notaPrecios}</p>
      </div>

      {seleccionada && (
        <div className="rh-modal-fondo" onClick={() => setSeleccionada(null)}>
          <div className="rh-modal" role="dialog" aria-modal="true" aria-labelledby="rh-modal-tit" onClick={(evento) => evento.stopPropagation()}>
            <button type="button" className="rh-modal-x" aria-label={c.formulario.cerrar} onClick={() => setSeleccionada(null)}>×</button>
            <p className="rh-ceja">
              <i aria-hidden="true" />
              {seleccionada.etiqueta}
            </p>
            <h3 id="rh-modal-tit" className="rh-serif">
              {seleccionada.esReal ? c.formulario.titulo.replace("Solicitud de lugar", "Apartar lugar") : c.formulario.titulo}
            </h3>
            <p className="rh-casa-modal-ref">
              {seleccionada.casa} · {seleccionada.titulo} · {seleccionada.ciudad}, {seleccionada.pais} · {precioMXN(seleccionada.precioMXN)}
            </p>
            <p className="rh-modal-intro">
              {seleccionada.esReal
                ? "Reserva manual: validamos el cupo real y te damos un folio. No hay cargo, no pedimos tarjeta y la casa confirmará por correo."
                : c.formulario.intro}
            </p>

            {estado === "ok" || estado === "temporal" || estado === "duplicado" ? (
              <div className="rh-modal-estado" role="status" aria-live="polite">
                <p>
                  {confirmacion
                    ? c.formulario.okReserva
                    : estado === "ok"
                      ? c.formulario.ok
                      : estado === "temporal"
                        ? c.formulario.okTemporal
                        : c.formulario.okDuplicado}
                </p>
                {confirmacion ? (
                  <p className="rh-reserva-folio">
                    <b>{c.formulario.folio}: {confirmacion.folio}</b>
                    <span>{c.formulario.lugaresLibres}: {confirmacion.cupoRestante}</span>
                    {confirmacion.importe != null ? <span>{c.formulario.importe}: {precioMXN(confirmacion.importe)}</span> : null}
                    {confirmacion.esDemo ? <span>{c.semilla}</span> : null}
                  </p>
                ) : null}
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
                {seleccionada.esReal ? (
                  <>
                    <label>
                      {c.formulario.telefono}
                      <input name="telefono" type="tel" maxLength={40} autoComplete="tel" />
                    </label>
                    <label>
                      {c.formulario.lugares}
                      <select name="partySize" defaultValue="1">
                        {Array.from({ length: Math.min(10, seleccionada.cupoRestante ?? 1) }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>{n} {n === 1 ? "lugar" : "lugares"}</option>
                        ))}
                      </select>
                    </label>
                    {seleccionada.extraMXN != null ? (
                      <label className="rh-check">
                        <input type="checkbox" name="wantsCopa" />
                        <span>{c.formulario.copa} · {precioMXN(seleccionada.extraMXN)}</span>
                      </label>
                    ) : null}
                  </>
                ) : null}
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
                  {estado === "enviando" ? c.formulario.enviando : seleccionada.esReal ? c.formulario.enviarReserva : c.formulario.enviar}
                </button>
                {estado === "error" && (
                  <p className="rh-estado is-err" role="alert">{mensajeError || c.formulario.err}</p>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
