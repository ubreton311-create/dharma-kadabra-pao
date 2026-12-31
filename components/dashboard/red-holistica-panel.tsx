"use client";

/**
 * Panel operativo de la Red Holística · dashboard (PR 2 · PR 4).
 *
 * Siete pestañas accesibles: Nodos/Ciudades, Casas, Experiencias, Solicitudes,
 * Reservas y Match / Perfiles (PR 3: métricas MUTUAL y moderación opt-in), más
 * Conversaciones / Seguridad (PR 4: reportes, bloqueos y mensajes publicados).
 * Todo cambio va a `/api/holistica/admin` o `/api/holistica/admin/seguridad`
 * (guardia ADMIN/ENGINEER, Zod en servidor) y refresca la ruta: no hay estado
 * local que finja persistencia. Los datos de contacto solo aparecen en esta
 * superficie; aquí nunca se leen mensajes privados.
 */
import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import type { PanelVista } from "../../lib/holistica/panel-view";
import type { PanelMatch } from "../../lib/holistica/match-servidor";

const TABS = [
  { id: "nodos", label: "Nodos / Ciudades" },
  { id: "casas", label: "Casas Holísticas" },
  { id: "experiencias", label: "Experiencias / Eventos" },
  { id: "solicitudes", label: "Solicitudes" },
  { id: "reservas", label: "Reservas / Intenciones" },
  { id: "match", label: "Match / Perfiles" },
  { id: "seguridad", label: "Conversaciones / Seguridad" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const PILL = "rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.12em]";
const INPUT =
  "w-full rounded-xl border border-dk-linea bg-white px-3 py-2 text-[13px] text-dk-cafe outline-none transition focus-visible:border-dk-oro focus-visible:ring-2 focus-visible:ring-dk-oro/40";
const BTN =
  "inline-flex min-h-[36px] items-center justify-center rounded-full border border-dk-linea bg-white px-3.5 text-[11px] font-semibold text-dk-cafe transition hover:border-dk-oro hover:text-dk-oro-tinta disabled:opacity-50";
const BTN_GOLD =
  "inline-flex min-h-[38px] items-center justify-center rounded-full border border-dk-oro/60 bg-dk-oro/20 px-4 text-[11px] font-semibold text-dk-oro-tinta transition hover:bg-dk-oro/30 disabled:opacity-50";

function fecha(valor: string) {
  if (!valor) return "—";
  const d = new Date(valor);
  return Number.isNaN(d.getTime())
    ? "—"
    : new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Tijuana" }).format(d);
}

/** PR 4: respuesta de GET /api/holistica/admin/seguridad (solo agregados). */
type SeguridadVista = {
  ok?: boolean;
  reportes?: Array<{
    id: string;
    reporterId: string;
    reportedCustomerId: string;
    conversationId: string | null;
    messageId: string | null;
    reason: string;
    details: string;
    status: string;
    createdAt: string;
  }>;
  bloqueadas?: number;
  activas?: number;
  mensajesPublicados?: number;
  /** PR 5: contador operativo de avisos de la red (solo agregados). */
  notificacionesTotal?: number;
  notificacionesSinLeer?: number;
};

function Campo({ etiqueta, nombre, children }: { etiqueta: string; nombre: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">{etiqueta}</span>
      {children}
      <span className="sr-only">Campo {nombre}</span>
    </label>
  );
}

export function RedHolisticaPanel({
  panel,
  rol,
  match,
  tabInicial = "nodos",
}: {
  panel: PanelVista;
  rol: string;
  match: PanelMatch;
  /** PR 4: pestaña preseleccionada desde el subacceso del sidebar (?tab=…). */
  tabInicial?: TabId;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>(tabInicial);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [seguridad, setSeguridad] = useState<SeguridadVista | null>(null);

  /** PR 4: lectura de reportes/bloqueos; solo agregados, sin mensajes privados. */
  const cargarSeguridad = useCallback(async () => {
    try {
      const res = await fetch("/api/holistica/admin/seguridad", { cache: "no-store" });
      const datos = (await res.json().catch(() => null)) as SeguridadVista | null;
      if (res.ok && datos?.ok) setSeguridad(datos);
      else setSeguridad({ ok: false });
    } catch {
      setSeguridad({ ok: false });
    }
  }, []);

  useEffect(() => {
    if (tab === "seguridad" && seguridad === null) void cargarSeguridad();
  }, [tab, seguridad, cargarSeguridad]);

  async function enviar(cuerpo: Record<string, unknown>, clave: string) {
    setOcupado(clave);
    setMensaje(null);
    try {
      const respuesta = await fetch("/api/holistica/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? "No pudimos completar la acción.");
      setMensaje({ tipo: "ok", texto: "Cambio guardado en la base." });
      router.refresh();
    } catch (error) {
      setMensaje({ tipo: "error", texto: error instanceof Error ? error.message : "No pudimos completar la acción." });
    } finally {
      setOcupado(null);
    }
  }

  async function enviarMatch(accion: string, perfilId: string) {
    const clave = `match-${accion}-${perfilId}`;
    setOcupado(clave);
    setMensaje(null);
    try {
      const respuesta = await fetch("/api/holistica/match/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion, perfilId }),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; error?: string; mensaje?: string };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? "No pudimos completar la acción.");
      setMensaje({ tipo: "ok", texto: datos.mensaje ?? "Cambio guardado en la base." });
      router.refresh();
    } catch (error) {
      setMensaje({ tipo: "error", texto: error instanceof Error ? error.message : "No pudimos completar la acción." });
    } finally {
      setOcupado(null);
    }
  }

  /** PR 4: resolver o descartar un reporte de conversación (ADMIN/ENGINEER). */
  async function resolverReporte(id: string, status: "RESOLVED" | "DISMISSED") {
    const clave = `reporte-${id}`;
    setOcupado(clave);
    setMensaje(null);
    try {
      const respuesta = await fetch("/api/holistica/admin/seguridad", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? "No pudimos actualizar el reporte.");
      setMensaje({ tipo: "ok", texto: status === "RESOLVED" ? "Reporte marcado como resuelto." : "Reporte descartado." });
      await cargarSeguridad();
      router.refresh();
    } catch (error) {
      setMensaje({ tipo: "error", texto: error instanceof Error ? error.message : "No pudimos actualizar el reporte." });
    } finally {
      setOcupado(null);
    }
  }

  function altSubmit(evento: FormEvent<HTMLFormElement>, accion: Record<string, unknown>, clave: string) {
    evento.preventDefault();
    const fd = new FormData(evento.currentTarget);
    const datos: Record<string, unknown> = {};
    for (const [llave, valor] of fd.entries()) {
      if (typeof valor !== "string" || valor === "") continue;
      datos[llave] = valor;
    }
    void enviar({ ...accion, datos }, clave);
  }

  function teclasTab(evento: KeyboardEvent<HTMLDivElement>) {
    const i = TABS.findIndex((t) => t.id === tab);
    if (evento.key === "ArrowRight" || evento.key === "ArrowLeft") {
      evento.preventDefault();
      const siguiente = (i + (evento.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
      setTab(TABS[siguiente].id);
      document.getElementById(`rh-tab-${TABS[siguiente].id}`)?.focus();
    }
  }

  const tituloExp = (id: string) => panel.experiencias.find((e) => e.id === id)?.titulo ?? "Experiencia";

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Secciones del ecosistema" onKeyDown={teclasTab} className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`rh-tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls={`rh-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] rounded-full border px-3.5 text-[11px] font-semibold transition ${tab === t.id ? "border-dk-oro/60 bg-dk-oro/20 text-dk-oro-tinta" : "border-dk-linea bg-white text-dk-humo hover:border-dk-oro"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {mensaje ? (
        <p role="status" aria-live="polite" className={`rounded-2xl border px-4 py-2.5 text-[12px] ${mensaje.tipo === "ok" ? "border-[#b9d3b5] bg-[#eef6ec] text-[#2c5a34]" : "border-[#c8694b]/40 bg-[#f9ece8] text-[#8a3522]"}`}>
          {mensaje.texto}
        </p>
      ) : null}

      <p className="text-[11px] text-dk-humo">Sesión: {rol === "ADMIN" ? "Administradora" : "Ingeniería"} · {panel.disponible ? "Datos reales de PostgreSQL" : "Sin lectura de base (esquema pendiente)"}</p>

      {/* ---------------------------- Nodos ----------------------------- */}
      <div role="tabpanel" id="rh-panel-nodos" aria-labelledby="rh-tab-nodos" hidden={tab !== "nodos"} className="space-y-4">
        <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
          <h2 className="font-display text-xl text-dk-cafe">Nuevo nodo / ciudad</h2>
          <p className="mt-1 text-[12px] leading-5 text-dk-humo">Cualquier ciudad entra como «En formación» hasta tener casa o experiencia publicada.</p>
          <form className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(e) => altSubmit(e, { entidad: "nodo", accion: "crear" }, "nodo-crear")}>
            <Campo etiqueta="Ciudad" nombre="ciudad"><input className={INPUT} name="ciudad" required minLength={2} /></Campo>
            <Campo etiqueta="Estado / región" nombre="estadoRegion"><input className={INPUT} name="estadoRegion" /></Campo>
            <Campo etiqueta="País" nombre="pais"><input className={INPUT} name="pais" defaultValue="México" /></Campo>
            <Campo etiqueta="Zona IANA" nombre="timezone"><input className={INPUT} name="timezone" placeholder="America/Tijuana" /></Campo>
            <Campo etiqueta="Región" nombre="region">
              <select className={INPUT} name="region" defaultValue="mexico">
                <option value="mexico">México</option><option value="latam">Latinoamérica</option>
                <option value="norteamerica">Norteamérica</option><option value="europa">Europa y el mundo</option>
              </select>
            </Campo>
            <Campo etiqueta="Ola" nombre="wave"><select className={INPUT} name="wave" defaultValue="1"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select></Campo>
            <div className="flex items-end"><button className={BTN_GOLD} type="submit" disabled={ocupado === "nodo-crear"}>Crear nodo</button></div>
          </form>
        </div>

        {panel.nodos.length === 0 ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Sin nodos registrados todavía. Ejecuta el seed idempotente para crear los nodos base.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {panel.nodos.map((nodo) => (
              <li key={nodo.id} className="rounded-[22px] border border-dk-linea bg-white/70 p-4 text-[12px] text-dk-humo">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg text-dk-cafe">{nodo.ciudad}</h3>
                  <span className={`${PILL} ${nodo.status === "ACTIVE" ? "bg-[#e4efe2] text-[#2c5a34]" : "bg-dk-arena text-dk-oro-tinta"}`}>
                    {nodo.status === "ACTIVE" ? "Activo" : "En formación"}
                  </span>
                </div>
                <p className="mt-1">{[nodo.estado, nodo.pais].filter(Boolean).join(", ") || "Ubicación por confirmar"}</p>
                <p className="mt-1">Zona: {nodo.zona || "Por confirmar"} · Ola {nodo.ola} · slug <code>{nodo.slug}</code></p>
                <p className="mt-2 font-semibold text-dk-cafe">
                  {nodo.interesadas != null ? `En formación · ${nodo.interesadas} interesadas` : "Sin cifra de interesadas"}
                </p>
                <p className="mt-1">{nodo.casas} casas · {nodo.experiencias} experiencias publicadas</p>
                {nodo.status !== "ACTIVE" ? (
                  <button className={`${BTN} mt-3`} type="button" disabled={ocupado === `nodo-${nodo.id}`} onClick={() => enviar({ entidad: "nodo", accion: "actualizar", id: nodo.id, datos: { status: "ACTIVE" } }, `nodo-${nodo.id}`)}>
                    Activar nodo
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {Object.keys(panel.conteos).length > 0 ? (
          <p className="text-[11px] text-dk-humo">Interesadas reales de CommunityWaitlist: {Object.entries(panel.conteos).map(([k, v]) => `${k.split("|")[0]} · ${v}`).join(" · ")}</p>
        ) : null}
      </div>

      {/* ---------------------------- Casas ----------------------------- */}
      <div role="tabpanel" id="rh-panel-casas" aria-labelledby="rh-tab-casas" hidden={tab !== "casas"} className="space-y-4">
        <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
          <h2 className="font-display text-xl text-dk-cafe">Alta de casa holística</h2>
          <form className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const datos: Record<string, unknown> = { practicas: [], necesidades: [] };
            for (const [llave, valor] of fd.entries()) if (typeof valor === "string" && valor !== "") datos[llave] = llave === "capacidad" ? Number(valor) : valor;
            datos.verificado = fd.get("verificado") === "on";
            datos.esDemo = fd.get("esDemo") === "on";
            void enviar({ entidad: "casa", accion: "crear", datos }, "casa-crear");
          }}>
            <Campo etiqueta="Nombre de la casa" nombre="nombre"><input className={INPUT} name="nombre" required minLength={2} /></Campo>
            <Campo etiqueta="Anfitriona" nombre="hostName"><input className={INPUT} name="hostName" /></Campo>
            <Campo etiqueta="Ciudad" nombre="ciudad"><input className={INPUT} name="ciudad" required minLength={2} /></Campo>
            <Campo etiqueta="Estado / región" nombre="estadoRegion"><input className={INPUT} name="estadoRegion" /></Campo>
            <Campo etiqueta="País" nombre="pais"><input className={INPUT} name="pais" defaultValue="México" /></Campo>
            <Campo etiqueta="Zona IANA" nombre="timezone"><input className={INPUT} name="timezone" placeholder="America/Tijuana" /></Campo>
            <Campo etiqueta="Tipo" nombre="kind"><select className={INPUT} name="kind" defaultValue="CASA"><option value="CASA">Casa</option><option value="CAFE">Café</option><option value="CENTRO">Centro</option><option value="TEMAZCAL">Temazcal</option><option value="ESTUDIO">Estudio</option></select></Campo>
            <Campo etiqueta="Cupo" nombre="capacidad"><input className={INPUT} name="capacidad" type="number" min={1} max={200} defaultValue={8} /></Campo>
            <Campo etiqueta="Correo de contacto" nombre="contacto"><input className={INPUT} name="contacto" type="email" /></Campo>
            <Campo etiqueta="Teléfono" nombre="telefono"><input className={INPUT} name="telefono" /></Campo>
            <label className="flex items-center gap-2 text-[12px] text-dk-humo"><input type="checkbox" name="verificado" /> Verificada</label>
            <label className="flex items-center gap-2 text-[12px] text-dk-humo"><input type="checkbox" name="esDemo" /> Marcar como demostración</label>
            <div className="sm:col-span-2"><Campo etiqueta="Descripción" nombre="descripcion"><input className={INPUT} name="descripcion" /></Campo></div>
            <div className="flex items-end"><button className={BTN_GOLD} type="submit" disabled={ocupado === "casa-crear"}>Registrar casa</button></div>
          </form>
        </div>

        {panel.casas.length === 0 ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Sin casas registradas. El hub público muestra solo semillas «Ejemplo / Semilla».</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {panel.casas.map((casa) => (
              <li key={casa.id} className="rounded-[22px] border border-dk-linea bg-white/70 p-4 text-[12px] text-dk-humo">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg text-dk-cafe">{casa.nombre}</h3>
                  <span className={`${PILL} ${casa.verificada ? "bg-[#e4efe2] text-[#2c5a34]" : "bg-dk-arena text-dk-oro-tinta"}`}>{casa.estado}</span>
                </div>
                <p className="mt-1">{casa.ciudad}, {casa.estadoRegion} · {casa.pais} · {casa.zona || "zona por confirmar"}</p>
                <p className="mt-1">Anfitriona: {casa.anfitriona || "Por confirmar"} · Cupo {casa.capacidad}</p>
                <p className="mt-1">{casa.esDemo ? "Ejemplo / Semilla" : "Dato real"} · {casa.tipo}</p>
                {!casa.verificada || casa.estado !== "ACTIVE" ? (
                  <button className={`${BTN} mt-3`} type="button" disabled={ocupado === `casa-${casa.id}`} onClick={() => enviar({ entidad: "casa", accion: "actualizar", id: casa.id, datos: { verificado: true, estado: "ACTIVE" } }, `casa-${casa.id}`)}>
                    Verificar y activar
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ------------------------- Experiencias -------------------------- */}
      <div role="tabpanel" id="rh-panel-experiencias" aria-labelledby="rh-tab-experiencias" hidden={tab !== "experiencias"} className="space-y-4">
        <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
          <h2 className="font-display text-xl text-dk-cafe">Nueva experiencia / evento</h2>
          <p className="mt-1 text-[12px] leading-5 text-dk-humo">Ejemplo: Cena en Casa Zen · Rosarito · $750 MXN con copa opcional $150 MXN · cupo 12. La hora se guarda en UTC desde la zona IANA local.</p>
          <form className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const datos: Record<string, unknown> = { practicas: [], necesidades: [] };
            for (const [llave, valor] of fd.entries()) {
              if (typeof valor !== "string" || valor === "") continue;
              if (["capacidad", "precioMXN", "copaMXN"].includes(llave)) datos[llave] = Number(valor);
              else if (llave === "inicio") datos[llave] = new Date(valor).toISOString();
              else datos[llave] = valor;
            }
            datos.esDemo = fd.get("esDemo") === "on";
            void enviar({ entidad: "experiencia", accion: "crear", datos }, "exp-crear");
          }}>
            <Campo etiqueta="Título" nombre="titulo"><input className={INPUT} name="titulo" required minLength={2} placeholder="Cena de conexión · 2 tiempos" /></Campo>
            <Campo etiqueta="Casa" nombre="houseId">
              <select className={INPUT} name="houseId" defaultValue=""><option value="">Sin casa asignada</option>{panel.casas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
            </Campo>
            <Campo etiqueta="Tipo" nombre="kind"><select className={INPUT} name="kind" defaultValue="CENA"><option value="CENA">Cena</option><option value="CAFE">Café</option><option value="CIRCULO">Círculo</option><option value="RETIRO">Retiro</option><option value="TALLER">Taller</option></select></Campo>
            <Campo etiqueta="Ciudad" nombre="ciudad"><input className={INPUT} name="ciudad" required defaultValue="Rosarito" /></Campo>
            <Campo etiqueta="Estado / región" nombre="estadoRegion"><input className={INPUT} name="estadoRegion" defaultValue="Baja California" /></Campo>
            <Campo etiqueta="País" nombre="pais"><input className={INPUT} name="pais" defaultValue="México" /></Campo>
            <Campo etiqueta="Zona IANA" nombre="timezone"><input className={INPUT} name="timezone" defaultValue="America/Tijuana" /></Campo>
            <Campo etiqueta="Fecha y hora local" nombre="inicio"><input className={INPUT} name="inicio" type="datetime-local" /></Campo>
            <Campo etiqueta="Cupo" nombre="capacidad"><input className={INPUT} name="capacidad" type="number" min={1} max={200} defaultValue={12} /></Campo>
            <Campo etiqueta="Precio MXN" nombre="precioMXN"><input className={INPUT} name="precioMXN" type="number" min={0} defaultValue={750} /></Campo>
            <Campo etiqueta="Copa opcional MXN" nombre="copaMXN"><input className={INPUT} name="copaMXN" type="number" min={0} defaultValue={150} /></Campo>
            <Campo etiqueta="Estado" nombre="estado"><select className={INPUT} name="estado" defaultValue="DRAFT"><option value="DRAFT">Borrador</option><option value="PUBLISHED">Publicada</option><option value="CANCELLED">Cancelada</option><option value="COMPLETED">Completada</option></select></Campo>
            <label className="flex items-center gap-2 text-[12px] text-dk-humo"><input type="checkbox" name="esDemo" /> Marcar como demostración</label>
            <div className="sm:col-span-2"><Campo etiqueta="Incluye" nombre="incluye"><input className={INPUT} name="incluye" placeholder="2 tiempos, guía de la anfitriona" /></Campo></div>
            <div className="sm:col-span-2"><Campo etiqueta="Descripción" nombre="descripcion"><input className={INPUT} name="descripcion" /></Campo></div>
            <div className="flex items-end"><button className={BTN_GOLD} type="submit" disabled={ocupado === "exp-crear"}>Crear experiencia</button></div>
          </form>
        </div>

        {panel.experiencias.length === 0 ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Sin experiencias. Publica una para que el hub deje de mostrar semillas en esa ciudad.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {panel.experiencias.map((exp) => (
              <li key={exp.id} className="rounded-[22px] border border-dk-linea bg-white/70 p-4 text-[12px] text-dk-humo">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg text-dk-cafe">{exp.titulo}</h3>
                  <span className={`${PILL} ${exp.estado === "PUBLISHED" ? "bg-[#e4efe2] text-[#2c5a34]" : "bg-dk-arena text-dk-oro-tinta"}`}>{exp.estado}</span>
                </div>
                <p className="mt-1">{exp.casaNombre || "Sin casa"} · {exp.ciudad}, {exp.estadoRegion} · {exp.pais}</p>
                <p className="mt-1">{exp.inicio ? fecha(exp.inicio) : "Fecha por confirmar"} · {exp.zona || "zona por confirmar"}</p>
                <p className="mt-1 font-semibold text-dk-cafe">
                  {exp.precioMXN != null ? `$${exp.precioMXN} MXN` : "Precio por confirmar"}
                  {exp.extraCopaMXN != null ? ` · copa $${exp.extraCopaMXN} MXN` : ""} · {exp.cupoRestante}/{exp.cupoMax} lugares libres
                </p>
                <p className="mt-1">{exp.esDemo ? "Ejemplo / Semilla" : "Dato real"} · {exp.tipo}</p>
                <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const datos: Record<string, unknown> = {};
                  for (const [llave, valor] of fd.entries()) {
                    if (typeof valor !== "string" || valor === "") continue;
                    datos[llave] = ["capacidad", "precioMXN", "copaMXN"].includes(llave) ? Number(valor) : valor;
                  }
                  void enviar({ entidad: "experiencia", accion: "actualizar", id: exp.id, datos }, `exp-${exp.id}`);
                }}>
                  <label className="grid gap-1 text-[10px] uppercase tracking-[.12em] text-dk-oro-tinta">Cupo<input className={INPUT} name="capacidad" type="number" min={1} defaultValue={exp.cupoMax} /></label>
                  <label className="grid gap-1 text-[10px] uppercase tracking-[.12em] text-dk-oro-tinta">Precio<input className={INPUT} name="precioMXN" type="number" min={0} defaultValue={exp.precioMXN ?? 0} /></label>
                  <label className="grid gap-1 text-[10px] uppercase tracking-[.12em] text-dk-oro-tinta">Estado<select className={INPUT} name="estado" defaultValue={exp.estado}><option value="DRAFT">Borrador</option><option value="PUBLISHED">Publicada</option><option value="CANCELLED">Cancelada</option><option value="COMPLETED">Completada</option></select></label>
                  <button className={BTN} type="submit" disabled={ocupado === `exp-${exp.id}`}>Guardar</button>
                </form>
                {exp.estado !== "PUBLISHED" ? (
                  <button className={`${BTN} mt-2`} type="button" disabled={ocupado === `pub-${exp.id}`} onClick={() => enviar({ entidad: "experiencia", accion: "actualizar", id: exp.id, datos: { estado: "PUBLISHED" } }, `pub-${exp.id}`)}>Publicar</button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ------------------------- Solicitudes --------------------------- */}
      <div role="tabpanel" id="rh-panel-solicitudes" aria-labelledby="rh-tab-solicitudes" hidden={tab !== "solicitudes"} className="space-y-4">
        {panel.solicitudes.length === 0 ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Sin solicitudes de casas ni profesionales todavía.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {panel.solicitudes.map((sol) => (
              <li key={sol.id} className="rounded-[22px] border border-dk-linea bg-white/70 p-4 text-[12px] text-dk-humo">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg text-dk-cafe">{sol.nombre}</h3>
                  <span className={`${PILL} ${sol.status === "PENDING" ? "bg-dk-arena text-dk-oro-tinta" : sol.status === "APPROVED" ? "bg-[#e4efe2] text-[#2c5a34]" : "bg-dk-linea/60 text-dk-humo"}`}>{sol.status}</span>
                </div>
                <p className="mt-1">{sol.kind} · {sol.ciudad}, {sol.pais} · {sol.correo}</p>
                <p className="mt-2 leading-5">«{sol.descripcion}»</p>
                <p className="mt-1">{fecha(sol.creadoEn)}{sol.motivo ? ` · Motivo: ${sol.motivo}` : ""}</p>
                {sol.status === "PENDING" ? (
                  <form className="mt-3 space-y-2" onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const motivo = String(fd.get("motivo") || "").trim();
                    const accion = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "rechazar" ? "rechazar" : "aprobar";
                    void enviar({ entidad: "solicitud", accion, id: sol.id, motivo }, `sol-${sol.id}`);
                  }}>
                    <label className="grid gap-1"><span className="text-[10px] uppercase tracking-[.14em] text-dk-oro-tinta">Motivo de la decisión</span><input className={INPUT} name="motivo" required minLength={4} maxLength={240} /></label>
                    <div className="flex flex-wrap gap-2">
                      <button className={BTN} type="submit" name="decision" value="aprobar" disabled={ocupado === `sol-${sol.id}`}>Aprobar</button>
                      <button className={BTN} type="submit" name="decision" value="rechazar" disabled={ocupado === `sol-${sol.id}`}>Rechazar</button>
                    </div>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* --------------------------- Reservas ---------------------------- */}
      <div role="tabpanel" id="rh-panel-reservas" aria-labelledby="rh-tab-reservas" hidden={tab !== "reservas"} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-dk-linea bg-white/70 p-4">
          <div>
            <h2 className="font-display text-xl text-dk-cafe">Cupos reales</h2>
            <p className="text-[12px] text-dk-humo">PENDING y CONFIRMED ocupan lugar; CANCELLED libera el cupo.</p>
          </div>
          <button className={BTN} type="button" disabled={ocupado === "cupos"} onClick={() => enviar({ entidad: "cupos", accion: "recalcular" }, "cupos")}>Recalcular cupos</button>
        </div>
        {panel.cupos.length > 0 ? (
          <ul className="flex flex-wrap gap-2 text-[11px] text-dk-humo">
            {panel.cupos.map((c) => (
              <li key={c.id} className="rounded-full border border-dk-linea bg-white/70 px-3 py-1.5">{c.titulo}: {c.tomados}/{c.capacidad} · {c.cupoRestante} libres</li>
            ))}
          </ul>
        ) : null}

        {panel.reservas.length === 0 ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Sin reservas ni intenciones registradas. El seed no inventa ninguna.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {panel.reservas.map((reserva) => (
              <li key={reserva.id} className="rounded-[22px] border border-dk-linea bg-white/70 p-4 text-[12px] text-dk-humo">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg text-dk-cafe">{reserva.nombre}</h3>
                  <span className={`${PILL} ${reserva.status === "CONFIRMED" ? "bg-[#e4efe2] text-[#2c5a34]" : reserva.status === "CANCELLED" ? "bg-dk-linea/60" : "bg-dk-arena text-dk-oro-tinta"}`}>{reserva.status}</span>
                </div>
                <p className="mt-1">Folio <code>{reserva.folio}</code> · {tituloExp(reserva.experienciaId)}</p>
                <p className="mt-1">{reserva.correo} · {reserva.lugares} lugares{reserva.quiereCopa ? " · con copa" : ""}</p>
                <p className="mt-1">{fecha(reserva.creadoEn)}</p>
                {reserva.status === "PENDING" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className={BTN} type="button" disabled={ocupado === `res-${reserva.id}`} onClick={() => enviar({ entidad: "reserva", accion: "confirmar", id: reserva.id }, `res-${reserva.id}`)}>Confirmar</button>
                    <button className={BTN} type="button" disabled={ocupado === `res-${reserva.id}`} onClick={() => enviar({ entidad: "reserva", accion: "cancelar", id: reserva.id, motivo: "Cancelada desde el panel" }, `res-${reserva.id}`)}>Cancelar</button>
                  </div>
                ) : reserva.status === "CONFIRMED" ? (
                  <button className={`${BTN} mt-3`} type="button" disabled={ocupado === `res-${reserva.id}`} onClick={() => enviar({ entidad: "reserva", accion: "cancelar", id: reserva.id, motivo: "Cancelada desde el panel" }, `res-${reserva.id}`)}>Cancelar</button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ------------------------ Match / Perfiles ----------------------- */}
      <div role="tabpanel" id="rh-panel-match" aria-labelledby="rh-tab-match" hidden={tab !== "match"} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Matches conscientes</h2>
            <p className="mt-1 text-[24px] font-semibold tabular-nums text-dk-cafe">{match.metricas?.mutuos ?? "—"}</p>
            <p className="text-[11px] text-dk-humo">Intereses MUTUAL reales (ambas partes consentieron).</p>
          </div>
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Por intención</h2>
            {match.metricas && match.metricas.porIntencion.length > 0 ? (
              <ul className="mt-2 space-y-1 text-[12px] text-dk-humo">
                {match.metricas.porIntencion.map((x) => (
                  <li key={x.intention} className="flex justify-between gap-2"><span>{x.intention}</span><b className="tabular-nums">{x.total}</b></li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[12px] text-dk-humo">Sin lectura o sin matches todavía.</p>}
          </div>
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Por ciudad</h2>
            {match.metricas && match.metricas.porCiudad.length > 0 ? (
              <ul className="mt-2 space-y-1 text-[12px] text-dk-humo">
                {match.metricas.porCiudad.map((x) => (
                  <li key={x.city} className="flex justify-between gap-2"><span>{x.city}</span><b className="tabular-nums">{x.total}</b></li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[12px] text-dk-humo">Sin lectura o sin matches todavía.</p>}
          </div>
        </div>
        <p className="text-[11px] text-dk-humo">
          {match.disponible ? "Perfiles reales con consentimiento de visibilidad" : "Sin lectura de la tabla de perfiles (aplica el bloque PR 3)"} · Solo agregados: no se muestran notas ni datos de contacto.
        </p>
        {match.perfiles.length === 0 ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Aún no hay perfiles holísticos creados por clientas. Las semillas del mazo viven en código y no se cuentan como personas.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {match.perfiles.map((perfil) => (
              <li key={perfil.id} className="rounded-[22px] border border-dk-linea bg-white/70 p-4 text-[12px] text-dk-humo">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-display text-lg text-dk-cafe">{perfil.displayName}</h3>
                  <span className={`${PILL} ${perfil.isDemo ? "bg-dk-arena text-dk-oro-tinta" : perfil.isDiscoverable ? "bg-[#e4efe2] text-[#2c5a34]" : "bg-dk-linea/60"}`}>
                    {perfil.isDemo ? "Ejemplo / Semilla" : perfil.isDiscoverable ? "Visible" : "Privado"}
                  </span>
                </div>
                <p className="mt-1">{perfil.city || "Ciudad oculta"}{perfil.stateRegion ? `, ${perfil.stateRegion}` : ""} · {perfil.country || "País sin registrar"}</p>
                <p className="mt-1">Intenciones: {perfil.intentions.join(", ") || "—"} · Prácticas: {perfil.practices.join(", ") || "—"}</p>
                <p className="mt-1">{perfil.lifeMoment || "Sin momento de vida"} · {fecha(perfil.creadoEn)}</p>
                <p className="mt-1 break-all text-[11px] text-dk-humo/80">ID de clienta: {perfil.customerId}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={BTN} type="button" disabled={ocupado !== null}
                    onClick={() => enviarMatch(perfil.isDemo ? "desmarcar-demo" : "marcar-demo", perfil.id)}>
                    {perfil.isDemo ? "Desmarcar ejemplo" : "Marcar ejemplo"}
                  </button>
                  <button className={BTN} type="button" disabled={ocupado !== null}
                    onClick={() => enviarMatch("bloquear", perfil.id)}>Bloquear / moderar</button>
                  <button className={BTN} type="button" disabled={ocupado !== null}
                    onClick={() => enviarMatch("desbloquear", perfil.id)}>Desbloquear intereses</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ------------------ Conversaciones / Seguridad (PR 4) ------------------ */}
      <div role="tabpanel" id="rh-panel-seguridad" aria-labelledby="rh-tab-seguridad" hidden={tab !== "seguridad"} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-5">
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Conversaciones activas</h2>
            <p className="mt-1 text-[24px] font-semibold tabular-nums text-dk-cafe">{seguridad?.activas ?? "—"}</p>
            <p className="text-[11px] text-dk-humo">Abiertas tras un Match MUTUAL confirmado.</p>
          </div>
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Conversaciones bloqueadas</h2>
            <p className="mt-1 text-[24px] font-semibold tabular-nums text-dk-cafe">{seguridad?.bloqueadas ?? "—"}</p>
            <p className="text-[11px] text-dk-humo">Cerradas por bloqueo o reporte de una participante.</p>
          </div>
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Mensajes publicados</h2>
            <p className="mt-1 text-[24px] font-semibold tabular-nums text-dk-cafe">{seguridad?.mensajesPublicados ?? "—"}</p>
            <p className="text-[11px] text-dk-humo">Total vivo; el contenido privado no se muestra aquí.</p>
          </div>
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Avisos holísticos</h2>
            <p className="mt-1 text-[24px] font-semibold tabular-nums text-dk-cafe">{seguridad?.notificacionesSinLeer ?? "—"}</p>
            <p className="text-[11px] text-dk-humo">Sin leer {seguridad?.notificacionesSinLeer != null ? `de ${seguridad.notificacionesTotal ?? 0}` : ""} · campana de cada miembro.</p>
          </div>
          <div className="rounded-[22px] border border-dk-linea bg-white/70 p-4">
            <h2 className="font-display text-lg text-dk-cafe">Reportes pendientes</h2>
            <p className="mt-1 text-[24px] font-semibold tabular-nums text-dk-cafe">
              {seguridad?.reportes ? seguridad.reportes.filter((r) => r.status === "PENDING").length : "—"}
            </p>
            <p className="text-[11px] text-dk-humo">Últimos 100 reportes, del más reciente al más antiguo.</p>
          </div>
        </div>
        {!seguridad ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Cargando seguridad…</p>
        ) : !seguridad.ok ? (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">
            La base de mensajería aún no está disponible (aplica después de <code>npx prisma db push</code>). Sin datos no se muestra nada inventado.
          </p>
        ) : seguridad.reportes && seguridad.reportes.length > 0 ? (
          <ul className="grid gap-3">
            {[...seguridad.reportes].sort((a, b) => {
              const pa = a.status === "PENDING" ? 0 : 1;
              const pb = b.status === "PENDING" ? 0 : 1;
              return pa - pb || (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
            }).map((reporte) => (
              <li key={reporte.id} className="rounded-[22px] border border-dk-linea bg-white/70 p-4 text-[12px] text-dk-humo">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-display text-lg text-dk-cafe">{reporte.reason}</h3>
                  <span className={`${PILL} ${reporte.status === "PENDING" ? "bg-dk-arena text-dk-oro-tinta" : reporte.status === "RESOLVED" ? "bg-[#e4efe2] text-[#2c5a34]" : "bg-dk-linea/60"}`}>
                    {reporte.status === "PENDING" ? "Pendiente" : reporte.status === "RESOLVED" ? "Resuelto" : "Descartado"}
                  </span>
                </div>
                {reporte.details ? <p className="mt-1">{reporte.details}</p> : null}
                <p className="mt-1">
                  {fecha(reporte.createdAt)} · conversación: {reporte.conversationId ?? "—"}
                  {reporte.messageId ? ` · mensaje: ${reporte.messageId}` : ""}
                </p>
                <p className="mt-1 break-all text-[11px] text-dk-humo/80">
                  Reporta: {reporte.reporterId} · Reportada: {reporte.reportedCustomerId}
                </p>
                {reporte.status === "PENDING" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className={BTN} type="button" disabled={ocupado !== null}
                      onClick={() => resolverReporte(reporte.id, "RESOLVED")}>Marcar resuelto</button>
                    <button className={BTN} type="button" disabled={ocupado !== null}
                      onClick={() => resolverReporte(reporte.id, "DISMISSED")}>Descartar</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-[22px] border border-dk-linea bg-white/60 p-5 text-sm text-dk-humo">Sin reportes registrados todavía.</p>
        )}
        <p className="text-[11px] text-dk-humo">
          Guardia ADMIN/ENGINEER · solo agregados y estados: nunca se muestran los mensajes privados ni datos de contacto de las participantes.
        </p>
      </div>
    </div>
  );
}
