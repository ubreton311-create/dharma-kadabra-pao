/**
 * Bitácora · cuaderno de prácticas
 *
 * Escribir, guardar y borrar. Todo ocurre en el dispositivo: no hay llamada al
 * servidor ni copia en la nube. El texto se pinta como texto (React escapa) y
 * lo que se lee de `localStorage` pasa por `sanitizeEntries` antes de mostrarse.
 */

"use client";

import { useState } from "react";
import { PenLine, Trash2 } from "lucide-react";
import {
  JOURNAL_MAX_BODY,
  JOURNAL_MOODS,
  JOURNAL_STORAGE_KEY,
  addEntry,
  entryId,
  journalStreak,
  moodLabel,
  removeEntry,
  sanitizeEntries,
  wordCount,
  type JournalEntry,
} from "@/lib/member/journal";
import { useStoredJson } from "./storage";
import { MemberEmpty, MemberPill, cx } from "./parts";

const DATE_FORMAT = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Tijuana",
});

function formatEntryDate(iso: string): string {
  return DATE_FORMAT.format(new Date(iso));
}

export function JournalView({ prompt }: { prompt: string }) {
  const { value: entries, ready, save } = useStoredJson<JournalEntry[]>(
    JOURNAL_STORAGE_KEY,
    sanitizeEntries,
    [],
  );
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const streak = journalStreak(entries, new Date());
  const words = wordCount(body);

  function submit() {
    const clean = body.trim();
    if (!clean) return;
    const now = new Date();
    const entry: JournalEntry = {
      id: entryId(now),
      createdAt: now.toISOString(),
      prompt,
      body: clean.slice(0, JOURNAL_MAX_BODY),
      mood,
    };
    save(addEntry(entries, entry));
    setBody("");
    setMood(null);
    setFeedback("Guardado en este dispositivo.");
  }

  if (!ready) {
    return (
      <div className="space-y-3" aria-hidden="true">
        <div className="h-44 animate-pulse rounded-[26px] bg-dk-arena/60" />
        <div className="h-28 animate-pulse rounded-[24px] bg-dk-arena/50" />
        <div className="h-28 animate-pulse rounded-[24px] bg-dk-arena/50" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
            <MemberPill>{entries.length} {entries.length === 1 ? "entrada" : "entradas"}</MemberPill>
          </div>
        </div>

        <form
          className="mt-5"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label htmlFor="dk-journal-body" className="sr-only">
            Escribe tu entrada de bitácora
          </label>
          <textarea
            id="dk-journal-body"
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              setFeedback(null);
            }}
            rows={5}
            maxLength={JOURNAL_MAX_BODY}
            placeholder="Empieza por donde estés. Tres líneas bastan…"
            className="w-full resize-y rounded-[18px] border border-dk-linea bg-dk-crema/70 px-4 py-3.5 text-[13.5px] leading-[1.75] text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Ánimo de la entrada">
              {JOURNAL_MOODS.map((option) => {
                const active = mood === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMood(active ? null : option.id)}
                    className={cx(
                      "rounded-full border px-3 py-1.5 text-[10.5px] transition",
                      active
                        ? "border-dk-oro bg-dk-oro/18 text-dk-oro-tinta"
                        : "border-dk-linea bg-white/70 text-dk-humo hover:border-dk-oro/60",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10.5px] tabular-nums text-dk-humo/80">
                {words} {words === 1 ? "palabra" : "palabras"} · {body.length}/{JOURNAL_MAX_BODY}
              </span>
              <button
                type="submit"
                disabled={!body.trim()}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-dk-oro bg-dk-oro px-5 text-[10.5px] font-semibold uppercase tracking-[.16em] text-dk-cafe transition hover:brightness-105 disabled:opacity-40"
              >
                Guardar entrada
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
            confirmClear ? (
              <span className="flex items-center gap-2 text-[11.5px] text-dk-humo">
                ¿Borrar todo? No se puede deshacer.
                <button
                  type="button"
                  onClick={() => {
                    save([]);
                    setConfirmClear(false);
                    setFeedback("Bitácora vacía.");
                  }}
                  className="rounded-full border border-[#c8694b]/50 px-3 py-1 font-semibold text-[#8a3f28]"
                >
                  Sí, borrar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="underline underline-offset-4"
                >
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
            )
          ) : null}
        </div>

        {entries.length === 0 ? (
          <MemberEmpty
            icon={PenLine}
            title="Tu bitácora empieza hoy"
            body="No hay entradas todavía. Escribe sobre la consigna o abre una en blanco; con tres líneas basta para que dentro de un mes veas el hilo."
          />
        ) : (
          <ul className="space-y-2.5">
            {entries.map((entry) => (
              <li key={entry.id}>
                <details className="group rounded-[20px] border border-dk-linea bg-white/60 px-5 py-4 open:bg-white/85">
                  <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 [&::-webkit-details-marker]:hidden">
                    <span className="text-[11px] font-semibold uppercase tracking-[.16em] text-dk-oro-tinta">
                      {formatEntryDate(entry.createdAt)}
                    </span>
                    <span className="flex items-center gap-2">
                      {moodLabel(entry.mood) ? (
                        <span className="rounded-full bg-dk-arena/80 px-2.5 py-0.5 text-[10px] text-dk-humo">
                          {moodLabel(entry.mood)}
                        </span>
                      ) : null}
                      <span className="text-[10.5px] text-dk-humo/70">
                        {wordCount(entry.body)} palabras · abrir
                      </span>
                    </span>
                  </summary>
                  {entry.prompt ? (
                    <p className="mt-3 font-serif text-[13px] italic text-dk-humo">«{entry.prompt}»</p>
                  ) : null}
                  <p className="mt-2 whitespace-pre-line text-[13px] leading-[1.8] text-dk-cafe">
                    {entry.body}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      save(removeEntry(entries, entry.id));
                      setFeedback("Entrada borrada.");
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[.14em] text-dk-humo/80 underline underline-offset-4 hover:text-[#8a3f28]"
                  >
                    <Trash2 size={11} aria-hidden="true" /> Borrar esta entrada
                  </button>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
