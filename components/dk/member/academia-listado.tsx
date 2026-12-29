/**
 * Academia real · Fase lógica PR C (componente de servidor).
 *
 * Lee el catálogo publicado desde la base: cursos, módulos, lecciones y
 * avance calculado en el servidor. La lección protegida se muestra con
 * candado y sin contenido; la muestra gratuita se abre sin membresía.
 * Inscripción y marcado de lecciones son islas de cliente que refrescan
 * la página al guardar.
 */

import { BookOpen, ChevronRight, Lock } from "lucide-react";
import { MemberEmpty, MemberPill, MemberProgress, cx } from "./parts";
import { EnrollButton, LessonToggle } from "./academia-acciones";
import { listarCursos, obtenerCurso, type CursoDetalle } from "@/lib/academia/service";
import { lessonKindLabel } from "@/lib/member/academia";
import { prisma } from "@/lib/prisma";

const KIND_TONE: Record<string, string> = {
  Audio: "bg-dk-oro/18 text-dk-oro-tinta",
  Lectura: "bg-dk-arena/80 text-dk-humo",
  Práctica: "bg-[#e7efe4] text-[#335a38]",
};

function CursoCardReal({ curso, tieneAcceso }: { curso: CursoDetalle; tieneAcceso: boolean }) {
  const progreso = curso.miProgreso ?? { done: 0, total: curso.totalLessons, percent: 0 };
  const puedeMarcar = curso.inscrito;

  return (
    <article className="flex h-full flex-col rounded-[24px] border border-dk-linea bg-white/60 px-5 py-5">
      <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">
        {curso.level} · {curso.totalLessons} lecciones{curso.category ? ` · ${curso.category}` : ""}
      </p>
      <h2 className="mt-1.5 font-serif text-[1.35rem] leading-snug text-dk-cafe">
        {curso.title} <em className="italic text-dk-oro-tinta">{curso.accent}</em>
      </h2>
      <p className="mt-2 text-[12.5px] leading-[1.7] text-dk-humo">{curso.description}</p>

      <div className="mt-3">
        <MemberPill tone={curso.isFree ? "ok" : "gold"}>
          {curso.isFree ? "Curso gratuito" : "Con tu membresía"}
        </MemberPill>
      </div>

      <div className="mt-4">
        <MemberProgress
          value={progreso.percent}
          label="Avance del curso"
          hint={
            curso.inscrito
              ? `${progreso.done} de ${progreso.total} lecciones`
              : "Inscríbete para guardar tu avance"
          }
        />
      </div>

      <div className="mt-4 space-y-4">
        {curso.modules.map((modulo) => (
          <section key={modulo.id} aria-label={modulo.title}>
            {curso.totalModules > 1 ? (
              <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[.18em] text-dk-humo/80">
                {modulo.title}
              </h3>
            ) : null}
            <ul className="space-y-2">
              {modulo.lessons.map((leccion) => {
                const protegida = leccion.content === null;
                return (
                  <li
                    key={leccion.slug}
                    className={cx(
                      "flex items-start gap-3 rounded-[16px] border px-3 py-2.5",
                      leccion.completada
                        ? "border-dk-oro/50 bg-dk-oro/10"
                        : "border-transparent bg-dk-crema/50",
                    )}
                  >
                    <LessonToggle
                      courseSlug={curso.slug}
                      lessonSlug={leccion.slug}
                      completada={leccion.completada}
                      puedeMarcar={puedeMarcar}
                      titulo={leccion.title}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5 text-[12.5px] leading-snug text-dk-cafe">
                        {leccion.title}
                        {protegida ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-dk-arena/80 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.12em] text-dk-humo">
                            <Lock size={9} aria-hidden="true" /> Con membresía
                          </span>
                        ) : leccion.isFreePreview ? (
                          <span className="inline-flex items-center rounded-full bg-dk-oro/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.12em] text-dk-oro-tinta">
                            Muestra gratuita
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={cx(
                            "rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.14em]",
                            KIND_TONE[lessonKindLabel(leccion.kind as "audio" | "lectura" | "practica")] ?? KIND_TONE.Lectura,
                          )}
                        >
                          {lessonKindLabel(leccion.kind as "audio" | "lectura" | "practica")}
                        </span>
                        <span className="text-[10.5px] text-dk-humo/80">{leccion.minutes} min</span>
                      </span>
                      <span className="mt-1 block text-[11.5px] leading-snug text-dk-humo">{leccion.summary}</span>
                      {leccion.content ? (
                        <details className="group mt-1.5">
                          <summary className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-dk-oro-tinta underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
                            Leer la lección
                            <ChevronRight size={12} aria-hidden="true" className="transition-transform group-open:rotate-90" />
                          </summary>
                          <p className="mt-2 whitespace-pre-line text-[12.5px] leading-[1.75] text-dk-cafe/90">
                            {leccion.content}
                          </p>
                        </details>
                      ) : (
                        <span className="mt-1 block text-[11px] text-dk-humo/70">
                          {curso.inscrito
                            ? "El contenido se abre con tu membresía."
                            : "Inscríbete para leer esta lección completa."}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {!curso.inscrito ? (
        <div className="mt-auto pt-4">
          <EnrollButton slug={curso.slug} tieneAcceso={tieneAcceso} isFree={curso.isFree} />
        </div>
      ) : null}
    </article>
  );
}

export async function AcademiaListado({
  customerId,
  tieneAcceso,
}: {
  customerId: string | null;
  tieneAcceso: boolean;
}) {
  let resumenes: Awaited<ReturnType<typeof listarCursos>> = [];
  let falloLectura = false;
  try {
    resumenes = await listarCursos({ viewerId: customerId }, prisma as never);
  } catch (error) {
    console.error("[academia] No se pudo leer el catálogo real:", error);
    falloLectura = true;
  }

  if (falloLectura) {
    return (
      <MemberEmpty
        icon={BookOpen}
        title="Aún no podemos leer la Academia"
        body="La base de datos no respondió. Vuelve en unos minutos: tu avance, cuando exista, estará guardado con tu cuenta."
      />
    );
  }

  if (resumenes.length === 0) {
    return (
      <MemberEmpty
        icon={BookOpen}
        title="La Academia se está preparando"
        body="Todavía no hay cursos publicados. Cuando el equipo los publique, aparecerán aquí con sus lecciones."
      />
    );
  }

  const detalles = await Promise.all(
    resumenes.map(async (resumen) => {
      const detalle = await obtenerCurso(
        { slug: resumen.slug, viewerId: customerId, tieneAcceso },
        prisma as never,
      ).catch(() => null);
      return detalle?.ok ? detalle.data : null;
    }),
  );
  const cursos = detalles.filter((c): c is CursoDetalle => c !== null);

  const totalLecciones = cursos.reduce((s, c) => s + c.totalLessons, 0);
  const totalMinutos = cursos.reduce((s, c) => s + c.totalMinutes, 0);
  const hechas = cursos.reduce((s, c) => s + (c.miProgreso?.done ?? 0), 0);
  const percent = totalLecciones > 0 ? Math.round((hechas / totalLecciones) * 100) : 0;
  const siguiente = cursos.find((c) => c.siguienteLeccionSlug);

  return (
    <div className="space-y-4">
      <section
        aria-label="Tu avance en la Academia"
        className="rounded-[26px] border border-dk-oro/45 bg-[linear-gradient(160deg,rgba(255,255,255,.95),rgba(248,244,238,.9))] px-6 py-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-dk-oro-tinta">
              Programa completo · {totalLecciones} lecciones · {totalMinutos} min
            </p>
            <h2 className="mt-1.5 font-serif text-[1.55rem] leading-snug text-dk-cafe">
              {hechas === 0
                ? "Tu primera lección te está esperando"
                : hechas === totalLecciones && totalLecciones > 0
                  ? "Programa completo"
                  : `Llevas ${hechas} de ${totalLecciones}`}
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-[1.75] text-dk-humo">
              {siguiente
                ? "Tu avance se guarda con tu cuenta: sigue donde ibas, en cualquier dispositivo."
                : totalLecciones > 0 && hechas === totalLecciones
                  ? "Puedes volver a cualquier lección cuando quieras. El avance quedó marcado."
                  : "Inscríbete a un curso para empezar a guardar tu avance con tu cuenta."}
            </p>
            <div className="mt-4 max-w-[420px]">
              <MemberProgress
                value={percent}
                label="Avance del programa"
                hint={`${hechas} de ${totalLecciones} lecciones completadas`}
              />
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        {cursos.map((curso) => (
          <CursoCardReal key={curso.slug} curso={curso} tieneAcceso={tieneAcceso} />
        ))}
      </div>
    </div>
  );
}
