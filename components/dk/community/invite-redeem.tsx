/**
 * Canje de invitación · Fase 2 Comunidad 2027 (Apéndice §3).
 *
 * La clienta llega desde el enlace del correo (`?invitacion=…`). El token no se
 * valida en el navegador: se envía al servidor, que comprueba vigencia, uso y
 * que el correo sea el invitado.
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import { communityApi } from "@/lib/api-client";

export function InviteRedeem({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function redeem() {
    if (state !== "idle") return;
    setState("sending");
    setError(null);
    const result = await communityApi.redeemInvite(token);
    if (!result.ok) {
      setState("idle");
      setError(result.error.error);
      return;
    }
    setState("done");
    setMessage(result.data.message);
  }

  if (!token) {
    return (
      <p role="alert" className="text-[14px] leading-relaxed text-[#8a2f22]">
        Este enlace no trae una invitación. Abre el enlace completo del correo o pide uno nuevo.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[15px] leading-[1.75] text-dk-humo">
        Cada invitación sirve una sola vez y está atada a tu correo. Al aceptarla, tu lugar queda
        reservado; la membresía anual es lo que abre el feed.
      </p>

      {state === "done" ? (
        <div className="rounded-xl border border-dk-oro bg-dk-oro/12 px-4 py-3">
          <p role="status" className="text-[13px] leading-relaxed text-dk-oro-tinta">
            {message}
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={redeem}
          disabled={state === "sending"}
          className="inline-flex min-h-[44px] items-center rounded-full border border-dk-oro bg-dk-oro px-6 text-[11px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105 disabled:opacity-60"
        >
          {state === "sending" ? "Aceptando…" : "Aceptar invitación"}
        </button>
      )}

      {error ? (
        <p role="alert" className="text-[13px] leading-relaxed text-[#8a2f22]">
          {error}
        </p>
      ) : null}

      <p className="text-[13px] text-dk-humo">
        <Link href="/mi-cuenta/comunidad" className="underline underline-offset-4 hover:text-dk-oro-tinta">
          Ir a la comunidad
        </Link>
        {" · "}
        <Link href="/planes" className="underline underline-offset-4 hover:text-dk-oro-tinta">
          Ver la membresía
        </Link>
      </p>
    </div>
  );
}
