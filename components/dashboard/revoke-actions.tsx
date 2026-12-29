/**
 * Revocaciones con motivo · dashboard de membresías (PR A).
 *
 * Cada botón abre la confirmación nativa y envía un formulario mínimo a la
 * Server Action correspondiente (`revokeEntitlement` / `revokeMembership`),
 * que vuelve a comprobar rol ADMIN y deja el registro en `AuditLog`.
 * El motivo se pide en un campo visible: revocar sin porqué no se guarda.
 */

"use client";

import { useState } from "react";
import { Button } from "../ui/button";
import { revokeEntitlement, revokeMembership } from "../../app/dashboard/membresias/actions";

function FormularioRevocacion({
  action,
  hidden,
  etiqueta,
  confirmacion,
  boton,
}: {
  action: (formData: FormData) => Promise<void>;
  hidden: Record<string, string>;
  etiqueta: string;
  confirmacion: string;
  boton: string;
}) {
  const [abierto, setAbierto] = useState(false);
  if (!abierto) {
    return (
      <Button size="sm" variant="outline" onClick={() => setAbierto(true)}>
        {boton}
      </Button>
    );
  }
  return (
    <form
      action={action}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(evento) => {
        if (!window.confirm(confirmacion)) evento.preventDefault();
      }}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input
        name="reason"
        required
        minLength={3}
        maxLength={500}
        aria-label={`Motivo de: ${etiqueta}`}
        placeholder="Motivo de la revocación…"
        className="w-52 rounded-lg border border-dk-linea bg-white px-2.5 py-1.5 text-xs text-dk-cafe focus:border-dk-oro focus:outline-none"
      />
      <Button size="sm" variant="danger" type="submit">
        Confirmar revocación
      </Button>
      <Button size="sm" variant="outline" type="button" onClick={() => setAbierto(false)}>
        Cancelar
      </Button>
    </form>
  );
}

export function RevokeGrant({ grantId, etiqueta }: { grantId: string; etiqueta: string }) {
  return (
    <FormularioRevocacion
      action={revokeEntitlement}
      hidden={{ grantId }}
      etiqueta={etiqueta}
      confirmacion={`¿Revocar «${etiqueta}»? El acceso se corta al instante.`}
      boton="Revocar"
    />
  );
}

export function RevokeMembership({ membershipId, etiqueta }: { membershipId: string; etiqueta: string }) {
  return (
    <FormularioRevocacion
      action={revokeMembership}
      hidden={{ membershipId }}
      etiqueta={etiqueta}
      confirmacion={`¿Dar de baja la membresía de ${etiqueta}? Esto no devuelve ningún pago.`}
      boton="Dar de baja"
    />
  );
}
