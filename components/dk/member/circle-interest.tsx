/**
 * «Guardar intención» de un círculo.
 *
 * En esta fase no hay reserva real (los cupos se abren con la membresía y la
 * agenda de Fase 3), así que el botón hace lo único honesto que puede hacer:
 * guardar en el dispositivo los círculos que te interesan para que la lista
 * siga ahí al volver. No hay llamada al servidor ni promesa de lugar.
 */

"use client";

import { Check, Plus } from "lucide-react";
import { CIRCLES } from "@/lib/member/circles";
import { useStoredJson } from "./storage";

export const CIRCLE_INTEREST_KEY = "dk:circles:interest:v1";

/** Solo slugs del catálogo, sin repetir. */
export function sanitizeInterest(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set(CIRCLES.map((circle) => circle.slug));
  return [...new Set(raw.filter((value): value is string => typeof value === "string" && valid.has(value)))];
}

export function CircleInterest({ slug }: { slug: string }) {
  const { value: saved, ready, save } = useStoredJson<string[]>(
    CIRCLE_INTEREST_KEY,
    sanitizeInterest,
    [],
  );
  const active = saved.includes(slug);

  return (
    <button
      type="button"
      disabled={!ready}
      aria-pressed={active}
      onClick={() => save(active ? saved.filter((item) => item !== slug) : [...saved, slug])}
      className={[
        "inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-[10px] font-semibold uppercase tracking-[.16em] transition",
        active
          ? "border-dk-oro bg-dk-oro/20 text-dk-oro-tinta"
          : "border-dk-linea bg-white/70 text-dk-humo hover:border-dk-oro hover:text-dk-oro-tinta",
        !ready && "opacity-50",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {active ? <Check size={13} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
      {active ? "En tu lista" : "Guardar intención"}
    </button>
  );
}
