/**
 * Conversación con Cozy · espacio de miembro
 *
 * La interfaz completa de esta fase: burbujas, fuentes citadas y consentimiento
 * de memoria. El motor es local (`lib/member/cozy.ts`): reconoce unos temas,
 * cita contenido real de la plataforma y, cuando no sabe, lo dice. No se llama
 * a `/api/cozy` —el agente de ventas existente queda intacto— y no se inventa
 * ninguna recuperación.
 *
 * Memoria: se guardan **temas**, nunca el texto de la conversación. Apagarla
 * borra lo guardado. Todo vive en `localStorage`.
 */

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles, Trash2 } from "lucide-react";
import {
  COZY_GREETING,
  COZY_STARTERS,
  COZY_TOPIC_LABELS,
  MEMORY_SCOPE,
  cozyReply,
  memoryConsentCopy,
  sanitizeTopics,
  topicLabel,
  type CozyCitation,
} from "@/lib/member/cozy";
import { useStoredJson, removeStored } from "./storage";
import { PanelCrisis, PorQueSugiero } from "./cozy-transparencia";
import type { CozyReason } from "@/lib/cozy/razones";

const MEMORY_KEY = "dk:cozy:memory:v1";
const TOPICS_KEY = "dk:cozy:topics:v1";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  citations: CozyCitation[];
  handoff: boolean;
  /** PR 7A: por qué respondió así, y si es una señal de crisis. */
  reasons?: CozyReason[];
  crisis?: boolean;
}

let counter = 0;
function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

function sanitizeMemory(raw: unknown): boolean {
  return raw === true;
}

export function CozyChat({ ragEnabled }: { ragEnabled: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "saludo", role: "assistant", text: COZY_GREETING, citations: [], handoff: false },
  ]);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const { value: memoryEnabled, ready: memoryReady, save: saveMemory } = useStoredJson<boolean>(
    MEMORY_KEY,
    sanitizeMemory,
    false,
  );
  const { value: topics, ready: topicsReady, save: saveTopics } = useStoredJson<string[]>(
    TOPICS_KEY,
    sanitizeTopics,
    [],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  function send(text: string) {
    const clean = text.trim();
    if (!clean) return;
    const answer = cozyReply(clean, { memoryEnabled });

    setMessages((current) => [
      ...current,
      { id: nextId("yo"), role: "user", text: clean, citations: [], handoff: false },
      {
        id: nextId("cozy"),
        role: "assistant",
        text: answer.reply,
        citations: answer.citations,
        handoff: answer.handoff,
        reasons: answer.reasons,
        crisis: answer.topic === "crisis",
      },
    ]);
    setDraft("");

    if (memoryEnabled && topicLabel(answer.topic)) {
      saveTopics(sanitizeTopics([...topics, answer.topic]));
    }
  }

  function toggleMemory() {
    if (memoryEnabled) {
      saveMemory(false);
      saveTopics([]);
      removeStored(TOPICS_KEY);
    } else {
      saveMemory(true);
    }
    setDraft("");
  }

  const consent = memoryConsentCopy(memoryEnabled);
  const remembered = topics.map((topic) => topicLabel(topic)).filter(Boolean) as string[];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <section
        aria-labelledby="cozy-chat-title"
        className="flex min-h-[560px] flex-col overflow-hidden rounded-[26px] border border-dk-linea bg-white/65"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-dk-linea/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-10 place-items-center rounded-full bg-dk-oro/20 font-serif text-[1.1rem] text-dk-oro-tinta"
            >
              ✦
            </span>
            <div>
              <h2 id="cozy-chat-title" className="font-serif text-[1.15rem] leading-tight text-dk-cafe">
                Cozy
              </h2>
              <p className="text-[11px] text-dk-humo">
                {ragEnabled ? "Responde con fuentes de la casa" : "Vista previa · responde con fuentes de la casa"}
              </p>
            </div>
          </div>
          <span
            className={[
              "rounded-full px-3 py-1 text-[9px] font-semibold uppercase tracking-[.16em]",
              memoryEnabled ? "bg-dk-oro/20 text-dk-oro-tinta" : "bg-dk-arena/80 text-dk-humo",
            ].join(" ")}
          >
            {memoryEnabled ? "Memoria encendida" : "Sin memoria"}
          </span>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
          <ol aria-live="polite" aria-label="Conversación con Cozy" className="space-y-4">
            {messages.map((message) => (
              <li key={message.id} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={[
                    "max-w-[88%] rounded-[20px] px-4 py-3 text-[13.5px] leading-[1.7]",
                    message.role === "user"
                      ? "bg-dk-cafe text-dk-crema"
                      : "border border-dk-linea/80 bg-white text-dk-cafe",
                  ].join(" ")}
                >
                  <p className="whitespace-pre-line">{message.text}</p>

                  {message.citations.length > 0 ? (
                    <div className="mt-3 border-t border-dk-linea/60 pt-3">
                      <p className="text-[9.5px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
                        Fuentes
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {message.citations.map((citation) => (
                          <li key={`${message.id}-${citation.href}-${citation.title}`}>
                            <Link
                              href={citation.href}
                              title={citation.note}
                              className="group flex items-start gap-2 rounded-lg px-2 py-1.5 text-[12px] transition hover:bg-dk-arena/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dk-oro-tinta"
                            >
                              <span className="mt-0.5 shrink-0 text-[9px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                                {citation.source}
                              </span>
                              <span className="min-w-0">
                                <span className="block font-medium text-dk-cafe group-hover:text-dk-oro-tinta">
                                  {citation.title}
                                </span>
                                <span className="block text-[11px] leading-snug text-dk-humo">{citation.note}</span>
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {message.crisis ? (
                    <div className="mt-3">
                      <PanelCrisis />
                    </div>
                  ) : null}

                  {message.reasons && message.reasons.length > 0 ? (
                    <PorQueSugiero razones={message.reasons} />
                  ) : null}

                  {message.handoff ? (
                    <p className="mt-3 rounded-lg bg-dk-arena/60 px-3 py-2 text-[11.5px] leading-relaxed text-dk-humo">
                      Si quieres hablarlo con una persona,{" "}
                      <Link href="/paola" className="font-semibold text-dk-oro-tinta underline underline-offset-2">
                        aquí está el contacto de Paola
                      </Link>
                      . Si hay peligro inmediato, marca{" "}
                      <a href="tel:911" className="font-semibold text-dk-oro-tinta underline underline-offset-2">
                        911
                      </a>
                      .
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
          <div ref={endRef} />
        </div>

        {messages.length === 1 ? (
          <div className="border-t border-dk-linea/60 px-4 py-3 sm:px-5">
            <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
              Para empezar
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COZY_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => send(starter)}
                  className="rounded-full border border-dk-linea bg-white/80 px-3.5 py-2 text-left text-[11.5px] leading-snug text-dk-cafe transition hover:border-dk-oro hover:text-dk-oro-tinta"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            send(draft);
          }}
          className="flex items-end gap-2 border-t border-dk-linea/70 bg-white/70 px-4 py-3 sm:px-5"
        >
          <label htmlFor="cozy-input" className="sr-only">
            Escribe tu pregunta para Cozy
          </label>
          <textarea
            id="cozy-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send(draft);
              }
            }}
            rows={1}
            maxLength={600}
            placeholder="Escribe tu pregunta…"
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-[16px] border border-dk-linea bg-dk-crema/60 px-4 py-3 text-[13.5px] text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-dk-oro bg-dk-oro text-dk-cafe transition hover:brightness-105 disabled:opacity-40"
            aria-label="Enviar pregunta"
          >
            <ArrowUp size={17} aria-hidden="true" />
          </button>
        </form>
      </section>

      <aside className="space-y-3" aria-label="Memoria y fuentes de Cozy">
        <section className="rounded-[24px] border border-dk-oro/45 bg-[linear-gradient(165deg,rgba(255,255,255,.95),rgba(248,244,238,.9))] px-5 py-5">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">
            <Sparkles size={13} aria-hidden="true" /> Consentimiento de memoria
          </p>
          <h2 className="mt-2 font-serif text-[1.15rem] leading-snug text-dk-cafe">{consent.title}</h2>
          <p className="mt-1.5 text-[12.5px] leading-[1.7] text-dk-humo">{consent.body}</p>

          <button
            type="button"
            role="switch"
            aria-checked={memoryEnabled}
            disabled={!memoryReady}
            onClick={toggleMemory}
            className={[
              "mt-4 flex w-full items-center justify-between gap-3 rounded-full border px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[.14em] transition",
              memoryEnabled
                ? "border-dk-oro bg-dk-oro/15 text-dk-oro-tinta"
                : "border-dk-linea bg-white/70 text-dk-humo hover:border-dk-oro",
            ].join(" ")}
          >
            <span>{memoryEnabled ? "Encendida" : "Apagada"}</span>
            <span
              aria-hidden="true"
              className={[
                "relative h-5 w-9 rounded-full transition",
                memoryEnabled ? "bg-dk-oro" : "bg-dk-arena",
              ].join(" ")}
            >
              <span
                className={[
                  "absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-all motion-reduce:transition-none",
                  memoryEnabled ? "left-[18px]" : "left-0.5",
                ].join(" ")}
              />
            </span>
          </button>

          {memoryEnabled && topicsReady ? (
            <div className="mt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo/80">
                Recuerda que hablamos de
              </p>
              {remembered.length > 0 ? (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {remembered.map((label) => (
                    <li
                      key={label}
                      className="rounded-full bg-dk-arena/80 px-2.5 py-1 text-[10.5px] text-dk-humo"
                    >
                      {label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[11.5px] text-dk-humo">
                  Aún nada. Se llenará conforme conversemos.
                </p>
              )}
              {remembered.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    saveTopics([]);
                    removeStored(TOPICS_KEY);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-dk-humo underline underline-offset-4 hover:text-dk-oro-tinta"
                >
                  <Trash2 size={12} aria-hidden="true" /> Olvidar estos temas
                </button>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="rounded-[24px] border border-dk-linea bg-white/55 px-5 py-5">
          <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">
            Qué guarda y qué no
          </p>
          <ul className="mt-3 space-y-2.5">
            {MEMORY_SCOPE.map((item) => (
              <li key={item.label} className="text-[12px] leading-[1.65] text-dk-humo">
                <span
                  className={[
                    "font-semibold",
                    item.label.startsWith("Nunca") ? "text-[#8a3f28]" : "text-dk-cafe",
                  ].join(" ")}
                >
                  {item.label}.
                </span>{" "}
                {item.detail}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3 text-[11.5px]">
            <Link href="/mi-cuenta/privacidad" className="font-semibold text-dk-oro-tinta underline underline-offset-4">
              Ver privacidad
            </Link>
            <Link href="/aviso-de-privacidad" className="text-dk-humo underline underline-offset-4">
              Aviso completo
            </Link>
          </div>
        </section>

        <p className="px-1 text-[11px] leading-[1.7] text-dk-humo/80">
          Cozy no sustituye una sesión ni un diagnóstico.{" "}
          {Object.keys(COZY_TOPIC_LABELS).length} temas reconocidos en esta vista previa.
        </p>
      </aside>
    </div>
  );
}
