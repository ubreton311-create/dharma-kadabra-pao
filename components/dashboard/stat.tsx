/**
 * Cifras del dashboard · Dharma Kadabra 2027
 *
 * KPI pequeño y accesible: etiqueta en versalitas, número grande en serif y una
 * nota corta que dice de dónde sale el dato. Sin gráficas ni tendencias
 * inventadas: si no hay lectura, se pasa `hint` explicando por qué.
 */

import type { ReactNode } from "react";

export function StatGrid({ children, columns = 4 }: { children: ReactNode; columns?: 3 | 4 | 5 }) {
  // Una cifra por fila en móvil, dos en tablet y `columns` en escritorio.
  const wide = columns === 5 ? " xl:grid-cols-5" : columns === 3 ? " xl:grid-cols-3" : " xl:grid-cols-4";
  // Con cinco columnas las etiquetas largas ocupan dos líneas: se reserva esa
  // altura para que los números queden alineados entre tarjetas.
  const balance = columns === 5 ? " [&>div>p:first-child]:min-h-[2.6em]" : "";
  return <div className={`grid gap-3 sm:grid-cols-2${wide}${balance}`}>{children}</div>;
}

export function Stat({
  label,
  value,
  hint,
  tone = "plain",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "plain" | "gold" | "warn";
}) {
  return (
    <div
      className={[
        "glass-panel px-5 py-4",
        tone === "gold" ? "border-dk-oro/45" : "",
        tone === "warn" ? "border-[#c8694b]/40" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-dk-oro-tinta">{label}</p>
      <p className="mt-1.5 font-display text-[1.9rem] leading-none tabular-nums text-dk-cafe">{value}</p>
      {hint ? <p className="mt-2 text-[11px] leading-snug text-dk-humo">{hint}</p> : null}
    </div>
  );
}
