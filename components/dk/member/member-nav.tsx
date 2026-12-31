/**
 * Navegación del espacio de miembro · dos formas, una fuente
 *
 * - `rail`: carril lateral de `/mi-cuenta` (escritorio) y fila desplazable en
 *   móvil. Lo usa `MemberShell`.
 * - `strip`: fila horizontal a todo lo ancho que encabeza la comunidad, donde
 *   el feed necesita el ancho completo en lugar de una columna lateral.
 *
 * La sección activa sale de `memberSectionFor` (prefijo más largo), así que la
 * misma ruta se marca igual en las dos formas.
 */

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  Compass,
  Home,
  MessagesSquare,
  MoonStar,
  PenLine,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import {
  MEMBER_NAV,
  memberSectionFor,
  type MemberNavIcon,
  type MemberSectionId,
} from "@/lib/member/nav";

const ICONS: Record<MemberNavIcon, typeof Home> = {
  home: Home,
  compass: Compass,
  messages: MessagesSquare,
  users: Users,
  moon: MoonStar,
  sparkles: Sparkles,
  book: BookOpen,
  pen: PenLine,
  bell: Bell,
  shield: ShieldCheck,
};

export function MemberNav({
  variant = "rail",
  active,
  unread = 0,
  label = "Secciones de mi cuenta",
}: {
  variant?: "rail" | "strip";
  active?: MemberSectionId;
  unread?: number;
  label?: string;
}) {
  const pathname = usePathname() ?? "/mi-cuenta";
  const current = active ?? memberSectionFor(pathname);
  const rail = variant === "rail";

  return (
    <nav
      aria-label={label}
      className={
        rail
          ? "-mx-1 flex snap-x snap-mandatory gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0 lg:pb-0"
          : // Móvil: carril con scroll nativo y `snap`, para que repose sin cortar una
            // palabra; el degradado del borde derecho avisa de que hay más puertas.
            // Desde `lg`: las ocho caben completas y, si el ancho aprieta, envuelven
            // en una segunda línea centrada en vez de recortarse.
            "-mx-[clamp(18px,5vw,56px)] flex snap-x snap-mandatory gap-1.5 overflow-x-auto px-[clamp(18px,5vw,56px)] pb-1 [mask-image:linear-gradient(to_right,#000_90%,transparent)] [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:justify-center lg:gap-x-1 lg:gap-y-2 lg:overflow-visible lg:px-0 lg:pb-0 lg:[mask-image:none]"
      }
    >
      {MEMBER_NAV.map((item) => {
        const Icon = ICONS[item.icon];
        const isCurrent = current === item.id;
        const badge = item.badge === "notifications" ? unread : 0;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isCurrent ? "page" : undefined}
            title={item.description}
            className={[
              "flex shrink-0 snap-start items-center gap-2 rounded-full border px-3.5 py-2 text-[11px] font-semibold transition duration-200",
              rail
                ? "tracking-[.12em] lg:w-full lg:rounded-xl lg:px-3 lg:py-2.5 lg:text-[12px] lg:tracking-[.01em]"
                : // Tira horizontal: en escritorio baja el tracking y el aire lateral
                  // para que las ocho etiquetas entren sin recortes.
                  "tracking-[.12em] lg:px-2 lg:text-[12px] lg:tracking-[.04em]",
              isCurrent
                ? "border-dk-oro bg-dk-oro/18 text-dk-cafe"
                : "border-transparent text-dk-humo hover:border-dk-linea hover:bg-white/60 hover:text-dk-oro-tinta",
            ].join(" ")}
          >
            <Icon
              size={15}
              strokeWidth={1.6}
              aria-hidden="true"
              className={isCurrent ? "text-dk-oro-tinta" : "text-dk-humo/70"}
            />
            <span className={rail ? "uppercase lg:normal-case" : "uppercase"}>{item.label}</span>
            {badge > 0 ? (
              <span
                aria-label={`${badge} avisos sin leer`}
                className="ml-auto rounded-full bg-dk-oro px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-dk-cafe"
              >
                {badge > 9 ? "9+" : badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
