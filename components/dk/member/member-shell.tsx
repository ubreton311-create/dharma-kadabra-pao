/**
 * MemberShell · marco de las páginas del espacio de miembro
 *
 * Carril de navegación fijo en escritorio (`MemberNav` vertical), fila
 * desplazable en móvil, y el contenido a la derecha. La miga solo aparece
 * cuando no estamos en la portada: en `/mi-cuenta` el título ya lo dice todo.
 *
 * Es un server component: `MemberNav` es el único trozo de cliente. La sesión y
 * los permisos se comprueban en cada página, no aquí.
 */

import type { ReactNode } from "react";
import { MemberNav } from "./member-nav";
import { FEATURES } from "@/lib/features";
import { memberBreadcrumb } from "@/lib/member/nav";
import type { MemberSectionId } from "@/lib/member/nav";
import Link from "next/link";

export function MemberShell({
  children,
  unread = 0,
  active,
  pathname,
}: {
  children: ReactNode;
  /** Avisos sin leer, ya contados en el servidor. */
  unread?: number;
  /** Fuerza la sección activa. Si no, se resuelve por la ruta en el cliente. */
  active?: MemberSectionId;
  /**
   * Ruta para la miga. En las páginas se pasa la constante de la ruta; si no
   * viene, la miga se omite (el carril ya marca dónde estamos).
   */
  pathname?: string;
}) {
  const crumbs = pathname ? memberBreadcrumb(pathname) : [];

  return (
    <div className="mx-auto w-full max-w-[1240px] px-[clamp(18px,5vw,56px)] pb-[clamp(56px,8vw,104px)] pt-[clamp(96px,11vw,118px)]">
      <div className="lg:grid lg:grid-cols-[228px_minmax(0,1fr)] lg:gap-10 xl:gap-14">
        <div className="lg:sticky lg:top-[108px] lg:self-start">
          <p className="mb-3 hidden items-center gap-2 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta lg:flex">
            <span aria-hidden="true" className="h-px w-6 bg-dk-oro" />
            Mi cuenta
          </p>

          <MemberNav variant="rail" active={active} unread={unread} />

          {FEATURES.FEATURE_DK_HOLISTIC_LANDING ? (
            <p className="mt-3">
              <Link
                href="/red-holistica"
                className="inline-flex min-h-[36px] items-center text-[11px] font-semibold uppercase tracking-[.14em] text-dk-oro-tinta underline-offset-4 transition hover:underline"
              >
                Red Social Holística →
              </Link>
            </p>
          ) : null}

          <p className="mt-4 hidden max-w-[190px] text-[11px] leading-[1.7] text-dk-humo/80 lg:block">
            Todo lo de este espacio es privado: tu bitácora ni siquiera sale de tu dispositivo.
          </p>
        </div>

        <main id="contenido" className="min-w-0">
          {crumbs.length > 1 ? (
            <nav aria-label="Ruta" className="mb-5 flex items-center gap-2 text-[11px] text-dk-humo">
              {crumbs.map((crumb, index) => (
                <span key={crumb.id} className="flex items-center gap-2">
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-dk-oro/70">
                      /
                    </span>
                  ) : null}
                  {index === crumbs.length - 1 ? (
                    <span aria-current="page" className="text-dk-cafe">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link
                      href={crumb.href}
                      className="underline-offset-4 hover:text-dk-oro-tinta hover:underline"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
