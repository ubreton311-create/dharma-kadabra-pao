/**
 * Entrega manual de una capacidad · dashboard de membresías (PR A).
 *
 * Formulario con `useActionState`, igual que el alta manual de membresía:
 * la acción de servidor valida rol, correo, clave, duración y motivo, y
 * devuelve el mensaje en español que aquí se pinta tal cual.
 */

"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "../ui/button";
import {
  EMPTY_GRANT_STATE,
  grantEntitlement,
  type GrantState,
} from "../../app/dashboard/membresias/actions";
import { ENTITLEMENT_KEYS, ENTITLEMENT_LABELS } from "../../lib/entitlements";

const DURACIONES: { dias: number; etiqueta: string }[] = [
  { dias: 30, etiqueta: "30 días" },
  { dias: 90, etiqueta: "90 días" },
  { dias: 180, etiqueta: "6 meses" },
  { dias: 365, etiqueta: "1 año" },
];

const inputClass =
  "mt-1 w-full rounded-xl border border-dk-linea bg-white px-3.5 py-2.5 text-sm text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none";
const labelClass =
  "text-[10px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta";

export function EntitlementGrantForm({
  initialEmail = "",
  autoEmail = false,
}: {
  initialEmail?: string;
  /** Con correo fijo (resultado de búsqueda) el campo llega precargado. */
  autoEmail?: boolean;
}) {
  const [state, formAction, pending] = useActionState<GrantState, FormData>(
    grantEntitlement,
    EMPTY_GRANT_STATE,
  );

  return (
    <form action={formAction} className="space-y-3">
      <div>
        <label htmlFor={`eg-email-${initialEmail || "nueva"}`} className={labelClass}>
          Correo de la clienta
        </label>
        <input
          id={`eg-email-${initialEmail || "nueva"}`}
          name="email"
          type="email"
          required
          autoComplete="off"
          defaultValue={initialEmail}
          readOnly={autoEmail}
          placeholder="nombre@correo.com"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`eg-clave-${initialEmail || "nueva"}`} className={labelClass}>
            Capacidad
          </label>
          <select id={`eg-clave-${initialEmail || "nueva"}`} name="entitlementKey" required defaultValue="ACADEMIA_ACCESS" className={inputClass}>
            {ENTITLEMENT_KEYS.map((clave) => (
              <option key={clave} value={clave}>
                {ENTITLEMENT_LABELS[clave]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`eg-duracion-${initialEmail || "nueva"}`} className={labelClass}>
            Duración
          </label>
          <select id={`eg-duracion-${initialEmail || "nueva"}`} name="durationDays" required defaultValue="365" className={inputClass}>
            {DURACIONES.map((opcion) => (
              <option key={opcion.dias} value={opcion.dias}>
                {opcion.etiqueta}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={`eg-motivo-${initialEmail || "nueva"}`} className={labelClass}>
          Motivo (queda en el registro)
        </label>
        <input
          id={`eg-motivo-${initialEmail || "nueva"}`}
          name="reason"
          required
          minLength={3}
          maxLength={500}
          placeholder="Ej. Pago por transferencia 29 dic, cortesía, error de activación…"
          className={inputClass}
        />
      </div>

      <Button type="submit" variant="gold" disabled={pending} className="w-full">
        <KeyRound size={14} aria-hidden="true" />
        {pending ? "Entregando…" : "Entregar capacidad"}
      </Button>

      {state.status !== "idle" && state.message ? (
        <p role={state.status === "ok" ? "status" : "alert"} aria-live="polite" className="text-sm text-dk-cafe">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
