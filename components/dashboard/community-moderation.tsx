/**
 * Cola de moderación · dashboard
 *
 * Lista lo que el filtro previo dejó en revisión, lo que está oculto y lo que
 * tiene una apelación abierta. Decidir exige motivo (el servidor lo valida y lo
 * guarda para la autora) y la decisión se aplica con `POST
 * /api/community/moderation/decision`, que ya existe: aquí no hay lógica nueva
 * de moderación, solo la superficie para operarla.
 *
 * Tras decidir se refresca la ruta para que la cola y las cifras cuadren.
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { communityApi } from "@/lib/api-client";
import type { ModerationQueueItemDto } from "@/lib/community/types";

const STATUS_LABEL: Record<ModerationQueueItemDto["status"], { text: string; className: string }> = {
  PENDING: { text: "En revisión", className: "bg-dk-oro/18 text-dk-oro-tinta" },
  HIDDEN: { text: "Oculto", className: "bg-[#f7e8df] text-[#8a3f28]" },
  PUBLISHED: { text: "Publicado", className: "bg-[#e4efe2] text-[#2c5a34]" },
  REMOVED: { text: "Retirado", className: "bg-dk-linea/60 text-dk-humo" },
};

const APPEAL_LABEL: Record<ModerationQueueItemDto["appealStatus"], string | null> = {
  NONE: null,
  REQUESTED: "Apelación abierta",
  UPHELD: "Apelación desestimada",
  OVERTURNED: "Apelación aceptada",
};

const DATE = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Tijuana",
});

function QueueItem({ item }: { item: ModerationQueueItemDto }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function decide(decision: "PUBLISHED" | "PENDING" | "HIDDEN" | "REMOVED") {
    if (!reason.trim()) {
      setError("Escribe el motivo: es lo que verá la autora.");
      return;
    }
    setBusy(decision);
    setError(null);
    const result = await communityApi.moderate({
      targetType: item.targetType,
      targetId: item.targetId,
      decision,
      reason: reason.trim(),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    setDone(
      decision === "PUBLISHED"
        ? "Publicada"
        : decision === "HIDDEN"
          ? "Ocultada"
          : decision === "REMOVED"
            ? "Retirada"
            : "Devuelta a revisión",
    );
    router.refresh();
  }

  async function resolveAppeal(outcome: "UPHELD" | "OVERTURNED") {
    if (!reason.trim()) {
      setError("Escribe el motivo de la resolución: es lo que verá la autora.");
      return;
    }
    setBusy(outcome);
    setError(null);
    const result = await communityApi.resolveModerationAppeal({
      targetType: item.targetType,
      targetId: item.targetId,
      outcome,
      reason: reason.trim(),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    setDone(outcome === "OVERTURNED" ? "Apelación aceptada: vuelve a publicarse" : "Apelación confirmada");
    router.refresh();
  }

  const status = STATUS_LABEL[item.status];
  const appeal = APPEAL_LABEL[item.appealStatus];

  return (
    <li className="rounded-[22px] border border-dk-linea bg-white/70 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.14em] ${status.className}`}>
            {status.text}
          </span>
          <span className="rounded-full bg-dk-arena/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-humo">
            {item.targetType === "POST" ? "Publicación" : "Comentario"}
          </span>
          {appeal ? (
            <span className="rounded-full border border-dk-oro/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
              {appeal}
            </span>
          ) : null}
          {item.openReports > 0 ? (
            <span className="text-[11px] text-dk-humo">{item.openReports} reportes abiertos</span>
          ) : null}
        </div>
        <time dateTime={item.createdAt} className="text-[11px] tabular-nums text-dk-humo">
          {DATE.format(new Date(item.createdAt))}
        </time>
      </div>

      <p className="mt-2 text-[12px] text-dk-humo">
        <span className="font-medium text-dk-cafe">{item.authorName || "Autora sin nombre"}</span>
        {item.moderationReason ? ` · Motivo actual: ${item.moderationReason}` : ""}
      </p>

      <p className="mt-2 line-clamp-3 whitespace-pre-line text-[13px] leading-[1.7] text-dk-cafe">
        {item.body}
      </p>

      <div className="mt-3">
        <label htmlFor={`reason-${item.id}`} className="text-[10px] font-semibold uppercase tracking-[.16em] text-dk-oro-tinta">
          Motivo de la decisión
        </label>
        <input
          id={`reason-${item.id}`}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setDone(null);
          }}
          maxLength={400}
          placeholder="Ej. «Lenguaje hiriente hacia otra miembro»"
          className="mt-1 w-full rounded-xl border border-dk-linea bg-white px-3 py-2 text-[12.5px] text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void decide("PUBLISHED")}
          disabled={busy !== null}
          className="rounded-full border border-dk-oro bg-dk-oro px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-cafe transition hover:brightness-105 disabled:opacity-50"
        >
          {busy === "PUBLISHED" ? "Publicando…" : "Publicar"}
        </button>
        <button
          type="button"
          onClick={() => void decide("HIDDEN")}
          disabled={busy !== null}
          className="rounded-full border border-[#c8694b]/50 bg-white px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-[#8a3f28] transition hover:bg-[#f9ece7] disabled:opacity-50"
        >
          {busy === "HIDDEN" ? "Ocultando…" : "Ocultar"}
        </button>
        <button
          type="button"
          onClick={() => void decide("PENDING")}
          disabled={busy !== null}
          className="rounded-full border border-dk-linea bg-white px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-humo transition hover:border-dk-oro disabled:opacity-50"
        >
          {busy === "PENDING" ? "Guardando…" : "Dejar en revisión"}
        </button>
        <button
          type="button"
          onClick={() => void decide("REMOVED")}
          disabled={busy !== null}
          className="rounded-full border border-[#8a3522]/60 bg-[#8a3522] px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-white transition hover:brightness-110 disabled:opacity-50"
        >
          {busy === "REMOVED" ? "Retirando…" : "Retirar"}
        </button>
        {item.appealStatus === "REQUESTED" ? (
          <>
            <button
              type="button"
              onClick={() => void resolveAppeal("OVERTURNED")}
              disabled={busy !== null}
              className="rounded-full border border-[#2c5a34]/60 bg-[#e4efe2] px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-[#2c5a34] transition hover:brightness-105 disabled:opacity-50"
            >
              {busy === "OVERTURNED" ? "Resolviendo…" : "Aceptar apelación"}
            </button>
            <button
              type="button"
              onClick={() => void resolveAppeal("UPHELD")}
              disabled={busy !== null}
              className="rounded-full border border-dk-linea bg-white px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-dk-humo transition hover:border-dk-oro disabled:opacity-50"
            >
              {busy === "UPHELD" ? "Resolviendo…" : "Confirmar decisión"}
            </button>
          </>
        ) : null}
        {done ? <span className="text-[11px] font-medium text-[#2c5a34]">{done}</span> : null}
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-[11.5px] text-[#8a3f28]">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function CommunityModeration({ items }: { items: ModerationQueueItemDto[] }) {
  if (items.length === 0) {
    return (
      <div className="rounded-[24px] border border-dashed border-dk-oro/45 bg-dk-arena/30 px-6 py-10 text-center">
        <p className="font-display text-xl text-dk-cafe">La cola está vacía</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-dk-humo">
          No hay publicaciones en revisión, ocultas, reportadas ni apelaciones abiertas. El filtro
          previo solo detiene amenazas, datos personales o riesgo alto; lo demás se publica.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <QueueItem key={item.id} item={item} />
      ))}
    </ul>
  );
}
