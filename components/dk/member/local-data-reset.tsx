/**
 * Borrar los datos que viven en el dispositivo.
 *
 * La Academia, la Bitácora y la memoria de Cozy se guardan en `localStorage`.
 * Este panel las borra de una en una (o todas) y lo confirma en voz alta. No
 * toca nada del servidor: la cuenta, la membresía y la comunidad siguen igual.
 */

"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { removeStored } from "./storage";

const ITEMS = [
  {
    id: "bitacora",
    label: "Bitácora",
    detail: "Todas las entradas del cuaderno.",
    key: "dk:bitacora:entries:v1",
  },
  {
    id: "academia",
    label: "Avance de Academia",
    detail: "Las lecciones marcadas como vistas.",
    key: "dk:academia:completed:v1",
  },
  {
    id: "cozy",
    label: "Memoria de Cozy",
    detail: "Los temas recordados y el consentimiento.",
    key: "dk:cozy:topics:v1",
  },
  {
    id: "circulos",
    label: "Círculos guardados",
    detail: "Las intenciones que marcaste en el calendario.",
    key: "dk:circles:interest:v1",
  },
] as const;

const COZY_MEMORY_KEY = "dk:cozy:memory:v1";

export function LocalDataReset() {
  const [feedback, setFeedback] = useState<string | null>(null);

  function clear(id: (typeof ITEMS)[number]["id"], label: string) {
    const item = ITEMS.find((entry) => entry.id === id);
    if (!item) return;
    removeStored(item.key);
    if (id === "cozy") removeStored(COZY_MEMORY_KEY);
    setFeedback(`${label}: borrado de este dispositivo.`);
  }

  return (
    <div>
      <ul className="mt-3 divide-y divide-dk-linea/60">
        {ITEMS.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <span className="min-w-0">
              <span className="block text-[12.5px] font-medium text-dk-cafe">{item.label}</span>
              <span className="block text-[11px] text-dk-humo">{item.detail}</span>
            </span>
            <button
              type="button"
              onClick={() => clear(item.id, item.label)}
              className="inline-flex items-center gap-1.5 rounded-full border border-dk-linea bg-white/70 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-humo transition hover:border-[#c8694b]/60 hover:text-[#8a3f28]"
            >
              <Trash2 size={12} aria-hidden="true" /> Borrar
            </button>
          </li>
        ))}
      </ul>
      {feedback ? (
        <p role="status" className="mt-2 text-[11.5px] text-dk-oro-tinta">
          {feedback}
        </p>
      ) : null}
    </div>
  );
}
