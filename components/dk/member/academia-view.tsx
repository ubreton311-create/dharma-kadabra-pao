/**
 * Academia · vista de cursos y avance
 *
 * El avance se guarda en el dispositivo (`dk:academia:completed:v1`) y se
 * sanea contra el catálogo antes de pintarse: nunca aparece un porcentaje que
 * cuente lecciones que no existen. Marcar una lección es reversible y no
 * requiere servidor.
 */

"use client";

import { useState } from "react";
import { Check, ChevronRight, RotateCcw } from "lucide-react";
import {
  COURSES,
  TOTAL_LESSONS,
  TOTAL_MINUTES,
  courseProgress,
  lessonKindLabel,
  nextLesson,
  overallProgress,
  sanitizeCompleted,
  toggleLesson,
  type Course,
} from "@/lib/member/academia";
import { useStoredJson } from "./storage";
import { MemberEmpty, MemberProgress, cx } from "./parts";

const PROGRESS_KEY = "dk:academia:completed:v1";

const KIND_TONE: Record<string, string> = {
  Audio: "bg-dk-oro/18 text-dk-oro-tinta",
  Lectura: "bg-dk-arena/80 text-dk-humo",
  Práctica: "bg-[#e7efe4] text-[#335a38]",
};

function Skeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="h-36 animate-pulse rounded-[26px] bg-dk-arena/60" />
      <div className="grid gap-3 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="h-64 animate-pulse rounded-[24px] bg-dk-arena/50" />
        ))}
      </div>
    </div>
  );
}

function CourseCard({
  course,
  completed,
  onToggle,
}: {
  course: Course;
  completed: string[];
  onToggle: (lessonId: string) => void;
}) {
  const progress = courseProgress(course, completed);
  return (
    <article className="flex h-full flex-col rounded-[24px] border border-dk-linea bg-white/60 px-5 py-5">
      <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
        {course.level} · {course.lessons.length} lecciones
      </p>
      <h2 className="mt-1.5 font-serif text-[1.35rem] leading-snug text-dk-cafe">
        {course.title} <em className="italic text-dk-oro-tinta">{course.accent}</em>
      </h2>
      <p className="mt-2 text-[12.5px] leading-[1.7] text-dk-humo">{course.description}</p>

      <div className="mt-4">
        <MemberProgress value={progress.percent} label="Avance del curso" hint={`${progress.done} de ${progress.total} lecciones`} />
      </div>

      <ul className="mt-4 space-y-2">
        {course.lessons.map((lesson) => {
          const done = completed.includes(lesson.id);
          return (
            <li key={lesson.id}>
              <button
                type="button"
                onClick={() => onToggle(lesson.id)}
                aria-pressed={done}
                className={cx(
                  "group flex w-full items-start gap-3 rounded-[16px] border px-3 py-2.5 text-left transition",
                  done
                    ? "border-dk-oro/50 bg-dk-oro/10"
                    : "border-transparent bg-dk-crema/50 hover:border-dk-linea hover:bg-white",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition",
                    done ? "border-dk-oro bg-dk-oro text-dk-cafe" : "border-dk-linea bg-white text-transparent",
                  )}
                >
                  <Check size={12} strokeWidth={3} />
                </span>
                <span className="min-w-0">
                  <span className={cx("block text-[12.5px] leading-snug", done ? "text-dk-cafe" : "text-dk-cafe/90")}>
                    {lesson.title}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cx(
                        "rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.14em]",
                        KIND_TONE[lessonKindLabel(lesson.kind)],
                      )}
                    >
                      {lessonKindLabel(lesson.kind)}
                    </span>
                    <span className="text-[10.5px] text-dk-humo/80">{lesson.minutes} min</span>
                  </span>
                  <span className="mt-1 block text-[11.5px] leading-snug text-dk-humo">{lesson.summary}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export function AcademiaView() {
  const { value: completed, ready, save, clear } = useStoredJson<string[]>(
    PROGRESS_KEY,
    sanitizeCompleted,
    [],
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const overall = overallProgress(completed);
  const next = nextLesson(completed);

  if (!ready) return <Skeleton />;

  return (
    <div className="space-y-4">
      <section
        aria-label="Tu avance en la Academia"
        className="rounded-[26px] border border-dk-oro/45 bg-[linear-gradient(160deg,rgba(255,255,255,.95),rgba(248,244,238,.9))] px-6 py-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
              Programa completo · {TOTAL_LESSONS} lecciones · {TOTAL_MINUTES} min
            </p>
            <h2 className="mt-1.5 font-serif text-[1.55rem] leading-snug text-dk-cafe">
              {overall.done === 0
                ? "Tu primera lección te está esperando"
                : overall.done === TOTAL_LESSONS
                  ? "Programa completo"
                  : `Llevas ${overall.done} de ${TOTAL_LESSONS}`}
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-[1.75] text-dk-humo">
              {next
                ? `Siguiente: ${next.lesson.title} · ${next.lesson.minutes} min en ${next.course.slug === "runas" ? "Runas" : next.course.slug === "ciclos" ? "Ciclos" : "Fundamentos"}.`
                : "Puedes volver a cualquier lección cuando quieras. El avance se queda marcado."}
            </p>
            <div className="mt-4 max-w-[420px]">
              <MemberProgress
                value={overall.percent}
                label="Avance del programa"
                hint={`${overall.minutes} min de estudio registrados en este dispositivo`}
              />
            </div>
          </div>
          <div className="flex flex-col items-stretch gap-2">
            {next ? (
              <button
                type="button"
                onClick={() => {
                  save(toggleLesson(completed, next.lesson.id));
                  setFeedback(`«${next.lesson.title}» marcada como vista.`);
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-dk-oro bg-dk-oro px-5 text-[11px] font-semibold uppercase tracking-[.18em] text-dk-cafe transition hover:brightness-105"
              >
                Marcar la siguiente <ChevronRight size={14} aria-hidden="true" />
              </button>
            ) : null}
            {overall.done > 0 ? (
              <button
                type="button"
                onClick={() => {
                  clear();
                  setFeedback("Avance reiniciado. Las lecciones siguen disponibles.");
                }}
                className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-full border border-dk-linea bg-white/70 px-4 text-[10px] font-semibold uppercase tracking-[.16em] text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
              >
                <RotateCcw size={12} aria-hidden="true" /> Reiniciar avance
              </button>
            ) : null}
          </div>
        </div>
        {feedback ? (
          <p role="status" className="mt-4 rounded-xl bg-dk-arena/60 px-3 py-2 text-[11.5px] text-dk-humo">
            {feedback}
          </p>
        ) : null}
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        {COURSES.map((course) => (
          <CourseCard
            key={course.slug}
            course={course}
            completed={completed}
            onToggle={(lessonId) => {
              save(toggleLesson(completed, lessonId));
              setFeedback(null);
            }}
          />
        ))}
      </div>

      {overall.done === 0 ? (
        <MemberEmpty
          title="Sin prisa: empieza por una"
          body="Puedes marcar una lección sin haberla escuchado completa si ya sabes de qué va. El avance es tuyo y se puede reiniciar cuando quieras."
        />
      ) : null}
    </div>
  );
}
