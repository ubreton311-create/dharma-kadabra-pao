/**
 * Ideas para tu bitácora · PR 7B.
 *
 * Veinte preguntas privadas, renderizadas en servidor (sin JavaScript). Las
 * ideas no se guardan ni se envían desde esta página pública.
 */
import Link from "next/link";
import { IDEAS_BITACORA } from "@/lib/herramientas/bitacora";

export function IdeasBitacora() {
  return (
    <div className="grid gap-8">
      <ol className="grid gap-3 md:grid-cols-2">
        {IDEAS_BITACORA.map((idea, i) => (
          <li
            key={idea}
            className="flex gap-3 rounded-[16px] border border-dk-linea bg-white/60 px-4 py-3.5 text-[14.5px] leading-relaxed text-dk-cafe"
          >
            <span className="font-serif text-[18px] text-dk-oro-tinta" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span>{idea}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3 rounded-[20px] border border-dk-oro/60 bg-dk-crema px-6 py-5">
        <Link
          href="/mi-cuenta/bitacora"
          className="inline-flex min-h-[44px] items-center rounded-full border border-dk-oro bg-dk-oro px-5 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe hover:brightness-105"
        >
          Ir a mi bitácora
        </Link>
        <Link
          href="/mi-cuenta"
          className="inline-flex min-h-[44px] items-center rounded-full border border-dk-linea px-5 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe hover:border-dk-oro"
        >
          Crear cuenta o entrar
        </Link>
        <p className="w-full text-[12.5px] leading-relaxed text-dk-humo">
          Tu bitácora es privada y requiere tu sesión. Si prefieres empezar sin cuenta, escribe estas preguntas en papel.
        </p>
      </div>
    </div>
  );
}
