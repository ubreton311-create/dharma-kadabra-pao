"use client";

/**
 * Chat de una sala de comunidad · PR 6 (isla cliente).
 *
 * Pinta la primera página leída en el servidor y permite enviar y cargar
 * mensajes anteriores contra `/api/holistica/salas/[slug]/mensajes`.
 * Si el filtro previo retiene un mensaje propio (`PENDING`/`HIDDEN`), la
 * autora lo ve marcado con el motivo; nadie más lo recibe. La hora se
 * formatea en la zona IANA de la sala (o la del navegador si no hay dato).
 */
import { useRef, useState, type FormEvent } from "react";
import type { MensajeSalaVista } from "@/lib/holistica/salas";
import { MENSAJE_MAX_CARACTERES } from "@/lib/holistica/salas";

type Props = {
  slug: string;
  zona: string;
  initialMensajes: MensajeSalaVista[];
  initialCursor: string | null;
};

function horaLocal(iso: string, zona: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
      timeZone: zona || undefined,
    }).format(fecha);
  } catch {
    return new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(fecha);
  }
}

export function SalaChat({ slug, zona, initialMensajes, initialCursor }: Props) {
  const [mensajes, setMensajes] = useState<MensajeSalaVista[]>(initialMensajes);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const finRef = useRef<HTMLDivElement>(null);

  async function cargarAnteriores() {
    if (!cursor || cargando) return;
    setCargando(true);
    setError("");
    try {
      const respuesta = await fetch(
        `/api/holistica/salas/${encodeURIComponent(slug)}/mensajes?cursor=${encodeURIComponent(cursor)}&take=30`,
        { cache: "no-store" },
      );
      const datos = (await respuesta.json().catch(() => ({}))) as {
        ok?: boolean; mensajes?: MensajeSalaVista[]; nextCursor?: string | null; error?: string;
      };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? "No pudimos cargar los mensajes anteriores.");
      setMensajes((prev) => [...(datos.mensajes ?? []), ...prev]);
      setCursor(datos.nextCursor ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cargar los mensajes anteriores.");
    } finally {
      setCargando(false);
    }
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const body = texto.trim();
    if (!body || enviando) return;
    setEnviando(true);
    setError("");
    try {
      const respuesta = await fetch(`/api/holistica/salas/${encodeURIComponent(slug)}/mensajes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as {
        ok?: boolean; mensaje?: MensajeSalaVista; error?: string;
      };
      if (!respuesta.ok || !datos.ok || !datos.mensaje) {
        throw new Error(datos.error ?? "No pudimos enviar tu mensaje.");
      }
      const mensaje = datos.mensaje;
      // Un HIDDEN no se muestra como mensaje publicado: la autora ve solo el
      // aviso de moderación, igual que en la mensajería de Match.
      setMensajes((prev) => [...prev, mensaje]);
      setTexto("");
      requestAnimationFrame(() => finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos enviar tu mensaje.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div>
      {cursor ? (
        <button
          type="button"
          onClick={() => void cargarAnteriores()}
          disabled={cargando}
          className="mb-4 inline-flex min-h-[38px] items-center rounded-full border border-dk-linea bg-white/70 px-4 text-[12px] font-semibold text-dk-cafe transition hover:border-dk-oro disabled:opacity-60"
        >
          {cargando ? "Cargando…" : "Ver mensajes anteriores"}
        </button>
      ) : null}

      <div
        className="max-h-[480px] space-y-3 overflow-y-auto rounded-[26px] border border-dk-linea bg-white/60 p-4 sm:p-5"
        role="log"
        aria-live="polite"
        aria-label="Mensajes de la sala"
      >
        {mensajes.length === 0 ? (
          <p className="px-2 py-8 text-center text-[13px] leading-relaxed text-dk-humo" role="status">
            Esta sala está vacía por ahora. Sé la primera en saludar: preséntate con tu ciudad y
            qué práctica te trae.
          </p>
        ) : (
          mensajes.map((m) => (
            <article
              key={m.id}
              className={m.senderIsMe ? "flex flex-col items-end" : "flex flex-col items-start"}
            >
              <div
                className={
                  m.senderIsMe
                    ? "max-w-[85%] rounded-[20px] rounded-br-md bg-dk-oro/25 px-4 py-3"
                    : "max-w-[85%] rounded-[20px] rounded-bl-md bg-dk-crema px-4 py-3"
                }
              >
                <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                  {m.autorDisplayName}
                  {m.status === "PENDING" ? " · En revisión" : ""}
                  {m.status === "HIDDEN" ? " · Oculto por el filtro" : ""}
                </p>
                {m.status !== "HIDDEN" ? (
                  <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed text-dk-cafe">{m.body}</p>
                ) : (
                  <p className="mt-1 text-[13px] leading-relaxed text-dk-humo">
                    Tu mensaje no se publicó porque el filtro detectó datos personales o una amenaza.
                    {m.moderationReason ? ` ${m.moderationReason}` : ""}
                  </p>
                )}
                {m.status === "PENDING" && m.moderationReason ? (
                  <p className="mt-1 text-[12px] leading-relaxed text-dk-humo">{m.moderationReason}</p>
                ) : null}
                <p className="mt-1 text-[11px] text-dk-humo/80">
                  {horaLocal(m.createdAt, zona)}
                  {zona ? " · hora local" : ""}
                </p>
              </div>
            </article>
          ))
        )}
        <div ref={finRef} />
      </div>

      <form onSubmit={enviar} className="mt-4">
        <label className="block text-[12px] font-semibold text-dk-cafe" htmlFor="sala-mensaje">
          Escribir en la sala
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="sala-mensaje"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={MENSAJE_MAX_CARACTERES}
            placeholder="Hola… cuida tus datos: nada de correos ni teléfonos."
            autoComplete="off"
            className="min-h-[44px] flex-1 rounded-full border border-dk-linea bg-white px-4 text-[14px] text-dk-cafe outline-none focus:border-dk-oro"
          />
          <button
            type="submit"
            disabled={enviando || texto.trim().length === 0}
            className="min-h-[44px] shrink-0 rounded-full bg-dk-oro px-5 text-[13px] font-semibold text-dk-cafe transition hover:bg-dk-oro-tinta hover:text-white disabled:opacity-60"
          >
            {enviando ? "Enviando…" : "Enviar"}
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-dk-humo">
          {texto.length}/{MENSAJE_MAX_CARACTERES}. Si tu mensaje trae un correo, teléfono o una
          amenaza, el filtro lo oculta de inmediato y nadie lo recibe.
        </p>
        {error ? (
          <p className="mt-2 text-[12px] font-semibold text-red-800" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </div>
  );
}
