/**
 * Bitácora real · Fase lógica PR C (isla de cliente).
 *
 * Lee y escribe contra `/api/journal/*`: las entradas viven en la base,
 * aisladas por cuenta. Al editar una entrada, el guardado es automático
 * (debounce) con estado visible; exportar descarga el JSON completo;
 * borrar una entrada o vaciar todo pide confirmación en dos pasos.
 * Ningún texto sale de esta pantalla hacia otro módulo.
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, PenLine, Trash2 } from "lucide-react";
import { JOURNAL_MOODS, moodLabel } from "@/lib/member/journal";
import { localDateKey } from "@/lib/member/circles";
import { MemberEmpty, MemberPill, cx } from "./parts";

export interface EntradaSerializada {
  id: string;
  title: string;
  prompt: string;
  content: string;
  mood: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  words: number;
}

const DATE_FORMAT = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Tijuana",
});
const HORA_FORMAT = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Tijuana",
});

function palabras(texto: string): number {
  const limpio = texto.trim();
  return limpio ? limpio.split(/\s+/).length : 0;
}

function rachaDe(entries: EntradaSerializada[]): number {
  const dias = new Set(entries.map((e) => localDateKey(new Date(e.createdAt))));
  if (dias.size === 0) return 0;
  let cursor = new Date();
  if (!dias.has(localDateKey(cursor))) cursor = new Date(cursor.getTime() - 86400000);
  if (!dias.has(localDateKey(cursor))) return 0;
  let racha = 0;
  while (dias.has(localDateKey(cursor))) {
    racha += 1;
    cursor = new Date(cursor.getTime() - 86400000);
  }
  return racha;
}

async function pedirJson(url: string, metodo: string, cuerpo?: unknown) {
  const respuesta = await fetch(url, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  }).catch(() => null);
  if (!respuesta) return { ok: false as const, error: "No pudimos conectar. Intenta de nuevo.", datos: null };
  const datos = (await respuesta.json().catch(() => null)) as Record<string, unknown> | null;
  return respuesta.ok
    ? { ok: true as const, error: undefined, datos }
    : { ok: false as const, error: (datos?.error as string) ?? "Algo salió mal.", datos };
}

/* ------------------------------- una entrada -------------------------------- */

function EntradaCard({
  inicial,
  onBorrada,
}: {
  inicial: EntradaSerializada;
  onBorrada: (id: string) => void;
}) {
  const [title, setTitle] = useState(inicial.title);
  const [content, setContent] = useState(inicial.content);
  const [mood, setMood] = useState(inicial.mood);
  const [tagsText, setTagsText] = useState(inicial.tags.join(", "));
  const [estado, setEstado] = useState<"idle" | "guardando" | "guardado" | "error">("idle");
  const [guardadoAt, setGuardadoAt] = useState<string | null>(null);
  const [confirmBorrar, setConfirmBorrar] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sucio = useRef(false);

  // Autosave con debounce: cualquier cambio programa un PATCH.
  useEffect(() => {
    if (!sucio.current) return;
    setEstado("guardando");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const resultado = await pedirJson(`/api/journal/${inicial.id}`, "PATCH", {
        title,
        content,
        mood,
        tags: tagsText,
      });
      if (resultado.ok) {
        setEstado("guardado");
        setGuardadoAt(HORA_FORMAT.format(new Date()));
        const datos = resultado.datos as EntradaSerializada | null;
        if (datos?.tags) setTagsText(datos.tags.join(", "));
        sucio.current = false;
      } else {
        setEstado("error");
      }
    }, 900);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [title, content, mood, tagsText, inicial.id]);

  function marcarCambio() {
    sucio.current = true;
  }

  async function borrar() {
    const resultado = await pedirJson(`/api/journal/${inicial.id}`, "DELETE");
    if (resultado.ok) onBorrada(inicial.id);
    else setEstado("error");
  }

  return (
    <details className="group rounded-[20px] border border-dk-linea bg-white/60 px-5 py-4 open:bg-white/85">
      <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 [&::-webkit-details-marker]:hidden">
        <span className="text-[11px] font-semibold uppercase tracking-[.16em] text-dk-oro-tinta">
          {DATE_FORMAT.format(new Date(inicial.createdAt))}
          {inicial.title ? <span className="ml-2 normal-case tracking-normal text-dk-cafe">· {inicial.title}</span> : null}
        </span>
        <span className="flex items-center gap-2">
          {moodLabel(inicial.mood) ? (
            <span className="rounded-full bg-dk-arena/80 px-2.5 py-0.5 text-[10px] text-dk-humo">{moodLabel(inicial.mood)}</span>
          ) : null}
          <span className="text-[10.5px] text-dk-humo/70">{palabras(inicial.content)} palabras · abrir</span>
        </span>
      </summary>

      {inicial.prompt ? (
        <p className="mt-3 font-serif text-[13px] italic text-dk-humo">«{inicial.prompt}»</p>
      ) : null}
      {inicial.tags.length > 0 ? (
        <p className="mt-1.5 flex flex-wrap gap-1.5">
          {inicial.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-dk-oro/15 px-2 py-0.5 text-[10px] text-dk-oro-tinta">
              {tag}
            </span>
          ))}
        </p>
      ) : null}

      <div className="mt-3 space-y-2.5">
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            marcarCambio();
          }}
          maxLength={120}
          placeholder="Título (opcional)"
          aria-label="Título de la entrada"
          className="w-full rounded-[12px] border border-dk-linea bg-dk-crema/70 px-3 py-2 text-[13px] text-dk-cafe placeholder:text-dk-humo/50 focus:border-dk-oro focus:outline-none"
        />
        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            marcarCambio();
          }}
          rows={5}
          maxLength={20000}
          aria-label="Contenido de la entrada"
          className="w-full resize-y rounded-[14px] border border-dk-linea bg-dk-crema/70 px-3.5 py-3 text-[13.5px] leading-[1.75] text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Ánimo de la entrada">
            {JOURNAL_MOODS.map((opcion) => {
              const activo = mood === opcion.id;
              return (
                <button
                  key={opcion.id}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => {
                    setMood(activo ? "" : opcion.id);
                    marcarCambio();
                  }}
                  className={cx(
                    "rounded-full border px-3 py-1.5 text-[10.5px] transition",
                    activo
                      ? "border-dk-oro bg-dk-oro/18 text-dk-oro-tinta"
                      : "border-dk-linea bg-white/70 text-dk-humo hover:border-dk-oro/60",
                  )}
                >
                  {opcion.label}
                </button>
              );
            })}
          </div>
          <span className="text-[10.5px] tabular-nums text-dk-humo/80">
            {palabras(content)} palabras
          </span>
        </div>

        <input
          value={tagsText}
          onChange={(e) => {
            setTagsText(e.target.value);
            marcarCambio();
          }}
          maxLength={600}
          placeholder="Etiquetas privadas, separadas por comas"
          aria-label="Etiquetas privadas de la entrada"
          className="w-full rounded-[12px] border border-dk-linea bg-dk-crema/70 px-3 py-2 text-[12.5px] text-dk-cafe placeholder:text-dk-humo/50 focus:border-dk-oro focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p aria-live="polite" className="text-[11.5px] text-dk-humo">
            {estado === "guardando" ? "Guardando…" : null}
            {estado === "guardado" ? (
              <span className="inline-flex items-center gap-1 text-[#2c5a34]">
                <Check size={12} aria-hidden="true" /> Guardado{guardadoAt ? ` a las ${guardadoAt}` : ""}
              </span>
            ) : null}
            {estado === "error" ? (
              <span role="alert" className="text-[#8a3f28]">
                No pudimos guardar. Revisa tu conexión e inténtalo de nuevo.
              </span>
            ) : null}
          </p>

          {confirmBorrar ? (
            <span className="flex items-center gap-2 text-[11.5px] text-dk-humo">
              ¿Borrar esta entrada? No se puede deshacer.
              <button
                type="button"
                onClick={() => void borrar()}
                className="rounded-full border border-[#c8694b]/50 px-3 py-1 font-semibold text-[#8a3f28]"
              >
                Sí, borrar
              </button>
              <button type="button" onClick={() => setConfirmBorrar(false)} className="underline underline-offset-4">
                Cancelar
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmBorrar(true)}
              className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[.14em] text-dk-humo/80 underline underline-offset-4 hover:text-[#8a3f28]"
            >
              <Trash2 size={11} aria-hidden="true" /> Borrar esta entrada
            </button>
          )}
        </div>
      </div>
    </details>
  );
}

/* --------------------------------- la vista --------------------------------- */

export function JournalRealView({
  prompt,
  iniciales,
  falloLectura = false,
}: {
  prompt: string;
  iniciales: EntradaSerializada[];
  falloLectura?: boolean;
}) {
  const [entries, setEntries] = useState<EntradaSerializada[]>(iniciales);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [mood, setMood] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const streak = rachaDe(entries);

  async function crear(evento: React.FormEvent) {
    evento.preventDefault();
    const content = body.trim();
    if (!content || guardando) return;
    setGuardando(true);
    setFeedback(null);
    const resultado = await pedirJson("/api/journal", "POST", {
      title,
      prompt,
      content,
      mood,
      tags: tagsText,
    });
    setGuardando(false);
    if (!resultado.ok) {
      setFeedback(resultado.error ?? "No pudimos guardar tu entrada.");
      return;
    }
    const creada = resultado.datos as unknown as EntradaSerializada;
    setEntries((previas) => [creada, ...previas]);
    setBody("");
    setTitle("");
    setMood("");
    setTagsText("");
    setFeedback("Guardada en tu cuenta.");
  }

  async function vaciarTodo() {
    const resultado = await pedirJson("/api/journal", "DELETE");
    setConfirmClear(false);
    if (!resultado.ok) {
      setFeedback(resultado.error ?? "No pudimos vaciar tu bitácora.");
      return;
    }
    setEntries([]);
    setFeedback("Bitácora vacía.");
  }

  return (
    <div className="space-y-4">
      {falloLectura ? (
        <p role="alert" className="rounded-[18px] border border-[#c8694b]/50 bg-[#f7e8df] px-4 py-3 text-[12.5px] text-[#8a3f28]">
          No pudimos leer tus entradas ahora mismo. Tus textos siguen guardados; vuelve en unos minutos.
        </p>
      ) : null}

      <section
        aria-labelledby="dk-consigna"
        className="rounded-[26px] border border-dk-oro/45 bg-[linear-gradient(160deg,rgba(255,255,255,.95),rgba(248,244,238,.9))] px-6 py-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
              <PenLine size={13} aria-hidden="true" /> Consigna de hoy
            </p>
            <h2 id="dk-consigna" className="mt-2 font-serif text-[clamp(1.3rem,2.4vw,1.75rem)] leading-snug text-dk-cafe">
              «{prompt}»
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <MemberPill tone={streak > 0 ? "gold" : "neutral"}>
              {streak > 0 ? `Racha de ${streak} ${streak === 1 ? "día" : "días"}` : "Sin racha aún"}
            </MemberPill>
            <MemberPill>
              {entries.length} {entries.length === 1 ? "entrada" : "entradas"}
            </MemberPill>
          </div>
        </div>

        <form className="mt-5 space-y-2.5" onSubmit={crear}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Título (opcional)"
            aria-label="Título de la entrada nueva"
            className="w-full rounded-[14px] border border-dk-linea bg-dk-crema/70 px-3.5 py-2.5 text-[13px] text-dk-cafe placeholder:text-dk-humo/50 focus:border-dk-oro focus:outline-none"
          />
          <label htmlFor="dk-journal-nueva" className="sr-only">
            Escribe tu entrada de bitácora
          </label>
          <textarea
            id="dk-journal-nueva"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setFeedback(null);
            }}
            rows={5}
            maxLength={20000}
            placeholder="Empieza por donde estés. Tres líneas bastan…"
            className="w-full resize-y rounded-[18px] border border-dk-linea bg-dk-crema/70 px-4 py-3.5 text-[13.5px] leading-[1.75] text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
          />
          <input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            maxLength={600}
            placeholder="Etiquetas privadas, separadas por comas (opcional)"
            aria-label="Etiquetas privadas de la entrada nueva"
            className="w-full rounded-[12px] border border-dk-linea bg-dk-crema/70 px-3 py-2 text-[12.5px] text-dk-cafe placeholder:text-dk-humo/50 focus:border-dk-oro focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Ánimo de la entrada">
              {JOURNAL_MOODS.map((opcion) => {
                const activa = mood === opcion.id;
                return (
                  <button
                    key={opcion.id}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => setMood(activa ? "" : opcion.id)}
                    className={cx(
                      "rounded-full border px-3 py-1.5 text-[10.5px] transition",
                      activa
                        ? "border-dk-oro bg-dk-oro/18 text-dk-oro-tinta"
                        : "border-dk-linea bg-white/70 text-dk-humo hover:border-dk-oro/60",
                    )}
                  >
                    {opcion.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10.5px] tabular-nums text-dk-humo/80">
                {palabras(body)} {palabras(body) === 1 ? "palabra" : "palabras"}
              </span>
              <button
                type="submit"
                disabled={!body.trim() || guardando}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-dk-oro bg-dk-oro px-5 text-[10.5px] font-semibold uppercase tracking-[.16em] text-dk-cafe transition hover:brightness-105 disabled:opacity-40"
              >
                {guardando ? "Guardando…" : "Guardar entrada"}
              </button>
            </div>
          </div>
        </form>

        {feedback ? (
          <p role="status" className="mt-3 text-[11.5px] text-dk-oro-tinta">
            {feedback}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="dk-entradas">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 id="dk-entradas" className="font-serif text-[1.4rem] text-dk-cafe">
            Entradas
          </h2>
          {entries.length > 0 ? (
            <span className="flex flex-wrap items-center gap-3">
              <a
                href="/api/journal/export"
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-dk-oro-tinta underline underline-offset-4 hover:no-underline"
              >
                <Download size={12} aria-hidden="true" /> Exportar JSON
              </a>
              {confirmClear ? (
                <span className="flex items-center gap-2 text-[11.5px] text-dk-humo">
                  ¿Borrar todo? No se puede deshacer.
                  <button
                    type="button"
                    onClick={() => void vaciarTodo()}
                    className="rounded-full border border-[#c8694b]/50 px-3 py-1 font-semibold text-[#8a3f28]"
                  >
                    Sí, borrar todo
                  </button>
                  <button type="button" onClick={() => setConfirmClear(false)} className="underline underline-offset-4">
                    Cancelar
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 text-[11px] text-dk-humo underline underline-offset-4 hover:text-dk-oro-tinta"
                >
                  <Trash2 size={12} aria-hidden="true" /> Borrar todo
                </button>
              )}
            </span>
          ) : null}
        </div>

        {entries.length === 0 ? (
          <MemberEmpty
            icon={PenLine}
            title="Tu bitácora empieza hoy"
            body="No hay entradas todavía. Escribe sobre la consigna o abre una en blanco; con tres líneas basta para que dentro de un mes veas el hilo. Al escribir, se guarda automáticamente en tu cuenta."
          />
        ) : (
          <ul className="space-y-2.5">
            {entries.map((entry) => (
              <li key={entry.id}>
                <EntradaCard
                  inicial={entry}
                  onBorrada={(id) => setEntries((previas) => previas.filter((e) => e.id !== id))}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
