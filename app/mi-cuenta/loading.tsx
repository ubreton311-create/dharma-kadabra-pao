/**
 * Esqueleto de `/mi-cuenta/*`.
 *
 * Cubre la navegación entre secciones del espacio de miembro mientras el
 * servidor resuelve la sesión y los datos. Mantiene el carril de navegación
 * para que la página no «salte» al terminar de cargar.
 */

import { MemberShell } from "@/components/dk/member/member-shell";

export default function Loading() {
  return (
    <div className="min-h-screen bg-dk-crema text-dk-cafe">
      <MemberShell>
        <div className="space-y-4" aria-hidden="true">
          <div className="h-3 w-24 animate-pulse rounded-full bg-dk-arena/80" />
          <div className="h-10 w-3/5 animate-pulse rounded-sm bg-dk-arena/70" />
          <div className="h-3 w-4/5 animate-pulse rounded-full bg-dk-arena/50" />
          <div className="grid gap-3 pt-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div key={index} className="h-36 animate-pulse rounded-[24px] bg-dk-arena/45" />
            ))}
          </div>
        </div>
      </MemberShell>
    </div>
  );
}
