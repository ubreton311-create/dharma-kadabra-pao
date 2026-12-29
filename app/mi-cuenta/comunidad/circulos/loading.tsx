/** Esqueleto de Círculos: próxima sesión + rejilla de encuentros. */

import { MemberShell } from "@/components/dk/member/member-shell";

export default function Loading() {
  return (
    <div className="min-h-screen bg-dk-crema text-dk-cafe">
      <MemberShell active="circulos">
        <div className="space-y-4" aria-hidden="true">
          <div className="h-3 w-28 animate-pulse rounded-full bg-dk-arena/80" />
          <div className="h-9 w-2/3 animate-pulse rounded-sm bg-dk-arena/70" />
          <div className="grid gap-3 pt-2 lg:grid-cols-[1.25fr_1fr]">
            <div className="h-64 animate-pulse rounded-[26px] bg-dk-arena/50" />
            <div className="h-64 animate-pulse rounded-[26px] bg-dk-arena/40" />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="h-52 animate-pulse rounded-[24px] bg-dk-arena/45" />
            ))}
          </div>
        </div>
      </MemberShell>
    </div>
  );
}
