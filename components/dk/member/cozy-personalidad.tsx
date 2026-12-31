"use client";

/**
 * «Cómo quieres que te acompañe» · PR 7A.
 *
 * Tono (4 personalidades), concisión, idioma y follow-ups opt-in (apagado por
 * defecto). No toca la memoria: el toggle de memoria sigue en su panel.
 */
import { useEffect, useState } from "react";
import {
  CONCISION_LABELS,
  COZY_CONCISENESS,
  COZY_PREFERENCE_DEFAULT,
  COZY_TONES,
  IDIOMA_LABELS,
  COZY_LANGUAGES,
  TONO_LABELS,
  type CozyPreferenceNormalized,
} from "../../../lib/cozy/preferences";

const DESCRIPCION_TONO: Record<(typeof COZY_TONES)[number], string> = {
  SERENA: "Cálida y no directiva. Acompaña sin dar órdenes.",
  GUIA: "Cercana y conversacional, como una amiga consciente.",
  MAESTRA: "Explica con calma y cita fuentes de la Academia y de Dharma.",
  COACH: "Propone preguntas de acción y compromisos pequeños.",
};

export function PanelPersonalidad() {
  const [preferencia, setPreferencia] = useState<CozyPreferenceNormalized>(COZY_PREFERENCE_DEFAULT);
  const [estado, setEstado] = useState<"cargando" | "listo" | "guardando" | "error">("cargando");
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch("/api/cozy/preferences", { cache: "no-store" })
      .then(async (res) => {
        const datos = (await res.json().catch(() => null)) as { preferencia?: CozyPreferenceNormalized } | null;
        if (!vivo) return;
        if (res.ok && datos?.preferencia) setPreferencia(datos.preferencia);
        setEstado(res.ok ? "listo" : "error");
      })
      .catch(() => vivo && setEstado("error"));
    return () => {
      vivo = false;
    };
  }, []);

  async function guardar(cambio: Partial<CozyPreferenceNormalized>) {
    const previa = preferencia;
    const nueva = { ...preferencia, ...cambio };
    setPreferencia(nueva);
    setEstado("guardando");
    setAviso(null);
    try {
      const res = await fetch("/api/cozy/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cambio),
      });
      const datos = (await res.json().catch(() => null)) as { preferencia?: CozyPreferenceNormalized; error?: string } | null;
      if (!res.ok || !datos?.preferencia) throw new Error(datos?.error ?? "No pudimos guardar.");
      setPreferencia(datos.preferencia);
      setEstado("listo");
    } catch (error) {
      setPreferencia(previa);
      setEstado("error");
      setAviso(error instanceof Error ? error.message : "No pudimos guardar.");
    }
  }

  return (
    <section
      aria-labelledby="cozy-personalidad"
      className="rounded-[24px] border border-dk-linea bg-white/55 px-5 py-5"
    >
      <h2 id="cozy-personalidad" className="font-serif text-[20px] text-dk-cafe">
        Cómo quieres que te acompañe
      </h2>
      <p className="mt-1 text-[12.5px] leading-relaxed text-dk-humo">
        Elige el tono y la extensión de las respuestas. Cozy no cambia sus límites: no es Paola, no diagnostica
        ni decide por ti.
      </p>

      <fieldset className="mt-4" disabled={estado === "cargando"}>
        <legend className="text-[11px] font-semibold uppercase tracking-[.14em] text-dk-humo">Tono</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {COZY_TONES.map((tono) => (
            <label
              key={tono}
              className={`flex min-h-[44px] cursor-pointer gap-3 rounded-[16px] border px-3.5 py-2.5 text-[13px] ${
                preferencia.tone === tono ? "border-dk-oro bg-dk-oro/15" : "border-dk-linea bg-dk-crema/60"
              }`}
            >
              <input
                type="radio"
                name="cozy-tono"
                value={tono}
                checked={preferencia.tone === tono}
                onChange={() => guardar({ tone: tono })}
                className="mt-1 accent-[#7A5A28]"
              />
              <span>
                <span className="block font-semibold text-dk-cafe">{TONO_LABELS[tono]}</span>
                <span className="block text-dk-humo">{DESCRIPCION_TONO[tono]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-[13px] text-dk-cafe">
          <span className="font-semibold">Extensión</span>
          <select
            value={preferencia.conciseness}
            disabled={estado === "cargando"}
            onChange={(e) => guardar({ conciseness: e.target.value as CozyPreferenceNormalized["conciseness"] })}
            className="mt-1.5 min-h-[44px] w-full rounded-[14px] border border-dk-linea bg-dk-crema/70 px-3 text-[13px] focus:border-dk-oro focus:outline-none"
          >
            {COZY_CONCISENESS.map((c) => (
              <option key={c} value={c}>
                {CONCISION_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[13px] text-dk-cafe">
          <span className="font-semibold">Idioma de la conversación</span>
          <select
            value={preferencia.language}
            disabled={estado === "cargando"}
            onChange={(e) => guardar({ language: e.target.value as CozyPreferenceNormalized["language"] })}
            className="mt-1.5 min-h-[44px] w-full rounded-[14px] border border-dk-linea bg-dk-crema/70 px-3 text-[13px] focus:border-dk-oro focus:outline-none"
          >
            {COZY_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {IDIOMA_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 flex items-start justify-between gap-4 rounded-[16px] border border-dk-linea bg-dk-crema/60 px-4 py-3">
        <div>
          <p className="text-[13px] font-semibold text-dk-cafe" id="cozy-followups-titulo">
            Seguimientos suaves
          </p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-dk-humo">
            Cozy puede retomar una práctica en otro momento. Apagado por defecto; solo si lo enciendes.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={preferencia.followupEnabled}
          aria-labelledby="cozy-followups-titulo"
          disabled={estado === "cargando"}
          onClick={() => guardar({ followupEnabled: !preferencia.followupEnabled })}
          className={`relative inline-flex min-h-[44px] min-w-[64px] shrink-0 items-center rounded-full border px-1 transition ${
            preferencia.followupEnabled ? "border-dk-oro bg-dk-oro/40" : "border-dk-linea bg-white"
          }`}
        >
          <span
            className={`h-6 w-6 rounded-full bg-dk-cafe transition-transform ${
              preferencia.followupEnabled ? "translate-x-7" : "translate-x-0"
            } motion-reduce:transition-none`}
            aria-hidden="true"
          />
          <span className="sr-only">{preferencia.followupEnabled ? "Activado" : "Apagado"}</span>
        </button>
      </div>

      <p role="status" aria-live="polite" className="mt-3 text-[12px] text-dk-humo">
        {estado === "guardando" ? "Guardando…" : null}
        {estado === "error" ? aviso ?? "No pudimos cargar o guardar tus preferencias." : null}
        {estado === "listo" ? "Tus preferencias se aplican a tus próximas respuestas." : null}
      </p>
    </section>
  );
}
