"use client";

/**
 * Casilla «compartir de forma anónima» · PR 7B.
 *
 * Apagada por defecto. Solo al marcarla se envía el resultado (claves cortas,
 * sin nombre ni texto libre). Si falla, la herramienta sigue funcionando.
 */
import { useState } from "react";

export function EnvioAnonimo({ toolSlug, resultado }: { toolSlug: string; resultado: string[] }) {
  const [compartir, setCompartir] = useState(false);
  const [estado, setEstado] = useState<"idle" | "guardando" | "guardado" | "error">("idle");

  async function cambiar(marcado: boolean) {
    setCompartir(marcado);
    if (!marcado) {
      setEstado("idle");
      return;
    }
    setEstado("guardando");
    try {
      const res = await fetch("/api/herramientas/resultados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolSlug, compartir: true, resultado }),
      });
      setEstado(res.ok ? "guardado" : "error");
    } catch {
      setEstado("error");
    }
  }

  return (
    <div className="mt-6 border-t border-dk-linea pt-4 text-[13px] text-dk-humo">
      <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={compartir}
          onChange={(e) => void cambiar(e.target.checked)}
          className="mt-1 h-4 w-4 accent-[#7A5A28]"
        />
        <span>
          Compartir mi resultado de forma anónima para mejorar la red. No guardamos tu nombre ni tu correo.
        </span>
      </label>
      <p role="status" aria-live="polite" className="mt-1 text-[12px]">
        {estado === "guardando" ? "Guardando…" : null}
        {estado === "guardado" ? "Gracias. Tu resultado anónimo quedó registrado." : null}
        {estado === "error" ? "No pudimos registrar el resultado. Tu resultado sigue visible aquí." : null}
      </p>
    </div>
  );
}
