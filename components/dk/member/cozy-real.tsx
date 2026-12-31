/**
 * Cozy real · Fase lógica PR D (isla de cliente).
 *
 * Conversaciones persistidas en la base (`/api/cozy/conversations/*`) con
 * lista, renombrar, archivar y borrar; envío con respuesta real del
 * proveedor configurado o aviso honesto de degradación. Panel de memoria
 * con consentimiento explícito: activar guarda `consentedAt`; revocar
 * apaga el consentimiento y borra las memorias (confirmación en dos pasos
 * que lo dice en voz alta). Sin flag de memoria, el panel lo declara.
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  Check,
  Loader2,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { MemberPill, cx } from "./parts";
import { PanelPersonalidad } from "./cozy-personalidad";
import { PanelSugerencias } from "./cozy-sugerencias";
import { PanelCrisis, PorQueSugiero } from "./cozy-transparencia";
import type { CozyReason } from "../../../lib/cozy/razones";

interface Conversacion {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  messageCount: number;
}

interface Mensaje {
  id: string;
  role: string;
  content: string;
  provider: string;
  createdAt: string;
}

interface Memoria {
  id: string;
  content: string;
  source: string;
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Consentimiento {
  active: boolean;
  consentedAt: string | null;
  revokedAt: string | null;
  expiresAt: string | null;
}

async function pedir<T>(url: string, metodo: string, cuerpo?: unknown): Promise<{ ok: boolean; datos: T | null; error?: string }> {
  const respuesta = await fetch(url, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  }).catch(() => null);
  if (!respuesta) return { ok: false, datos: null, error: "No pudimos conectar. Intenta de nuevo." };
  const datos = (await respuesta.json().catch(() => null)) as T | { error?: string } | null;
  if (!respuesta.ok) {
    return { ok: false, datos: null, error: (datos as { error?: string })?.error ?? "Algo salió mal." };
  }
  return { ok: true, datos: datos as T };
}

const FECHA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Tijuana" });

/* --------------------------------- memoria ---------------------------------- */

function PanelMemoria({ visible, conCapacidad }: { visible: boolean; conCapacidad: boolean }) {
  const [consentimiento, setConsentimiento] = useState<Consentimiento | null>(null);
  const [memorias, setMemorias] = useState<Memoria[]>([]);
  const [nueva, setNueva] = useState("");
  const [pendiente, setPendiente] = useState(false);
  const [confirmRevocar, setConfirmRevocar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editTexto, setEditTexto] = useState("");

  const cargar = useCallback(async () => {
    if (!visible || !conCapacidad) return;
    const [lista, estado] = await Promise.all([
      pedir<{ memorias: Memoria[]; consentimiento: Consentimiento }>("/api/cozy/memory", "GET"),
      pedir<{ consentimiento: Consentimiento }>("/api/cozy/memory/consent", "GET"),
    ]);
    if (lista.ok && lista.datos) setMemorias(lista.datos.memorias);
    if (estado.ok && estado.datos) setConsentimiento(estado.datos.consentimiento);
  }, [visible, conCapacidad]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function decidir(action: "activate" | "revoke") {
    setPendiente(true);
    setAviso(null);
    const resultado = await pedir<{ consentimiento: Consentimiento }>("/api/cozy/memory/consent", "POST", { action });
    setPendiente(false);
    if (!resultado.ok || !resultado.datos) {
      setAviso(resultado.error ?? "No pudimos guardar tu decisión.");
      return;
    }
    setConsentimiento(resultado.datos.consentimiento);
    setConfirmRevocar(false);
    if (action === "revoke") {
      setMemorias([]);
      setAviso("Memoria desactivada: dejé de usar lo que había guardado y lo borré.");
    } else {
      setAviso("Memoria activada. Desde ahora puedo recordar lo que guardes aquí.");
    }
  }

  async function crear(evento: React.FormEvent) {
    evento.preventDefault();
    const content = nueva.trim();
    if (!content || pendiente) return;
    setPendiente(true);
    const resultado = await pedir<Memoria>("/api/cozy/memory", "POST", { content });
    setPendiente(false);
    if (!resultado.ok || !resultado.datos) {
      setAviso(resultado.error ?? "No pudimos guardar la memoria.");
      return;
    }
    setMemorias((previas) => [resultado.datos as Memoria, ...previas]);
    setNueva("");
  }

  async function guardarEdicion(id: string) {
    setPendiente(true);
    const resultado = await pedir<Memoria>(`/api/cozy/memory/${id}`, "PATCH", { content: editTexto });
    setPendiente(false);
    if (!resultado.ok) {
      setAviso(resultado.error ?? "No pudimos guardar el cambio.");
      return;
    }
    setMemorias((previas) => previas.map((m) => (m.id === id ? { ...m, content: editTexto.trim() } : m)));
    setEditandoId(null);
  }

  async function borrar(id: string) {
    const resultado = await pedir(`/api/cozy/memory/${id}`, "DELETE");
    if (resultado.ok) setMemorias((previas) => previas.filter((m) => m.id !== id));
    else setAviso(resultado.error ?? "No pudimos borrar esa memoria.");
  }

  if (!visible) {
    return (
      <section aria-label="Memoria de Cozy" className="rounded-[24px] border border-dk-linea bg-white/55 px-5 py-5">
        <h2 className="flex items-center gap-2 font-serif text-[1.1rem] text-dk-cafe">
          <Sparkles size={15} aria-hidden="true" className="text-dk-oro-tinta" /> Memoria de Cozy
        </h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-dk-humo">
          La memoria está <strong className="text-dk-cafe">apagada</strong>: Cozy no guarda nada de
          estas conversaciones para recordar después. Cuando el equipo la encienda, podrás
          activarla aquí con tu permiso expreso.
        </p>
      </section>
    );
  }

  if (!conCapacidad) {
    return (
      <section aria-label="Memoria de Cozy" className="rounded-[24px] border border-dk-linea bg-white/55 px-5 py-5">
        <h2 className="flex items-center gap-2 font-serif text-[1.1rem] text-dk-cafe">
          <Sparkles size={15} aria-hidden="true" className="text-dk-oro-tinta" /> Memoria de Cozy
        </h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-dk-humo">
          La memoria consentida es parte de tu membresía anual.{" "}
          <a href="/mi-cuenta/membresia" className="font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline">
            Ver la membresía →
          </a>
        </p>
      </section>
    );
  }

  const activa = consentimiento?.active ?? false;

  return (
    <section aria-label="Memoria de Cozy" className="rounded-[24px] border border-dk-oro/45 bg-white/65 px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-[1.1rem] text-dk-cafe">
            <Sparkles size={15} aria-hidden="true" className="text-dk-oro-tinta" /> Memoria de Cozy
          </h2>
          <p className="mt-1 max-w-[52ch] text-[12px] leading-relaxed text-dk-humo">
            {activa
              ? "Está activada: recordaré solo lo que guardes aquí abajo, y solo en tus conversaciones conmigo."
              : "Está apagada: no guardo ni uso memoria alguna. Actívala solo si quieres que recuerde datos que tú misma guardes."}
          </p>
        </div>
        <MemberPill tone={activa ? "ok" : "neutral"}>{activa ? "Activada" : "Apagada"}</MemberPill>
      </div>

      {aviso ? (
        <p role={aviso.includes("No pudimos") ? "alert" : "status"} aria-live="polite" className="mt-3 text-[12px] text-dk-oro-tinta">
          {aviso}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!activa ? (
          <button
            type="button"
            disabled={pendiente}
            onClick={() => void decidir("activate")}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-dk-oro bg-dk-oro px-5 text-[11px] font-semibold uppercase tracking-[.16em] text-dk-cafe transition hover:brightness-105 disabled:opacity-50"
          >
            {pendiente ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
            Activar memoria
          </button>
        ) : confirmRevocar ? (
          <span className="flex flex-wrap items-center gap-2 text-[12px] text-dk-humo">
            Al revocar, dejo de usar tu memoria y <strong className="text-dk-cafe">borro todo lo guardado</strong>. ¿Segura?
            <button
              type="button"
              disabled={pendiente}
              onClick={() => void decidir("revoke")}
              className="rounded-full border border-[#c8694b]/60 px-3.5 py-1.5 font-semibold text-[#8a3f28] transition hover:bg-[#f7e8df]"
            >
              Sí, revocar y borrar
            </button>
            <button type="button" onClick={() => setConfirmRevocar(false)} className="underline underline-offset-4">
              Cancelar
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmRevocar(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-dk-linea bg-white/70 px-4 text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo transition hover:border-[#c8694b]/60 hover:text-[#8a3f28]"
          >
            <X size={13} aria-hidden="true" /> Revocar consentimiento
          </button>
        )}
      </div>

      {activa ? (
        <div className="mt-4 space-y-3 border-t border-dk-linea pt-4">
          <form onSubmit={crear} className="flex flex-wrap gap-2">
            <label htmlFor="cozy-memoria-nueva" className="sr-only">
              Nueva memoria para Cozy
            </label>
            <input
              id="cozy-memoria-nueva"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              maxLength={500}
              placeholder="Ej. Prefiero preguntas cortas por las mañanas…"
              className="min-w-[200px] flex-1 rounded-[14px] border border-dk-linea bg-dk-crema/70 px-3.5 py-2.5 text-[13px] text-dk-cafe placeholder:text-dk-humo/50 focus:border-dk-oro focus:outline-none"
            />
            <button
              type="submit"
              disabled={!nueva.trim() || pendiente}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-dk-oro bg-dk-oro px-4 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe transition hover:brightness-105 disabled:opacity-40"
            >
              <Plus size={13} aria-hidden="true" /> Guardar
            </button>
          </form>

          {memorias.length === 0 ? (
            <p className="text-[12px] text-dk-humo">Aún no hay memorias guardadas.</p>
          ) : (
            <ul className="space-y-2">
              {memorias.map((memoria) => (
                <li key={memoria.id} className="rounded-[14px] border border-dk-linea/70 bg-white/70 px-3.5 py-2.5">
                  {editandoId === memoria.id ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <input
                        value={editTexto}
                        onChange={(e) => setEditTexto(e.target.value)}
                        maxLength={500}
                        aria-label="Editar memoria"
                        className="min-w-[180px] flex-1 rounded-[10px] border border-dk-linea bg-white px-3 py-1.5 text-[12.5px] text-dk-cafe focus:border-dk-oro focus:outline-none"
                      />
                      <button type="button" disabled={pendiente} onClick={() => void guardarEdicion(memoria.id)} className="text-[11px] font-semibold text-[#2c5a34]">
                        Guardar
                      </button>
                      <button type="button" onClick={() => setEditandoId(null)} className="text-[11px] text-dk-humo underline underline-offset-4">
                        Cancelar
                      </button>
                    </span>
                  ) : (
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12.5px] text-dk-cafe">{memoria.content}</span>
                      <span className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditandoId(memoria.id);
                            setEditTexto(memoria.content);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-dk-oro-tinta underline-offset-2 hover:underline"
                          aria-label={`Editar memoria: ${memoria.content}`}
                        >
                          <Pencil size={11} aria-hidden="true" /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void borrar(memoria.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8a3f28] underline-offset-2 hover:underline"
                          aria-label={`Borrar memoria: ${memoria.content}`}
                        >
                          <Trash2 size={11} aria-hidden="true" /> Borrar
                        </button>
                      </span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}

/* ---------------------------------- la vista --------------------------------- */

export function CozyReal({
  memoriaVisible,
  memoriaConCapacidad,
}: {
  memoriaVisible: boolean;
  memoriaConCapacidad: boolean;
}) {
  const [conversaciones, setConversaciones] = useState<Conversacion[]>([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [activaId, setActivaId] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [borrador, setBorrador] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [renombrandoId, setRenombrandoId] = useState<string | null>(null);
  /* PR 7A: transparencia de la última respuesta (por id de mensaje). */
  const [marcas, setMarcas] = useState<Record<string, { razones: CozyReason[]; crisis: boolean }>>({});
  const [nuevoTitulo, setNuevoTitulo] = useState("");
  const finRef = useRef<HTMLDivElement | null>(null);

  const cargarLista = useCallback(async () => {
    const resultado = await pedir<{ conversaciones: Conversacion[] }>("/api/cozy/conversations", "GET");
    setCargandoLista(false);
    if (resultado.ok && resultado.datos) {
      setConversaciones(resultado.datos.conversaciones);
      return resultado.datos.conversaciones;
    }
    setAviso(resultado.error ?? "No pudimos leer tus conversaciones.");
    return [];
  }, []);

  useEffect(() => {
    void cargarLista();
  }, [cargarLista]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes, enviando]);

  async function abrir(id: string) {
    setActivaId(id);
    setAviso(null);
    const resultado = await pedir<{ messages: Mensaje[] }>(`/api/cozy/conversations/${id}`, "GET");
    if (resultado.ok && resultado.datos) setMensajes(resultado.datos.messages);
    else setAviso(resultado.error ?? "No pudimos abrir esa conversación.");
  }

  async function nuevaConversacion() {
    const resultado = await pedir<Conversacion>("/api/cozy/conversations", "POST", {});
    if (!resultado.ok || !resultado.datos) {
      setAviso(resultado.error ?? "No pudimos crear la conversación.");
      return;
    }
    const creada = resultado.datos;
    setConversaciones((previas) => [creada, ...previas]);
    setActivaId(creada.id);
    setMensajes([]);
  }

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    const content = borrador.trim();
    if (!content || enviando) return;

    let destino = activaId;
    if (!destino) {
      const resultado = await pedir<Conversacion>("/api/cozy/conversations", "POST", {});
      if (!resultado.ok || !resultado.datos) {
        setAviso(resultado.error ?? "No pudimos crear la conversación.");
        return;
      }
      destino = resultado.datos.id;
      setActivaId(destino);
      setConversaciones((previas) => [resultado.datos as Conversacion, ...previas]);
    }

    setEnviando(true);
    setAviso(null);
    const optimista: Mensaje = {
      id: `local-${Date.now()}`,
      role: "user",
      content,
      provider: "",
      createdAt: new Date().toISOString(),
    };
    setMensajes((previos) => [...previos, optimista]);
    setBorrador("");

    const resultado = await pedir<{
      userMessage: Mensaje;
      assistantMessage: Mensaje;
      degradado: boolean;
      crisis?: boolean;
      razones?: CozyReason[];
    }>(
      `/api/cozy/conversations/${destino}/messages`,
      "POST",
      { content },
    );
    setEnviando(false);
    if (!resultado.ok || !resultado.datos) {
      setAviso(resultado.error ?? "No pudimos enviar tu mensaje.");
      setMensajes((previos) => previos.filter((m) => m.id !== optimista.id));
      setBorrador(content);
      return;
    }
    setMensajes((previos) => [
      ...previos.filter((m) => m.id !== optimista.id),
      resultado.datos!.userMessage,
      resultado.datos!.assistantMessage,
    ]);
    setMarcas((previas) => ({
      ...previas,
      [resultado.datos!.assistantMessage.id]: {
        razones: resultado.datos!.razones ?? [],
        crisis: resultado.datos!.crisis === true,
      },
    }));
    void cargarLista();
  }

  async function renombrar(id: string) {
    const titulo = nuevoTitulo.trim();
    if (!titulo) return;
    const resultado = await pedir<Conversacion>(`/api/cozy/conversations/${id}`, "PATCH", { title: titulo });
    setRenombrandoId(null);
    if (resultado.ok) {
      setConversaciones((previas) => previas.map((c) => (c.id === id ? { ...c, title: titulo } : c)));
    } else {
      setAviso(resultado.error ?? "No pudimos renombrar.");
    }
  }

  async function archivar(id: string) {
    const resultado = await pedir(`/api/cozy/conversations/${id}`, "PATCH", { archived: true });
    if (resultado.ok) {
      setConversaciones((previas) => previas.filter((c) => c.id !== id));
      if (activaId === id) {
        setActivaId(null);
        setMensajes([]);
      }
    } else {
      setAviso(resultado.error ?? "No pudimos archivarla.");
    }
  }

  async function borrarConversacion(id: string) {
    const resultado = await pedir(`/api/cozy/conversations/${id}`, "DELETE");
    if (resultado.ok) {
      setConversaciones((previas) => previas.filter((c) => c.id !== id));
      if (activaId === id) {
        setActivaId(null);
        setMensajes([]);
      }
    } else {
      setAviso(resultado.error ?? "No pudimos borrarla.");
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
    <div className="min-w-0 space-y-4">
      <PanelMemoria visible={memoriaVisible} conCapacidad={memoriaConCapacidad} />
      <PanelPersonalidad />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <section aria-labelledby="cozy-lista" className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 id="cozy-lista" className="font-serif text-[1.15rem] text-dk-cafe">
              Tus conversaciones
            </h2>
            <button
              type="button"
              onClick={() => void nuevaConversacion()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-dk-oro bg-dk-oro px-3.5 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-cafe transition hover:brightness-105"
            >
              <Plus size={12} aria-hidden="true" /> Nueva
            </button>
          </div>

          {aviso ? (
            <p role="alert" className="mt-2 rounded-[14px] border border-[#c8694b]/50 bg-[#f7e8df] px-3.5 py-2.5 text-[12px] text-[#8a3f28]">
              {aviso}
            </p>
          ) : null}

          {cargandoLista ? (
            <p className="mt-3 flex items-center gap-2 text-[12px] text-dk-humo" aria-live="polite">
              <Loader2 size={13} className="animate-spin" aria-hidden="true" /> Leyendo tus conversaciones…
            </p>
          ) : conversaciones.length === 0 ? (
            <p className="mt-3 rounded-[18px] border border-dk-linea bg-white/55 px-4 py-4 text-[12.5px] leading-relaxed text-dk-humo">
              Todavía no hay conversaciones. Escribe tu primer mensaje y Cozy empezará una nueva.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {conversaciones.map((conversacion) => (
                <li
                  key={conversacion.id}
                  className={cx(
                    "rounded-[16px] border px-3.5 py-2.5",
                    activaId === conversacion.id
                      ? "border-dk-oro/60 bg-dk-oro/10"
                      : "border-dk-linea bg-white/55",
                  )}
                >
                  {renombrandoId === conversacion.id ? (
                    <span className="flex items-center gap-1.5">
                      <input
                        value={nuevoTitulo}
                        onChange={(e) => setNuevoTitulo(e.target.value)}
                        maxLength={120}
                        aria-label="Nuevo título de la conversación"
                        className="min-w-0 flex-1 rounded-[10px] border border-dk-linea bg-white px-2.5 py-1.5 text-[12.5px] text-dk-cafe focus:border-dk-oro focus:outline-none"
                      />
                      <button type="button" onClick={() => void renombrar(conversacion.id)} className="text-[11px] font-semibold text-[#2c5a34]">
                        Guardar
                      </button>
                      <button type="button" onClick={() => setRenombrandoId(null)} className="text-[11px] text-dk-humo underline underline-offset-4">
                        Cancelar
                      </button>
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void abrir(conversacion.id)}
                        aria-current={activaId === conversacion.id}
                        className="block w-full min-w-0 text-left"
                      >
                        <span className="block truncate text-[13px] font-medium text-dk-cafe">
                          {conversacion.title || "Conversación sin título"}
                        </span>
                        <span className="mt-0.5 block text-[10.5px] text-dk-humo">
                          {FECHA.format(new Date(conversacion.updatedAt))} · {conversacion.messageCount}{" "}
                          {conversacion.messageCount === 1 ? "mensaje" : "mensajes"}
                        </span>
                      </button>
                      <span className="mt-1.5 flex gap-3 text-[10.5px]">
                        <button
                          type="button"
                          onClick={() => {
                            setRenombrandoId(conversacion.id);
                            setNuevoTitulo(conversacion.title);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-dk-oro-tinta underline-offset-2 hover:underline"
                        >
                          <Pencil size={10} aria-hidden="true" /> Renombrar
                        </button>
                        <button
                          type="button"
                          onClick={() => void archivar(conversacion.id)}
                          className="inline-flex items-center gap-1 font-semibold text-dk-humo underline-offset-2 hover:underline"
                        >
                          <Archive size={10} aria-hidden="true" /> Archivar
                        </button>
                        <button
                          type="button"
                          onClick={() => void borrarConversacion(conversacion.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#8a3f28] underline-offset-2 hover:underline"
                        >
                          <Trash2 size={10} aria-hidden="true" /> Borrar
                        </button>
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="cozy-chat-title"
          className="flex min-h-[480px] flex-col overflow-hidden rounded-[26px] border border-dk-linea bg-white/65"
        >
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-dk-linea/70 px-5 py-4">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-dk-oro/20 font-serif text-[1.1rem] text-dk-oro-tinta">
                C
              </span>
              <div>
                <h2 id="cozy-chat-title" className="font-serif text-[1.15rem] leading-tight text-dk-cafe">
                  Cozy
                </h2>
                <p className="text-[11px] text-dk-humo">Acompañamiento virtual · no sustituye a una guía humana</p>
              </div>
            </div>
          </header>

          <div className="max-h-[480px] flex-1 overflow-y-auto px-4 py-5 sm:px-5">
            {mensajes.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-dk-humo">
                Hola, soy Cozy. Puedes contarme una intención, pedirme la siguiente lección o
                preparar una pregunta para tu círculo. Lo que escribas aquí se guarda en tu
                conversación.
              </p>
            ) : (
              <ol aria-live="polite" aria-label="Conversación con Cozy" className="space-y-4">
                {mensajes.map((mensaje) => {
                  const degradado = mensaje.role === "assistant" && mensaje.provider === "local-fallback";
                  const marca = marcas[mensaje.id];
                  const esCrisis = mensaje.role === "assistant" && (mensaje.provider === "crisis-template" || marca?.crisis === true);
                  return (
                    <li key={mensaje.id} className={mensaje.role === "user" ? "flex justify-end" : "flex flex-col items-start"}>
                      <span
                        className={cx(
                          "max-w-[85%] whitespace-pre-line rounded-[18px] px-4 py-3 text-[13.5px] leading-[1.7]",
                          mensaje.role === "user"
                            ? "rounded-br-[6px] bg-dk-oro/20 text-dk-cafe"
                            : degradado
                              ? "rounded-bl-[6px] border border-dk-linea bg-dk-arena/60 text-dk-humo"
                              : "rounded-bl-[6px] bg-dk-crema text-dk-cafe",
                        )}
                      >
                        {mensaje.content}
                        {degradado ? (
                          <span className="mt-1.5 block text-[10px] font-semibold uppercase tracking-[.12em] text-dk-humo/80">
                            Cozy no pudo responder ahora
                          </span>
                        ) : null}
                      </span>
                      {esCrisis ? (
                        <div className="mt-3 max-w-[85%]">
                          <PanelCrisis />
                        </div>
                      ) : null}
                      {mensaje.role === "assistant" && marca && marca.razones.length > 0 ? (
                        <PorQueSugiero razones={marca.razones} />
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
            {enviando ? (
              <p className="mt-3 flex items-center gap-2 text-[12px] text-dk-humo" aria-live="polite">
                <Loader2 size={13} className="animate-spin" aria-hidden="true" /> Cozy está pensando…
              </p>
            ) : null}
            <div ref={finRef} />
          </div>

          <form onSubmit={enviar} className="border-t border-dk-linea/70 px-4 py-3.5 sm:px-5">
            <label htmlFor="cozy-input" className="sr-only">
              Escribe tu mensaje para Cozy
            </label>
            <div className="flex items-end gap-2">
              <textarea
                id="cozy-input"
                value={borrador}
                onChange={(e) => setBorrador(e.target.value)}
                rows={2}
                maxLength={4000}
                placeholder="Escribe con calma…"
                className="min-w-0 flex-1 resize-none rounded-[16px] border border-dk-linea bg-dk-crema/70 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-dk-cafe placeholder:text-dk-humo/50 focus:border-dk-oro focus:outline-none"
              />
              <button
                type="submit"
                disabled={!borrador.trim() || enviando}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-dk-oro bg-dk-oro px-4 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe transition hover:brightness-105 disabled:opacity-40"
              >
                {enviando ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Send size={13} aria-hidden="true" />}
                Enviar
              </button>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-dk-humo/80">
              Cozy es un acompañamiento virtual: no diagnostica ni sustituye a una guía humana. Si
              necesitas a una persona, escríbenos desde el espacio de contacto.
            </p>
          </form>
        </section>
      </div>
    </div>
    <aside className="min-w-0 xl:sticky xl:top-[110px] xl:self-start">
      <PanelSugerencias />
    </aside>
    </div>
  );
}
