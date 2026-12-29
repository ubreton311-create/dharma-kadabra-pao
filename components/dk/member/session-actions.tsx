/**
 * Acciones de la sesión de miembro: reservar otra sesión y cerrar sesión.
 *
 * En el hub, la cabecera de `AccountPanel` se apaga para no repetir el saludo,
 * así que estas dos acciones viven aquí, junto a «Tus sesiones». El cierre de
 * sesión usa el mismo endpoint que el resto de la cuenta y recarga la página
 * para dejar el formulario de acceso limpio.
 */

"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarPlus, LogOut } from "lucide-react";
import { customerApi } from "@/lib/api-client";

export function SessionActions() {
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await customerApi.logout();
    window.location.assign("/mi-cuenta");
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href="/agenda"
        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full border border-dk-oro bg-dk-oro px-4 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-cafe transition hover:brightness-105"
      >
        <CalendarPlus size={13} aria-hidden="true" />
        Reservar otra sesión
      </Link>
      <button
        type="button"
        onClick={() => void logout()}
        disabled={busy}
        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full border border-dk-linea bg-white/60 px-4 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta disabled:opacity-50"
      >
        <LogOut size={13} aria-hidden="true" />
        {busy ? "Saliendo…" : "Cerrar sesión"}
      </button>
    </div>
  );
}
