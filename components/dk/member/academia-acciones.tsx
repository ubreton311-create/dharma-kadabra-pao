/**
 * Acciones de la Academia real · Fase lógica PR C (islas de cliente).
 *
 * Inscribirse y marcar lecciones hablan con `/api/academia/*`, que vuelve
 * a comprobar sesión, capacidad y propiedad del recurso en el servidor.
 * Al terminar, la página se refresca: el porcentaje que se ve es el que
 * calculó el servidor desde `LessonProgress`.
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Lock } from "lucide-react";
import { cx } from "./parts";

async function pedirJson(url: string, metodo: string, cuerpo?: unknown): Promise<{ ok: boolean; error?: string }> {
  const respuesta = await fetch(url, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  }).catch(() => null);
  if (!respuesta) return { ok: false, error: "No pudimos conectar. Intenta de nuevo." };
  const datos = (await respuesta.json().catch(() => null)) as { error?: string } | null;
  return respuesta.ok ? { ok: true } : { ok: false, error: datos?.error ?? "Algo salió mal." };
}

const botonOro =
  "inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-dk-oro bg-dk-oro px-5 text-[11px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50";

export function EnrollButton({ slug, tieneAcceso, isFree }: { slug: string; tieneAcceso: boolean; isFree: boolean }) {
  const router = useRouter();
  const [pendiente, setPendiente] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!isFree && !tieneAcceso) {
    return (
      <a
        href="/mi-cuenta/membresia"
        className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-dk-linea bg-white/70 px-5 text-[11px] font-semibold uppercase tracking-[.18em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
      >
        <Lock size={12} aria-hidden="true" /> Inscribirme · con membresía
      </a>
    );
  }

  async function inscribirse() {
    setPendiente(true);
    setAviso(null);
    const resultado = await pedirJson(`/api/academia/${slug}/enroll`, "POST");
    setPendiente(false);
    if (!resultado.ok) {
      setAviso(resultado.error ?? "No pudimos inscribirte.");
      return;
    }
    router.refresh();
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" className={botonOro} disabled={pendiente} onClick={() => void inscribirse()}>
        {pendiente ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
        Inscribirme al curso
      </button>
      {aviso ? (
        <span role="alert" className="text-[12px] text-[#8a3f28]">
          {aviso}
        </span>
      ) : null}
    </span>
  );
}

/** Casilla de «completada» de una lección: guarda en el servidor (PUT progress). */
export function LessonToggle({
  courseSlug,
  lessonSlug,
  completada,
  puedeMarcar,
  titulo,
}: {
  courseSlug: string;
  lessonSlug: string;
  completada: boolean;
  puedeMarcar: boolean;
  titulo: string;
}) {
  const router = useRouter();
  const [pendiente, setPendiente] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function alternar() {
    setPendiente(true);
    setAviso(null);
    const resultado = await pedirJson(`/api/academia/${courseSlug}/progress`, "PUT", {
      lessonId: lessonSlug,
      completed: !completada,
    });
    setPendiente(false);
    if (!resultado.ok) {
      setAviso(resultado.error ?? "No pudimos guardar tu avance.");
      return;
    }
    router.refresh();
  }

  return (
    <span className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void alternar()}
        disabled={!puedeMarcar || pendiente}
        aria-pressed={completada}
        aria-label={completada ? `Desmarcar «${titulo}» como completada` : `Marcar «${titulo}» como completada`}
        className={cx(
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-40",
          completada
            ? "border-dk-oro bg-dk-oro text-dk-cafe"
            : "border-dk-linea bg-white text-transparent hover:border-dk-oro/70",
        )}
      >
        {pendiente ? <Loader2 size={11} className="animate-spin" aria-hidden="true" /> : <Check size={12} strokeWidth={3} aria-hidden="true" />}
      </button>
      {aviso ? (
        <span role="alert" className="text-[10.5px] text-[#8a3f28]">
          {aviso}
        </span>
      ) : null}
    </span>
  );
}
