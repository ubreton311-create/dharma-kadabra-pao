/**
 * Crear un grupo · Fase 2 Comunidad 2027.
 *
 * Formulario plegado: se abre con «Crear un grupo» y, al guardar, quien lo crea
 * queda como moderadora. La dirección (`slug`) la deriva el servidor del
 * nombre; aquí solo se muestra el resultado.
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { communityApi } from "@/lib/api-client";
import { COMMUNITY_GROUP_VISIBILITIES, GROUP_VISIBILITY_LABELS } from "@/lib/community/types";
import { DkButton } from "@/components/dk/ui";

export function GroupCreateForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"PUBLIC" | "MEMBERS" | "PRIVATE">("MEMBERS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);

    const result = await communityApi.createGroup({ name, description, visibility });
    setBusy(false);

    if (!result.ok) {
      setError(result.error.error);
      return;
    }
    setCreated(result.data.group.slug);
    setName("");
    setDescription("");
    router.refresh();
  }

  if (!open) {
    return (
      <DkButton variant="ghost" onClick={() => setOpen(true)}>
        Crear un grupo
      </DkButton>
    );
  }

  return (
    <div className="w-full rounded-[24px] border border-dk-linea bg-white/70 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo">
          Nombre
          <input
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, 60))}
            placeholder="Lunas nuevas"
            className="mt-2 w-full rounded-lg border border-dk-linea bg-dk-crema/60 px-3 py-2 text-[14px] font-normal normal-case tracking-normal text-dk-cafe focus:border-dk-oro focus:outline-none"
          />
        </label>
        <label className="text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo">
          Quién entra
          <select
            value={visibility}
            onChange={(event) => setVisibility(event.target.value as "PUBLIC" | "MEMBERS" | "PRIVATE")}
            className="mt-2 w-full rounded-lg border border-dk-linea bg-dk-crema/60 px-3 py-2 text-[14px] font-normal normal-case tracking-normal text-dk-cafe focus:border-dk-oro focus:outline-none"
          >
            {COMMUNITY_GROUP_VISIBILITIES.map((value) => (
              <option key={value} value={value}>
                {GROUP_VISIBILITY_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="mt-3 block text-[11px] font-semibold uppercase tracking-[.16em] text-dk-humo">
        Descripción
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value.slice(0, 400))}
          rows={2}
          placeholder="Para qué se reúne este grupo"
          className="mt-2 w-full rounded-lg border border-dk-linea bg-dk-crema/60 px-3 py-2 text-[14px] font-normal normal-case tracking-normal text-dk-cafe focus:border-dk-oro focus:outline-none"
        />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <DkButton variant="gold" onClick={submit} disabled={busy || name.trim().length < 3}>
          {busy ? "Creando…" : "Crear grupo"}
        </DkButton>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-[11px] font-semibold uppercase tracking-[.14em] text-dk-humo underline underline-offset-4"
        >
          Cancelar
        </button>
        {created ? (
          <span role="status" className="text-[12px] text-dk-oro-tinta">
            Grupo creado. Ya puedes publicar en él.
          </span>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-[13px] text-[#8a2f22]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
