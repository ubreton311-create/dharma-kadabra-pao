"use client";

/**
 * Bandeja y chat de conversaciones conscientes (PR 4).
 *
 * Cada acción pasa por la API y el servidor comprueba el Match MUTUAL; la UI
 * solo muestra nombre público, ciudad y mensajes publicados (nunca correo,
 * teléfono ni identificadores privados de la otra persona).
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Archive, ArrowLeft, Lock, MessageCircle, Send, ShieldAlert } from "lucide-react";

type Conversacion = {
  id: string;
  intention: string;
  status: "ACTIVE" | "ARCHIVED" | "BLOCKED";
  lastMessageAt: string | null;
  createdAt: string;
  otraPersona: { perfilId: string; displayName: string; city: string } | null;
  ultimoMensaje: { id: string; body: string; senderIsMe: boolean; createdAt: string } | null;
  noLeidos: number;
};

type Mensaje = {
  id: string;
  conversationId: string;
  senderIsMe: boolean;
  body: string;
  status: "PUBLISHED" | "PENDING" | "HIDDEN";
  moderationSignals: string[];
  readAt: string | null;
  createdAt: string;
};

const MOTIVOS = [
  ["ACOSO", "Acoso"],
  ["AMENAZAS", "Amenazas"],
  ["DATOS_PERSONALES", "Datos personales"],
  ["SPAM", "Spam"],
  ["CONTENIDO_INAPROPIADO", "Contenido inapropiado"],
  ["OTRO", "Otro"],
] as const;

const HORA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Tijuana" });

export function ConversacionesConscientes({ initialId = "" }: { initialId?: string }) {
  const [conversaciones, setConversaciones] = useState<Conversacion[]>([]);
  const [activa, setActiva] = useState<string>(initialId);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [motivo, setMotivo] = useState<string>("ACOSO");
  const [detalles, setDetalles] = useState("");
  const [mostrarReporte, setMostrarReporte] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const cargarBandeja = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch("/api/holistica/match/conversaciones", { cache: "no-store" });
      const datos = (await res.json().catch(() => ({}))) as { ok?: boolean; conversaciones?: Conversacion[]; error?: string };
      if (!res.ok || !datos.ok) throw new Error(datos.error ?? "No pudimos cargar tu bandeja.");
      const lista = datos.conversaciones ?? [];
      setConversaciones(lista);
      setActiva((prev) => (prev && lista.some((c) => c.id === prev) ? prev : lista[0]?.id ?? ""));
    } catch (error) {
      setAviso({ tipo: "error", texto: error instanceof Error ? error.message : "No pudimos cargar tu bandeja." });
    } finally {
      setCargando(false);
    }
  }, []);

  const cargarMensajes = useCallback(async (id: string, anterior?: string | null) => {
    if (!id) return;
    const params = new URLSearchParams();
    if (anterior) params.set("cursor", anterior);
    const qs = params.toString() ? `?${params}` : "";
    const res = await fetch(`/api/holistica/match/conversaciones/${encodeURIComponent(id)}/mensajes${qs}`, { cache: "no-store" });
    const datos = (await res.json().catch(() => ({}))) as { ok?: boolean; mensajes?: Mensaje[]; nextCursor?: string | null; error?: string };
    if (!res.ok || !datos.ok) {
      setAviso({ tipo: "error", texto: datos.error ?? "No pudimos leer la conversación." });
      return;
    }
    const pagina = datos.mensajes ?? [];
    setMensajes((prev) => (anterior ? [...pagina, ...prev] : pagina));
    setCursor(datos.nextCursor ?? null);
    if (!anterior) {
      void fetch(`/api/holistica/match/conversaciones/${encodeURIComponent(id)}/acciones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "leer" }),
      }).then(() => void cargarBandeja()).catch(() => {});
    }
  }, [cargarBandeja]);

  useEffect(() => { void cargarBandeja(); }, [cargarBandeja]);
  useEffect(() => {
    setMensajes([]);
    setCursor(null);
    setMostrarReporte(false);
    if (activa) void cargarMensajes(activa);
  }, [activa, cargarMensajes]);

  const seleccionada = conversaciones.find((c) => c.id === activa) ?? null;

  async function accion(body: Record<string, unknown>, exito: string) {
    if (!activa) return;
    setAviso(null);
    try {
      const res = await fetch(`/api/holistica/match/conversaciones/${encodeURIComponent(activa)}/acciones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const datos = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !datos.ok) throw new Error(datos.error ?? "No pudimos completar la acción.");
      setAviso({ tipo: "ok", texto: exito });
      setMostrarReporte(false);
      setDetalles("");
      await cargarBandeja();
    } catch (error) {
      setAviso({ tipo: "error", texto: error instanceof Error ? error.message : "No pudimos completar la acción." });
    }
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!activa || !texto.trim()) return;
    setEnviando(true);
    setAviso(null);
    try {
      const res = await fetch(`/api/holistica/match/conversaciones/${encodeURIComponent(activa)}/mensajes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: texto.trim() }),
      });
      const datos = (await res.json().catch(() => ({}))) as { ok?: boolean; mensaje?: Mensaje; error?: string };
      if (!res.ok || !datos.ok) throw new Error(datos.error ?? "No pudimos enviar el mensaje.");
      if (datos.mensaje) setMensajes((prev) => [...prev, datos.mensaje!]);
      setTexto("");
      await cargarBandeja();
      if (datos.mensaje?.status !== "PUBLISHED") {
        setAviso({ tipo: "error", texto: "Tu mensaje quedó en revisión por el filtro de seguridad; la otra persona no lo verá." });
      }
    } catch (error) {
      setAviso({ tipo: "error", texto: error instanceof Error ? error.message : "No pudimos enviar el mensaje." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] leading-5 text-dk-humo">
          Solo conversas tras un <b>Match consciente</b> (ambas intenciones en MUTUAL). Nunca se muestran correos, teléfonos ni datos privados.
        </p>
        <Link href="/red-holistica#como-funciona" className="text-[11px] font-semibold text-dk-oro-tinta underline underline-offset-4">
          Ir al Match consciente →
        </Link>
      </div>

      {aviso ? (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className={`rounded-2xl border px-4 py-2.5 text-[12px] ${aviso.tipo === "ok" ? "border-[#b9d3b5] bg-[#eef6ec] text-[#2c5a34]" : "border-[#c8694b]/40 bg-[#f9ece8] text-[#8a3522]"}`}>
          {aviso.texto}
        </p>
      ) : null}

      {cargando ? (
        <p className="rounded-[20px] border border-dk-linea bg-white/60 p-6 text-[13px] text-dk-humo">Cargando tu bandeja…</p>
      ) : conversaciones.length === 0 ? (
        <div className="rounded-[20px] border border-dk-linea bg-white/60 p-6">
          <h2 className="font-serif text-xl text-dk-cafe">Aún no hay conversaciones conscientes</h2>
          <p className="mt-2 text-[13px] leading-6 text-dk-humo">
            Esta bandeja se abre únicamente cuando tú y otra persona declaran la misma intención en el Match consciente. Hasta entonces nadie puede escribirte ni leer tus datos de contacto.
          </p>
          <p className="mt-2 text-[13px] leading-6 text-dk-cafe">
            Cuando tengas un match recíproco podrán conversar aquí.
          </p>
          <Link href="/red-holistica#match" className="mt-3 inline-flex min-h-[38px] items-center rounded-full border border-dk-oro/60 bg-dk-oro/20 px-4 text-[11px] font-semibold text-dk-oro-tinta">
            Ir al Match holístico
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-[20px] border border-dk-linea bg-white/70 p-2" aria-label="Bandeja de conversaciones">
            <ul className="space-y-1">
              {conversaciones.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => { setActiva(c.id); setAviso(null); }}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${activa === c.id ? "border-dk-oro/60 bg-dk-oro/15" : "border-transparent hover:bg-dk-arena/60"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold text-dk-cafe">{c.otraPersona?.displayName ?? "Persona de la red"}</span>
                      {c.noLeidos > 0 ? <span className="rounded-full bg-dk-oro px-1.5 text-[10px] font-bold text-dk-cafe">{c.noLeidos}</span> : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-dk-humo">{c.ultimoMensaje?.body || "Sin mensajes todavía"}</p>
                    <p className="mt-1 text-[9.5px] uppercase tracking-[.14em] text-dk-oro-tinta">
                      {c.intention} · {c.status === "BLOCKED" ? "Bloqueada" : c.status === "ARCHIVED" ? "Archivada" : "Activa"}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <section className="flex min-h-[420px] flex-col rounded-[20px] border border-dk-linea bg-white/70" aria-label="Conversación">
            {seleccionada ? (
              <>
                <header className="flex flex-wrap items-center gap-2 border-b border-dk-linea px-4 py-3">
                  <button type="button" onClick={() => setActiva("")} className="lg:hidden" aria-label="Volver a la bandeja">
                    <ArrowLeft size={16} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-lg text-dk-cafe">{seleccionada.otraPersona?.displayName ?? "Persona de la red"}</h2>
                    <p className="text-[10.5px] text-dk-humo">
                      Intención «{seleccionada.intention}»{seleccionada.otraPersona?.city ? ` · ${seleccionada.otraPersona.city}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className="rounded-full border border-dk-linea px-2.5 py-1 text-[10px] font-semibold text-dk-humo hover:border-dk-oro" onClick={() => void accion({ accion: seleccionada.status === "ARCHIVED" ? "restaurar" : "archivar" }, seleccionada.status === "ARCHIVED" ? "Conversación restaurada." : "Conversación archivada.")}>
                      <Archive size={11} className="mr-1 inline" aria-hidden="true" />
                      {seleccionada.status === "ARCHIVED" ? "Restaurar" : "Archivar"}
                    </button>
                    <button type="button" className="rounded-full border border-dk-linea px-2.5 py-1 text-[10px] font-semibold text-dk-humo hover:border-[#c8694b]" onClick={() => setMostrarReporte((v) => !v)}>
                      <ShieldAlert size={11} className="mr-1 inline" aria-hidden="true" />
                      Reportar
                    </button>
                    <button type="button" className="rounded-full border border-dk-linea px-2.5 py-1 text-[10px] font-semibold text-dk-humo hover:border-[#c8694b]" onClick={() => { if (window.confirm("¿Bloquear esta conversación? No podrán volver a escribirse.")) void accion({ accion: "bloquear" }, "Conversación bloqueada."); }}>
                      <Lock size={11} className="mr-1 inline" aria-hidden="true" />
                      Bloquear
                    </button>
                  </div>
                </header>

                {mostrarReporte ? (
                  <form className="space-y-2 border-b border-dk-linea bg-dk-crema/60 px-4 py-3" onSubmit={(e) => {
                    e.preventDefault();
                    void accion({ accion: "reportar", reportedCustomerId: "auto", reason: motivo, details: detalles }, "Reporte enviado a seguridad.");
                  }}>
                    <p className="text-[11px] font-semibold text-dk-cafe">Reportar esta conversación</p>
                    <select value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} className="w-full rounded-xl border border-dk-linea bg-white px-3 py-2 text-[12px]">
                      {MOTIVOS.map(([clave, label]) => <option key={clave} value={clave}>{label}</option>)}
                    </select>
                    <textarea value={detalles} onChange={(e) => setDetalles(e.currentTarget.value)} maxLength={500} rows={2} placeholder="Detalles opcionales" className="w-full rounded-xl border border-dk-linea bg-white px-3 py-2 text-[12px]" />
                    <button type="submit" className="rounded-full bg-[#8a3522] px-3.5 py-1.5 text-[11px] font-semibold text-white">Enviar reporte</button>
                  </form>
                ) : null}

                <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
                  {cursor ? (
                    <button type="button" onClick={() => void cargarMensajes(activa, cursor)} className="mx-auto block rounded-full border border-dk-linea px-3 py-1 text-[10px] font-semibold text-dk-oro-tinta">
                      Cargar mensajes anteriores
                    </button>
                  ) : null}
                  {mensajes.length === 0 ? (
                    <p className="py-10 text-center text-[12px] text-dk-humo">El Match consciente está listo. Envía el primer mensaje con calma.</p>
                  ) : mensajes.map((m) => (
                    <div key={m.id} className={`flex ${m.senderIsMe ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-5 ${m.senderIsMe ? "bg-dk-oro/25 text-dk-cafe" : "border border-dk-linea bg-white text-dk-cafe"}`}>
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <p className="mt-1 text-[9.5px] text-dk-humo">{HORA.format(new Date(m.createdAt))}{m.senderIsMe && m.readAt ? " · Leído" : ""}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {seleccionada.status === "BLOCKED" ? (
                  <p className="border-t border-dk-linea px-4 py-3 text-[12px] text-dk-humo">Esta conversación está bloqueada. No se pueden enviar mensajes.</p>
                ) : seleccionada.status === "ARCHIVED" ? (
                  <p className="border-t border-dk-linea px-4 py-3 text-[12px] text-dk-humo">Conversación archivada. Restáurala para volver a escribir.</p>
                ) : (
                  <form onSubmit={(e) => void enviar(e)} className="flex items-center gap-2 border-t border-dk-linea px-3 py-3">
                    <input
                      value={texto}
                      onChange={(e) => setTexto(e.currentTarget.value)}
                      maxLength={800}
                      placeholder="Escribe un mensaje consciente…"
                      aria-label="Mensaje"
                      className="min-w-0 flex-1 rounded-full border border-dk-linea bg-white px-4 py-2 text-[13px] outline-none focus-visible:border-dk-oro"
                    />
                    <button type="submit" disabled={enviando || !texto.trim()} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-dk-oro/30 px-4 text-[11px] font-semibold text-dk-cafe disabled:opacity-50">
                      <Send size={13} aria-hidden="true" /> {enviando ? "Enviando…" : "Enviar"}
                    </button>
                  </form>
                )}
              </>
            ) : (
              <div className="grid flex-1 place-items-center p-6 text-center">
                <div>
                  <MessageCircle size={24} className="mx-auto text-dk-oro-tinta" aria-hidden="true" />
                  <p className="mt-2 font-serif text-lg text-dk-cafe">Elige una conversación</p>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
