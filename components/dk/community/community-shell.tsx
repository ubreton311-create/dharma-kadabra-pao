/**
 * Marco visual del feed · Fase 2 Comunidad 2027.
 *
 * Una sola cabecera para las rutas del feed (`/mi-cuenta/comunidad`,
 * `/grupos`, `/grupos/[slug]`, `/publicaciones/[id]`): arriba la navegación del
 * espacio de miembro (la misma de `/mi-cuenta`), debajo la sub-navegación de la
 * comunidad (Feed · Grupos · Círculos) y el contador de avisos sin leer.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { MemberNav } from "@/components/dk/member/member-nav";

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
  { href: "/mi-cuenta/comunidad/circulos", label: "Círculos" },
  // PR 6 · salas de chat por ciudad, casa, círculo y tema.
  { href: "/mi-cuenta/comunidad/salas", label: "Salas" },
] as const;

export function CommunityShell({
  children,
  active,
  unread = 0,
  eyebrow = "Comunidad privada",
  title,
  subtitle,
  action,
  tabs = true,
}: {
  children: ReactNode;
  active?: string;
  unread?: number;
  /**
   * Con la comunidad todavía cerrada (flag apagado) la sub-navegación no tiene
   * destino: `Grupos` volvería al hub. Ahí se apaga.
   */
  tabs?: boolean;
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="pb-[clamp(64px,9vw,120px)] pt-[104px]">
      <div className="mx-auto w-full max-w-[1000px] px-[clamp(20px,5vw,40px)]">
        {/* Navegación del espacio de miembro: la misma que en /mi-cuenta. */}
        <div className="mb-7 border-b border-dk-linea/70 pb-2">
          <MemberNav variant="strip" unread={unread} />
        </div>

        {/* Sub-navegación de la comunidad: feed, grupos y círculos. */}
        {tabs ? (
          <nav
            aria-label="Secciones de la comunidad"
            className="mb-6 flex flex-wrap items-center gap-1 rounded-full border border-dk-linea bg-white/60 p-1"
          >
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
          </nav>
        ) : null}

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
