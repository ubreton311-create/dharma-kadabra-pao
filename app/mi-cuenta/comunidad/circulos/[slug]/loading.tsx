/** Esqueleto del detalle de un círculo: cabecera + sesiones/consigna. */

import { MemberShell } from "@/components/dk/member/member-shell";

export default function Loading() {
  return (
    <div className="min-h-screen bg-dk-crema text-dk-cafe">
      <MemberShell active="circulos">
        <div className="space-y-4" aria-hidden="true">
          <div className="h-3 w-36 animate-pulse rounded-full bg-dk-arena/80" />
          <div className="h-9 w-1/2 animate-pulse rounded-sm bg-dk-arena/70" />
          <div className="h-4 w-2/3 animate-pulse rounded-full bg-dk-arena/60" />
          <div className="grid gap-3 pt-2 lg:grid-cols-2">
            <div className="h-56 animate-pulse rounded-[24px] bg-dk-arena/50" />
            <div className="h-56 animate-pulse rounded-[24px] bg-dk-arena/40" />
          </div>
        </div>
      </MemberShell>
    </div>
  );
}
