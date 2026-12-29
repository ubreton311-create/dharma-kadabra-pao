/**
 * Marco visual del feed · Fase 2 Comunidad 2027.
 *
 * Una sola cabecera para las cuatro rutas (`/mi-cuenta/comunidad`,
 * `/grupos`, `/grupos/[slug]`, `/publicaciones/[id]`): misma navegación, mismo
 * regreso a Mi Cuenta y el contador de avisos sin leer.
 */
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * `components/dk/ui.tsx` es un módulo de cliente: `cx` no se puede invocar
 * desde un server component. Este marco es de servidor, así que une clases con
 * este helper local (misma semántica: descarta `false`/`null`/"").
 */
function cls(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

const NAV = [
  { href: "/mi-cuenta/comunidad", label: "Feed" },
  { href: "/mi-cuenta/comunidad/grupos", label: "Grupos" },
] as const;

export function CommunityShell({
  children,
  active,
  unread = 0,
  eyebrow = "Comunidad privada",
  title,
  subtitle,
  action,
}: {
  children: ReactNode;
  active?: string;
  unread?: number;
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="px-[clamp(20px,6vw,104px)] pb-[clamp(64px,9vw,120px)] pt-[104px]">
      <div className="mx-auto w-full max-w-[1000px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/mi-cuenta"
            className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4"
          >
            ← Mi Cuenta
          </Link>

          <nav aria-label="Secciones de la comunidad" className="flex items-center gap-1 rounded-full border border-dk-linea bg-white/60 p-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active === item.href ? "page" : undefined}
                className={cls(
                  "rounded-full px-4 py-2 text-[10px] font-semibold uppercase tracking-[.16em] transition",
                  active === item.href
                    ? "bg-dk-oro text-dk-cafe"
                    : "text-dk-humo hover:text-dk-oro-tinta",
                )}
              >
                {item.label}
              </Link>
            ))}
            <span
              aria-label={`${unread} avisos sin leer`}
              className={cls(
                "ml-1 inline-flex min-w-[26px] items-center justify-center rounded-full px-2 py-1 text-[10px] font-semibold",
                unread > 0 ? "bg-dk-oro/25 text-dk-oro-tinta" : "text-dk-humo/50",
              )}
            >
              {unread > 0 ? `✦ ${unread}` : "✦"}
            </span>
          </nav>
        </div>

        <header className="mb-8 mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[.26em] text-dk-oro-tinta">
              <span aria-hidden="true" className="h-px w-7 bg-dk-oro" />
              {eyebrow}
            </p>
            <h1 className="font-serif text-[clamp(2rem,4vw,3.2rem)] leading-tight text-dk-cafe">{title}</h1>
            {subtitle ? (
              <p className="mt-3 max-w-[56ch] text-[14px] leading-[1.75] text-dk-humo">{subtitle}</p>
            ) : null}
          </div>
          {action}
        </header>

        {children}
      </div>
    </section>
  );
}

/** Aviso neutro reutilizable (sin membresía, flag apagado, error de carga). */
export function CommunityNotice({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[26px] border border-dk-linea bg-white/70 px-6 py-10 text-center">
      <p className="font-serif text-2xl text-dk-cafe">{title}</p>
      <p className="mx-auto mt-3 max-w-[46ch] text-[14px] leading-[1.75] text-dk-humo">{body}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}
