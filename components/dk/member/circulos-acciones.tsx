/**
 * Acciones de círculos reales · Fase lógica PR B (islas de cliente).
 *
 * Unirse/salir, responder la consigna del día y —para la facilitadora—
 * crear sesiones y consignas. Todo habla con `/api/circles/*` (que vuelve
 * a comprobar sesión, membresía, cupo y rol del lado del servidor) y al
 * terminar refresca la página: lo que se ve es siempre la cuenta real.
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, LogIn, LogOut, Sparkles, Trash2 } from "lucide-react";
import type { EstadoCirculo } from "@/lib/circles/service";

async function pedirJson(url: string, cuerpo?: unknown): Promise<{ ok: boolean; error?: string }> {
  const respuesta = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  }).catch(() => null);
  if (!respuesta) return { ok: false, error: "No pudimos conectar. Intenta de nuevo." };
  const datos = (await respuesta.json().catch(() => null)) as { error?: string } | null;
  return respuesta.ok ? { ok: true } : { ok: false, error: datos?.error ?? "Algo salió mal." };
}

const botonBase =
  "inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-[10px] font-semibold uppercase tracking-[.16em] transition disabled:cursor-not-allowed disabled:opacity-50";
const botonOro = `${botonBase} border-dk-oro bg-dk-oro text-white hover:brightness-105`;
const botonSuave = `${botonBase} border-dk-linea bg-white/70 text-dk-humo hover:border-dk-oro hover:text-dk-oro-tinta`;

/* ------------------------------- unirse / salir ------------------------------ */

export function CircleJoinButton({
  slug,
  estado,
  esMiembro,
  hasMembership,
}: {
  slug: string;
  estado: EstadoCirculo;
  esMiembro: boolean;
  hasMembership: boolean;
}) {
  const router = useRouter();
  const [pendiente, setPendiente] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function actuar(accion: "join" | "leave") {
    setPendiente(true);
    setAviso(null);
    const resultado = await pedirJson(`/api/circles/${slug}/${accion}`);
    setPendiente(false);
    if (!resultado.ok) {
      setAviso(resultado.error ?? "Intenta de nuevo.");
      return;
    }
    router.refresh();
  }

  if (esMiembro) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#bcd8bf] bg-[#e4efe2] px-4 text-[10px] font-semibold uppercase tracking-[.16em] text-[#2c5a34]">
          <Check size={13} aria-hidden="true" /> Ya participas
        </span>
        <button
          type="button"
          className={botonSuave}
          disabled={pendiente}
          onClick={() => void actuar("leave")}
        >
          {pendiente ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <LogOut size={13} aria-hidden="true" />}
          Salir del círculo
        </button>
        {aviso ? (
          <span role="alert" className="w-full text-[12px] text-[#8a3f28]">
            {aviso}
          </span>
        ) : null}
      </span>
    );
  }

  if (!hasMembership) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <a
          href="/mi-cuenta/membresia"
          className={botonSuave}
          aria-label="Unirte a los círculos requiere la membresía anual"
        >
          <LogIn size={13} aria-hidden="true" /> Unirme · requiere membresía
        </a>
      </span>
    );
  }

  if (estado === "COMPLETO" || estado === "CERRADO") {
    return (
      <button type="button" className={botonSuave} disabled>
        {estado === "COMPLETO" ? "Círculo completo" : "Círculo cerrado"}
      </button>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={botonOro}
        disabled={pendiente}
        onClick={() => void actuar("join")}
      >
        {pendiente ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <LogIn size={13} aria-hidden="true" />}
        Unirme al círculo
      </button>
      {aviso ? (
        <span role="alert" className="w-full text-[12px] text-[#8a3f28]">
          {aviso}
        </span>
      ) : null}
    </span>
  );
}

/* ------------------------------ responder consigna --------------------------- */

export function PromptResponder({ slug, promptId, miRespuesta }: { slug: string; promptId: string; miRespuesta: string | null }) {
  const router = useRouter();
  const [texto, setTexto] = useState(miRespuesta ?? "");
  const [pendiente, setPendiente] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  async function guardar() {
    setPendiente(true);
    setAviso(null);
    const resultado = await pedirJson(`/api/circles/${slug}/prompts/${promptId}/respond`, { text: texto });
    setPendiente(false);
    if (!resultado.ok) {
      setAviso({ tipo: "error", texto: resultado.error ?? "No pudimos guardarla." });
      return;
    }
    setAviso({ tipo: "ok", texto: "Tu respuesta quedó guardada en tu círculo." });
    router.refresh();
  }

  return (
    <div className="mt-4">
      <label
        htmlFor={`respuesta-${promptId}`}
        className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta"
      >
        {miRespuesta ? "Tu respuesta (puedes editarla)" : "Tu respuesta en el círculo"}
      </label>
      <textarea
        id={`respuesta-${promptId}`}
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
        maxLength={2000}
        rows={4}
        placeholder="Escribe con calma… lo que compartas aquí se queda en tu círculo."
        className="mt-2 w-full rounded-[18px] border border-dk-linea bg-white/80 px-4 py-3 text-[14px] leading-relaxed text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void guardar()}
          disabled={pendiente || texto.trim().length === 0}
          className={`${botonOro} min-h-[42px]`}
        >
          {pendiente ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
          {miRespuesta ? "Guardar cambios" : "Guardar en mi círculo"}
        </button>
        <span className="text-[11px] text-dk-humo/70">{texto.length}/2000</span>
      </div>
      {aviso ? (
        <p
          role={aviso.tipo === "ok" ? "status" : "alert"}
          aria-live="polite"
          className={`mt-2 text-[12.5px] ${aviso.tipo === "ok" ? "text-[#2c5a34]" : "text-[#8a3f28]"}`}
        >
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}

/* --------------------------- panel de la facilitadora ------------------------ */

/** Hora de pared de un `datetime-local` en una zona IANA → instante UTC (dos pasadas por el cambio de horario). */
function horaLocalEnZonaAUTC(valor: string, timeZone: string): Date | null {
  const coincidencia = valor.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!coincidencia) return null;
  const [, anio, mes, dia, hora, minuto] = coincidencia.map(Number) as unknown as [string, number, number, number, number, number];
  const naive = Date.UTC(anio, mes - 1, dia, hora, minuto);
  const offsetEn = (instante: number) => {
    const partes: Record<string, string> = {};
    for (const parte of new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(new Date(instante))) {
      if (parte.type !== "literal") partes[parte.type] = parte.value;
    }
    const comoUtc = Date.UTC(Number(partes.year), Number(partes.month) - 1, Number(partes.day), Number(partes.hour) % 24, Number(partes.minute));
    return Math.round((comoUtc - instante) / 60000);
  };
  const primera = naive - offsetEn(naive) * 60000;
  return new Date(naive - offsetEn(primera) * 60000);
}

const campoClase =
  "mt-1 w-full rounded-[14px] border border-dk-linea bg-white/80 px-3.5 py-2.5 text-[13.5px] text-dk-cafe placeholder:text-dk-humo/50 focus:border-dk-oro focus:outline-none";
const etiquetaClase = "text-[10px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta";

export function FacilitatorPanel({
  slug,
  timezone,
  hoyKey,
  sesiones,
}: {
  slug: string;
  timezone: string;
  hoyKey: string;
  sesiones: Array<{ id: string; titulo: string; etiqueta: string }>;
}) {
  const router = useRouter();
  const [pendiente, setPendiente] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function crearSesion(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const inicioLocal = String(datos.get("startsAt") ?? "");
    const finLocal = String(datos.get("endsAt") ?? "");
    const inicio = horaLocalEnZonaAUTC(inicioLocal, timezone);
    if (!inicio) return setAviso("Revisa la fecha y hora de inicio.");
    const fin = finLocal ? horaLocalEnZonaAUTC(finLocal, timezone) : null;
    if (fin && fin <= inicio) return setAviso("La hora de término debe ser después del inicio.");
    setPendiente(true);
    setAviso(null);
    const resultado = await pedirJson(`/api/circles/${slug}/sessions`, {
      title: String(datos.get("title") ?? ""),
      notes: String(datos.get("notes") ?? ""),
      startsAt: inicio.toISOString(),
      endsAt: fin ? fin.toISOString() : null,
      modality: String(datos.get("modality") ?? ""),
      meetingUrl: String(datos.get("meetingUrl") ?? ""),
    });
    setPendiente(false);
    if (!resultado.ok) return setAviso(resultado.error ?? "No pudimos crear la sesión.");
    evento.currentTarget.reset();
    router.refresh();
  }

  async function crearPrompt(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setPendiente(true);
    setAviso(null);
    const resultado = await pedirJson(`/api/circles/${slug}/prompts`, {
      text: String(datos.get("text") ?? ""),
      dateKey: String(datos.get("dateKey") ?? ""),
    });
    setPendiente(false);
    if (!resultado.ok) return setAviso(resultado.error ?? "No pudimos crear la consigna.");
    evento.currentTarget.reset();
    router.refresh();
  }

  async function borrarSesion(id: string) {
    setPendiente(true);
    setAviso(null);
    const respuesta = await fetch(`/api/circles/${slug}/sessions/${id}`, { method: "DELETE" }).catch(() => null);
    setPendiente(false);
    if (!respuesta?.ok) {
      setAviso("No pudimos borrar esa sesión.");
      return;
    }
    router.refresh();
  }

  return (
    <section aria-labelledby="dk-facilitadora" className="mt-5 rounded-[24px] border border-dk-oro/50 bg-white/70 px-5 py-5">
      <h2 id="dk-facilitadora" className="font-serif text-[1.15rem] text-dk-cafe">
        Panel de facilitadora
      </h2>
      <p className="mt-1 text-[12.5px] leading-relaxed text-dk-humo">
        Horas en la zona del círculo ({timezone}). El enlace de la sesión solo lo ven las participantes.
      </p>
      {aviso ? (
        <p role="alert" className="mt-2 text-[12.5px] text-[#8a3f28]">
          {aviso}
        </p>
      ) : null}

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <form onSubmit={crearSesion} className="space-y-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">Nueva sesión</h3>
          <div>
            <label htmlFor="fac-titulo" className={etiquetaClase}>Tema (opcional)</label>
            <input id="fac-titulo" name="title" maxLength={120} className={campoClase} placeholder="Ej. Cerrar el ciclo con gratitud" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fac-inicio" className={etiquetaClase}>Inicio *</label>
              <input id="fac-inicio" name="startsAt" type="datetime-local" required className={campoClase} />
            </div>
            <div>
              <label htmlFor="fac-fin" className={etiquetaClase}>Término (opcional)</label>
              <input id="fac-fin" name="endsAt" type="datetime-local" className={campoClase} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fac-modalidad" className={etiquetaClase}>Modalidad</label>
              <select id="fac-modalidad" name="modality" className={campoClase} defaultValue="">
                <option value="">La habitual del círculo</option>
                <option value="En línea">En línea</option>
                <option value="Presencial">Presencial</option>
              </select>
            </div>
            <div>
              <label htmlFor="fac-enlace" className={etiquetaClase}>Enlace (solo participantes)</label>
              <input id="fac-enlace" name="meetingUrl" type="url" maxLength={500} className={campoClase} placeholder="https://…" />
            </div>
          </div>
          <div>
            <label htmlFor="fac-notas" className={etiquetaClase}>Notas (opcional)</label>
            <textarea id="fac-notas" name="notes" maxLength={2000} rows={2} className={campoClase} placeholder="Qué preparar, qué traer…" />
          </div>
          <button type="submit" disabled={pendiente} className={botonOro}>
            {pendiente ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
            Crear sesión
          </button>

          {sesiones.length > 0 ? (
            <ul className="space-y-1.5 pt-1 text-[12.5px] text-dk-humo">
              {sesiones.map((sesion) => (
                <li key={sesion.id} className="flex items-center justify-between gap-2">
                  <span>
                    <span className="text-dk-cafe">{sesion.titulo}</span> · {sesion.etiqueta}
                  </span>
                  <button
                    type="button"
                    onClick={() => void borrarSesion(sesion.id)}
                    disabled={pendiente}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8a3f28] underline-offset-2 hover:underline"
                    aria-label={`Borrar la sesión ${sesion.titulo} (${sesion.etiqueta})`}
                  >
                    <Trash2 size={12} aria-hidden="true" /> Borrar
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>

        <form onSubmit={crearPrompt} className="space-y-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">Nueva consigna</h3>
          <div>
            <label htmlFor="fac-consigna" className={etiquetaClase}>Consigna *</label>
            <textarea id="fac-consigna" name="text" required minLength={3} maxLength={500} rows={3} className={campoClase} placeholder="La pregunta que abre el día…" />
          </div>
          <div>
            <label htmlFor="fac-fecha" className={etiquetaClase}>Día (zona del círculo)</label>
            <input id="fac-fecha" name="dateKey" type="date" defaultValue={hoyKey} className={campoClase} />
          </div>
          <button type="submit" disabled={pendiente} className={botonOro}>
            {pendiente ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
            Crear consigna
          </button>
        </form>
      </div>
    </section>
  );
}
