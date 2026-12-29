/**
 * Piezas del espacio de miembro · Dharma Kadabra 2027
 *
 * Superficies, encabezados, estados y barras de avance que comparten el hub y
 * las páginas de `/mi-cuenta`. Son componentes **sin estado ni hooks**, así
 * que funcionan igual dentro de un server component y de uno de cliente.
 *
 * Reglas visuales (identidad fija):
 * - Papel crema (`dk-crema`) con tarjetas blancas translúcidas y borde dorado
 *   al 28 %; nunca sombras duras ni grises fríos.
 * - Título en serif; etiqueta en versalitas con tracking amplio.
 * - Todo texto cumple AA sobre su superficie: `dk-humo` para cuerpo,
 *   `dk-oro-tinta` para etiquetas y `dk-cafe` para títulos.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/* -------------------------------------------------------------------------- */
/*  Utilidad                                                                  */
/* -------------------------------------------------------------------------- */

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

/* -------------------------------------------------------------------------- */
/*  Encabezado de página                                                      */
/* -------------------------------------------------------------------------- */

export function MemberPageHeader({
  kicker,
  title,
  accent,
  intro,
  action,
}: {
  kicker: string;
  title: string;
  /** Palabra final en itálica dorada. */
  accent?: string;
  intro?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
      <div className="min-w-0">
        <p className="mb-2 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
          <span aria-hidden="true" className="h-px w-7 shrink-0 bg-dk-oro" />
          {kicker}
        </p>
        <h1 className="font-serif text-[clamp(1.9rem,3.6vw,2.9rem)] font-normal leading-[1.1] tracking-tight text-dk-cafe [text-wrap:balance]">
          {title}
          {accent ? (
            <>
              {" "}
              <em className="italic text-dk-oro-tinta">{accent}</em>
            </>
          ) : null}
        </h1>
        {intro ? (
          <p className="mt-3 max-w-[58ch] text-[14px] leading-[1.75] text-dk-humo">{intro}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/*  Botones y píldoras                                                        */
/* -------------------------------------------------------------------------- */

const LINK_BASE =
  "inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-5 text-[11px] font-semibold uppercase tracking-[.18em] transition duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-dk-oro-tinta";

/** Enlace con forma de botón. `gold` para la acción principal de la página. */
export function MemberLink({
  href,
  children,
  variant = "ghost",
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: "gold" | "ghost" | "quiet";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cx(
        LINK_BASE,
        variant === "gold" &&
          "border border-dk-oro bg-dk-oro text-dk-cafe shadow-[0_14px_30px_-16px_rgba(150,105,40,.7)] hover:brightness-[1.05]",
        variant === "ghost" && "border border-dk-linea bg-white/55 text-dk-cafe hover:bg-white/85",
        variant === "quiet" && "px-0 text-dk-oro-tinta underline underline-offset-4 hover:no-underline",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function MemberPill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "gold" | "ok" | "warn";
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[.16em]",
        tone === "neutral" && "bg-dk-arena/70 text-dk-humo",
        tone === "gold" && "bg-dk-oro/20 text-dk-oro-tinta",
        tone === "ok" && "bg-[#e4efe2] text-[#2c5a34]",
        tone === "warn" && "bg-[#f7e8df] text-[#8a3f28]",
      )}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Tarjetas                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Tarjeta del espacio de miembro. Si recibe `href`, toda la superficie es un
 * enlace (un solo foco de teclado, sin enlaces anidados).
 */
export function MemberCard({
  eyebrow,
  title,
  description,
  href,
  footer,
  children,
  className,
  tone = "plain",
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  href?: string;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  tone?: "plain" | "feature";
}) {
  const body = (
    <>
      <p className="text-[9.5px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta sm:text-[10px] sm:tracking-[.22em]">
        {eyebrow}
      </p>
      <h2 className="mt-1 font-serif text-[1.15rem] leading-snug text-dk-cafe sm:mt-1.5 sm:text-[1.3rem]">
        {title}
      </h2>
      {description ? (
        <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.6] text-dk-humo sm:mt-1.5 sm:text-[13px] sm:leading-[1.7]">
          {description}
        </p>
      ) : null}
      {children}
      {footer ? <div className="mt-auto pt-3 sm:pt-4">{footer}</div> : null}
    </>
  );

  const classes = cx(
    // Móvil: tarjeta densa (menos aire, mismo orden). Desde `sm`: el aire de siempre.
    "group flex h-full flex-col rounded-[20px] border px-4 py-4 transition duration-300 sm:rounded-[24px] sm:px-5 sm:py-5",
    tone === "feature"
      ? "border-dk-oro/45 bg-[linear-gradient(160deg,rgba(255,255,255,.92),rgba(248,244,238,.9))]"
      : "border-dk-linea bg-white/60",
    href && "hover:-translate-y-0.5 hover:border-dk-oro hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-dk-oro-tinta",
    className,
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {body}
      </Link>
    );
  }
  return <div className={classes}>{body}</div>;
}

/* -------------------------------------------------------------------------- */
/*  Avance                                                                    */
/* -------------------------------------------------------------------------- */

/** Barra de avance accesible: el número vive en el texto, no solo en la barra. */
export function MemberProgress({
  value,
  label,
  hint,
}: {
  value: number;
  label: string;
  hint?: string;
}) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12px] font-medium text-dk-cafe">{label}</span>
        <span className="text-[11px] tabular-nums text-dk-humo">{safe}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={safe}
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-dk-arena"
      >
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#d8b578,#C49A5A)] transition-[width] duration-700 motion-reduce:transition-none"
          style={{ width: `${safe}%` }}
        />
      </div>
      {hint ? <p className="mt-1.5 text-[11px] leading-relaxed text-dk-humo">{hint}</p> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Estados                                                                   */
/* -------------------------------------------------------------------------- */

/** Estado vacío sereno: explica qué falta y cuál es el siguiente paso. */
export function MemberEmpty({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  body: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="rounded-[24px] border border-dashed border-dk-oro/45 bg-dk-arena/30 px-6 py-10 text-center">
      {Icon ? (
        <span className="mx-auto grid size-12 place-items-center rounded-full border border-dk-oro/40 bg-white text-dk-oro-tinta">
          <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
        </span>
      ) : null}
      <p className="mt-4 font-serif text-[1.25rem] text-dk-cafe">{title}</p>
      <p className="mx-auto mt-2 max-w-[44ch] text-[13px] leading-[1.75] text-dk-humo">{body}</p>
      {action ? (
        <div className="mt-5 flex justify-center">
          <MemberLink href={action.href} variant="ghost">
            {action.label}
          </MemberLink>
        </div>
      ) : null}
    </div>
  );
}

/** Aviso de error con microcopy tranquilo; nunca culpa a la persona. */
export function MemberErrorNote({ title, body }: { title: string; body: string }) {
  return (
    <div role="alert" className="rounded-[22px] border border-[#c8694b]/35 bg-[#f9ece7] px-5 py-4">
      <p className="font-serif text-[1.05rem] text-[#7c3520]">{title}</p>
      <p className="mt-1 text-[12.5px] leading-[1.7] text-[#8a4a33]">{body}</p>
    </div>
  );
}

/** Esqueleto con el ritmo de las tarjetas de miembro. */
export function MemberSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="h-9 w-2/5 animate-pulse rounded-sm bg-dk-arena/80" />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="h-32 animate-pulse rounded-[24px] bg-dk-arena/60" />
        ))}
      </div>
    </div>
  );
}
