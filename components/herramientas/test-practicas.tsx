"use client";

/**
 * Test de prácticas y necesidades · PR 7B.
 *
 * Hasta tres necesidades. El resultado muestra prácticas orientativas y los
 * caminos reales de la red, con un recordatorio de que no es diagnóstico.
 */
import { useState } from "react";
import Link from "next/link";
import { MAXIMO_NECESIDADES, NECESIDADES_TEST, puntuarPracticas } from "@/lib/herramientas/practicas";
import { EnvioAnonimo } from "./envio-anonimo";

export function TestPracticas() {
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const resultado = puntuarPracticas(seleccion);

  function alternar(id: string) {
    setSeleccion((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAXIMO_NECESIDADES) return prev;
      return [...prev, id];
    });
  }

  return (
    <div className="grid gap-8">
      <fieldset>
        <legend className="font-serif text-[18px] text-dk-cafe">
          ¿Qué te pesa más ahora? Elige hasta {MAXIMO_NECESIDADES}.
        </legend>
        <p className="mt-1 text-[13px] text-dk-humo" aria-live="polite">
          {seleccion.length} de {MAXIMO_NECESIDADES} elegidas
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {NECESIDADES_TEST.map((n) => {
            const marcada = seleccion.includes(n.id);
            const bloqueada = !marcada && seleccion.length >= MAXIMO_NECESIDADES;
            return (
              <label
                key={n.id}
                className={`flex min-h-[44px] items-center gap-3 rounded-[14px] border px-3.5 py-2.5 text-[14px] text-dk-cafe ${
                  marcada ? "border-dk-oro bg-dk-oro/15" : "border-dk-linea bg-white/60"
                } ${bloqueada ? "opacity-50" : "cursor-pointer hover:border-dk-oro"}`}
              >
                <input
                  type="checkbox"
                  checked={marcada}
                  disabled={bloqueada}
                  onChange={() => alternar(n.id)}
                  className="h-4 w-4 accent-[#7A5A28]"
                />
                <span>{n.etiqueta}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {resultado ? (
        <section aria-labelledby="practicas-resultado" className="rounded-[24px] border border-dk-oro/60 bg-dk-crema px-6 py-6">
          <h2 id="practicas-resultado" className="font-serif text-[24px] text-dk-cafe">
            Prácticas para empezar
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {resultado.necesidades.map((n) => (
              <div key={n.id} className="rounded-[16px] border border-dk-linea bg-white/70 px-4 py-4">
                <h3 className="font-semibold text-dk-cafe">{n.etiqueta}</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed text-dk-cafe">
                  {n.practicas.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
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
          <p className="mt-4 text-[12.5px] leading-relaxed text-dk-humo">{resultado.nota}</p>
          <EnvioAnonimo toolSlug="test-practicas" resultado={seleccion} />
        </section>
      ) : null}
    </div>
  );
}
