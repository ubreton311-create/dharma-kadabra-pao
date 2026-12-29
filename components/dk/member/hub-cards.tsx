/**
 * Tarjetas del hub que leen el dispositivo.
 *
 * El hub es un server component: no puede ver `localStorage`. Estas dos
 * tarjetas se hidratan en el cliente y muestran un esqueleto hasta saber qué
 * hay guardado, para no enseñar un «aún no empezaste» falso durante el primer
 * pintado.
 */

"use client";

import Link from "next/link";
import { BookOpen, PenLine } from "lucide-react";
import {
  TOTAL_LESSONS,
  nextLesson,
  overallProgress,
  sanitizeCompleted,
} from "@/lib/member/academia";
import {
  JOURNAL_STORAGE_KEY,
  excerpt,
  journalStreak,
  lastEntry,
  sanitizeEntries,
} from "@/lib/member/journal";
import { useStoredJson } from "./storage";
import { MemberCard, MemberProgress } from "./parts";

function LoadingLine({ width = "60%" }: { width?: string }) {
  return (
    <span
      aria-hidden="true"
      className="mt-4 block h-3 animate-pulse rounded-full bg-dk-arena/80"
      style={{ width }}
    />
  );
}

export function HubAcademiaCard() {
  const { value: completed, ready } = useStoredJson<string[]>(
    "dk:academia:completed:v1",
    sanitizeCompleted,
    [],
  );
  const progress = overallProgress(completed);
  const next = nextLesson(completed);

  return (
    <MemberCard
      eyebrow="Academia"
      title="Tu avance"
      href="/mi-cuenta/academia"
      description={
        ready
          ? progress.done === 0
            ? "Todavía no marcas ninguna lección. Empieza por la primera: nueve minutos."
            : `Llevas ${progress.done} de ${TOTAL_LESSONS} lecciones y ${progress.minutes} minutos de estudio.`
          : undefined
      }
    >
      {!ready ? (
        <>
          <LoadingLine />
          <LoadingLine width="40%" />
        </>
      ) : (
        <div className="mt-4">
          <MemberProgress
            value={progress.percent}
            label="Avance del programa"
            hint={
              next
                ? `Siguiente: ${next.lesson.title} · ${next.lesson.minutes} min`
                : "Programa completo. Puedes repetir cualquier lección cuando quieras."
            }
          />
        </div>
      )}
    </MemberCard>
  );
}

export function HubJournalCard() {
  const { value: entries, ready } = useStoredJson(
    JOURNAL_STORAGE_KEY,
    sanitizeEntries,
    [],
  );
  const last = lastEntry(entries);
  const streak = journalStreak(entries, new Date());

  return (
    <MemberCard
      eyebrow="Bitácora"
      title="Tu última entrada"
      href="/mi-cuenta/bitacora"
      description={
        ready
          ? last
            ? excerpt(last.body, 130)
            : "Sin entradas todavía. La consigna de hoy es una buena excusa para empezar."
          : undefined
      }
    >
      {!ready ? (
        <>
          <LoadingLine />
          <LoadingLine width="45%" />
        </>
      ) : (
        <p className="mt-4 flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-dk-oro-tinta">
          <PenLine size={13} aria-hidden="true" />
          {last
            ? `${new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long" }).format(new Date(last.createdAt))}${
                streak > 1 ? ` · racha de ${streak} días` : ""
              }`
            : "Empieza en tres líneas"}
        </p>
      )}
      {ready && !last ? (
        <p className="mt-2 text-[12px] leading-[1.7] text-dk-humo">
          Se guarda solo en este dispositivo.{" "}
          <Link href="/mi-cuenta/bitacora" className="font-medium text-dk-oro-tinta underline underline-offset-4">
            Abrir la bitácora
          </Link>
        </p>
      ) : null}
      {ready ? (
        <p className="mt-3 flex items-center gap-1.5 text-[10px] uppercase tracking-[.18em] text-dk-humo/70">
          <BookOpen size={12} aria-hidden="true" /> privado · en tu dispositivo
        </p>
      ) : null}
    </MemberCard>
  );
}
