/**
 * Unirse / salir de un grupo · Fase 2 Comunidad 2027.
 *
 * Los grupos `PRIVATE` no se pueden unir desde aquí: el botón queda como aviso
 * de «por invitación» y el servidor responde 403 si alguien lo intenta igual.
 * Quien creó el grupo no puede salir (409) porque alguien debe moderarlo.
 */
"use client";

import { useState } from "react";
import { communityApi } from "@/lib/api-client";
import type { CommunityGroupDto } from "@/lib/community/types";
import { cx } from "@/components/dk/ui";

export function GroupJoinButton({
  group,
  onChanged,
  size = "md",
}: {
  group: CommunityGroupDto;
  onChanged?: (next: CommunityGroupDto) => void;
  size?: "sm" | "md";
}) {
  const [state, setState] = useState({ isMember: group.isMember, memberCount: group.memberCount });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isInviteOnly = group.visibility === "PRIVATE";
  const locked = isInviteOnly && !state.isMember;

  async function toggle() {
    if (busy || locked) return;
    setBusy(true);
    setError(null);

    const result = state.isMember
      ? await communityApi.leave(group.id)
      : await communityApi.join(group.id);
    setBusy(false);

    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    const next = { ...group, isMember: result.data.joined, memberCount: result.data.memberCount };
    setState({ isMember: next.isMember, memberCount: next.memberCount });
    onChanged?.(next);
  }

  const label = locked
    ? "Por invitación"
    : state.isMember
      ? group.isOwner
        ? "Moderas este grupo"
        : "Salir del grupo"
      : "Unirme";

  const disabled = busy || locked || (state.isMember && group.isOwner);

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={disabled}
        className={cx(
          "inline-flex items-center justify-center rounded-full border font-semibold uppercase tracking-[.14em] transition",
          size === "sm" ? "min-h-[34px] px-4 text-[10px]" : "min-h-[42px] px-5 text-[11px]",
          state.isMember
            ? "border-dk-linea bg-white/70 text-dk-humo hover:border-dk-oro"
            : "border-dk-oro bg-dk-oro text-dk-cafe hover:brightness-105",
          disabled && "opacity-60",
        )}
      >
        {busy ? "…" : label}
      </button>
      <span className="text-[11px] text-dk-humo/80">
        {state.memberCount} {state.memberCount === 1 ? "miembro" : "miembros"}
      </span>
      {error ? (
        <span role="alert" className="text-[12px] text-[#8a2f22]">
          {error}
        </span>
      ) : null}
    </div>
  );
}
