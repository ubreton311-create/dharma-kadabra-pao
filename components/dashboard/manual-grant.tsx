/**
 * Alta manual de membresía · formulario
 *
 * Un correo, una nota opcional y confirmación. La acción de servidor valida
 * todo otra vez (rol, correo, duplicados) y devuelve un mensaje en español que
 * aquí se pinta tal cual: ni códigos ni trazas para la operadora.
 */

"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "../ui/button";
import { EMPTY_GRANT_STATE, grantMembership, type GrantState } from "../../app/dashboard/membresias/actions";

export function ManualGrant() {
  const [state, formAction, pending] = useActionState<GrantState, FormData>(
    grantMembership,
    EMPTY_GRANT_STATE,
  );

  return (
    <form action={formAction} className="space-y-3">
      <div>
        <label htmlFor="grant-email" className="text-[10px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">
          Correo de la clienta
        </label>
        <input
          id="grant-email"
          name="email"
          type="email"
          required
          autoComplete="off"
          placeholder="nombre@correo.com"
          className="mt-1 w-full rounded-xl border border-dk-linea bg-white px-3.5 py-2.5 text-sm text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="grant-note" className="text-[10px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">
          Cómo pagó (opcional)
        </label>
        <input
          id="grant-note"
          name="note"
          maxLength={200}
          placeholder="Ej. «Transferencia BBVA del 12 de enero»"
          className="mt-1 w-full rounded-xl border border-dk-linea bg-white px-3.5 py-2.5 text-sm text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
        />
        <p className="mt-1 text-[11px] leading-snug text-dk-humo">
          Queda en el registro del servidor. El cobro en línea sigue pendiente de Stripe live.
        </p>
      </div>

      <Button type="submit" variant="gold" disabled={pending} className="w-full">
        <KeyRound size={15} aria-hidden="true" />
        {pending ? "Activando…" : "Activar membresía un año"}
      </Button>

      {state.status !== "idle" ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={[
            "rounded-xl px-3.5 py-2.5 text-[12px] leading-relaxed",
            state.status === "ok"
              ? "bg-[#e4efe2] text-[#2c5a34]"
              : "bg-[#f9ece7] text-[#8a3f28]",
          ].join(" ")}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
