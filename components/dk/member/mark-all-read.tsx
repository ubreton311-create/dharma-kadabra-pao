/**
 * «Marcar todo como leído».
 *
 * Reutiliza `PATCH /api/community/notifications` (sin cambios de servidor) y
 * refresca la ruta para que el contador del shell y la lista se actualicen
 * juntos. Si la llamada falla, el aviso se queda como estaba y se dice.
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { communityApi } from "@/lib/api-client";

export function MarkAllRead({ holistic = false }: { holistic?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function markAll() {
    setBusy(true);
    setError(null);
    const result = await communityApi.markNotificationsRead();
    if (holistic) {
      try {
        await fetch("/api/holistica/notificaciones", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" });
      } catch { /* el aviso de la red queda sin leer; se reintenta en el próximo clic */ }
    }
    setBusy(false);
    if (result.ok) {
      router.refresh();
      return;
    }
    setError(result.error.error);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void markAll()}
        disabled={busy}
        className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-dk-linea bg-white/70 px-4 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta disabled:opacity-50"
      >
        <CheckCheck size={13} aria-hidden="true" />
        {busy ? "Marcando…" : "Marcar todo como leído"}
      </button>
      {error ? (
        <p role="alert" className="text-[11px] text-[#8a3f28]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
