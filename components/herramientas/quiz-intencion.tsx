"use client";

/**
 * Quiz de intención holística · PR 7B.
 *
 * Cinco preguntas de opción cerrada. El resultado sale de `puntuarQuiz` y
 * siempre enlaza a la red real (#match) y a la lista de espera (#lista). Si
 * alguna respuesta falta, no se muestra resultado.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { PREGUNTAS_QUIZ, puntuarQuiz } from "@/lib/herramientas/quiz";
import { EnvioAnonimo } from "./envio-anonimo";

export function QuizIntencion() {
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const resultado = useMemo(() => {
    const completas = PREGUNTAS_QUIZ.every((p) => respuestas[p.id]);
    return completas ? puntuarQuiz(respuestas) : null;
  }, [respuestas]);
  const contestadas = PREGUNTAS_QUIZ.filter((p) => respuestas[p.id]).length;

  return (
    <div className="grid gap-8">
      <p className="text-[13px] text-dk-humo" aria-live="polite">
        {contestadas} de {PREGUNTAS_QUIZ.length} respondidas
      </p>

      <ol className="grid gap-6">
        {PREGUNTAS_QUIZ.map((pregunta, idx) => (
          <li key={pregunta.id}>
            <fieldset className="rounded-[20px] border border-dk-linea bg-white/60 px-5 py-5">
              <legend className="px-1 font-serif text-[18px] text-dk-cafe">
                {idx + 1}. {pregunta.pregunta}
              </legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {pregunta.opciones.map((opcion) => (
                  <label
                    key={opcion.id}
                    className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[14px] border px-3.5 py-2.5 text-[14px] text-dk-cafe transition-colors motion-reduce:transition-none ${
                      respuestas[pregunta.id] === opcion.id
                        ? "border-dk-oro bg-dk-oro/15"
                        : "border-dk-linea bg-dk-crema/60 hover:border-dk-oro"
                    }`}
                  >
                    <input
                      type="radio"
                      name={pregunta.id}
                      value={opcion.id}
                      checked={respuestas[pregunta.id] === opcion.id}
                      onChange={() => setRespuestas((prev) => ({ ...prev, [pregunta.id]: opcion.id }))}
                      className="mt-1 accent-[#7A5A28]"
                    />
                    <span>{opcion.texto}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>

      {resultado ? (
        <section aria-labelledby="quiz-resultado" className="rounded-[24px] border border-dk-oro/60 bg-dk-crema px-6 py-6">
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">Tu intención</p>
          <h2 id="quiz-resultado" className="mt-2 font-serif text-[26px] leading-tight text-dk-cafe">
            {resultado.etiqueta}
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-dk-cafe">{resultado.descripcion}</p>
          <p className="mt-3 text-[12px] text-dk-humo">
            Esto orienta tu búsqueda; no es un perfil psicológico ni define quién eres.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {resultado.ctas.map((cta, i) => (
              <Link
                key={cta.href}
                href={cta.href}
                className={`inline-flex min-h-[44px] items-center rounded-full px-5 text-[11px] font-semibold uppercase tracking-[.14em] ${
                  i === 0
                    ? "border border-dk-oro bg-dk-oro text-dk-cafe hover:brightness-105"
                    : "border border-dk-linea text-dk-cafe hover:border-dk-oro"
                }`}
              >
                {cta.label}
              </Link>
            ))}
          </div>
          <EnvioAnonimo toolSlug="quiz-intencion" resultado={[resultado.intencion]} />
        </section>
      ) : null}
    </div>
  );
}
