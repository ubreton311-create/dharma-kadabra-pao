/**
 * Dashboard · Academia (editor) · Fase lógica PR C.
 *
 * ADMIN y COLLABORATOR crean y editan cursos, módulos y lecciones;
 * el estado DRAFT/PUBLISHED/ARCHIVED manda qué ve la alumna. Todo se
 * guarda en la base y queda en `AuditLog`. Sin cursos en la base, la
 * página lo dice en voz alta en lugar de inventar un catálogo.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, GraduationCap, Plus } from "lucide-react";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { FEATURES } from "../../../lib/features";
import { listarCursosAdmin, obtenerCursoAdmin, type CourseRow, type LessonRow } from "../../../lib/academia/service";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";
import { prisma } from "../../../lib/prisma";
import {
  borrarLeccionAction,
  borrarModuloAction,
  crearCursoAction,
  crearLeccionAction,
  crearModuloAction,
  editarCursoAction,
  editarLeccionAction,
  editarModuloAction,
} from "./actions";

export const dynamic = "force-dynamic";

const inputCls =
  "mt-1 w-full rounded-xl border border-dk-linea bg-white px-3 py-2 text-sm text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none";
const labelCls = "text-[10px] font-semibold uppercase tracking-[.16em] text-dk-oro-tinta";
const btnCls =
  "inline-flex items-center gap-1.5 rounded-full bg-dk-cafe px-4 py-2 text-xs font-semibold text-white transition hover:bg-dk-cafe/90 disabled:opacity-50";

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

function Casilla({ name, label, defaultChecked = false }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-xs text-dk-cafe">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-[#C49A5A]" />
      {label}
    </label>
  );
}

const ESTADO_ETIQUETA: Record<string, string> = {
  DRAFT: "Borrador",
  PUBLISHED: "Publicado",
  ARCHIVED: "Archivado",
};

function LeccionForm({ leccion, modules }: { leccion: LessonRow; modules: Array<{ id: string; title: string }> }) {
  return (
    <form action={editarLeccionAction} className="rounded-[14px] border border-dk-linea bg-white/70 p-3">
      <input type="hidden" name="lessonId" value={leccion.id} />
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Campo label="Título">
          <input name="title" required defaultValue={leccion.title} maxLength={160} className={inputCls} />
        </Campo>
        <Campo label="Slug (estable)">
          <input name="slug" required defaultValue={leccion.slug} maxLength={80} className={inputCls} />
        </Campo>
        <Campo label="Módulo">
          <select name="moduleId" defaultValue={leccion.moduleId} className={inputCls}>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </Campo>
        <div className="grid grid-cols-3 gap-2">
          <Campo label="Tipo">
            <select name="kind" defaultValue={leccion.kind} className={inputCls}>
              <option value="lectura">Lectura</option>
              <option value="audio">Audio</option>
              <option value="practica">Práctica</option>
            </select>
          </Campo>
          <Campo label="Minutos">
            <input name="minutes" type="number" min={1} max={600} defaultValue={leccion.minutes} className={inputCls} />
          </Campo>
          <Campo label="Posición">
            <input name="position" type="number" min={0} max={999} defaultValue={leccion.position} className={inputCls} />
          </Campo>
        </div>
      </div>
      <Campo label="Resumen (visible para todas)">
        <input name="summary" defaultValue={leccion.summary} maxLength={300} className={inputCls} />
      </Campo>
      <Campo label="Contenido de la lección">
        <textarea name="content" defaultValue={leccion.content} maxLength={20000} rows={4} className={inputCls} placeholder="El texto completo que lee la alumna…" />
      </Campo>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <Casilla name="isFreePreview" label="Muestra gratuita" defaultChecked={leccion.isFreePreview} />
        <button type="submit" className={btnCls}>
          Guardar lección
        </button>
      </div>
    </form>
  );
}

export default async function AcademiaDashboardPage() {
  const staff = await getStaffPrincipal();
  if (!staff) redirect("/login?callbackUrl=/dashboard/academia");
  const esEditor = staff.role === "ADMIN" || staff.role === "COLLABORATOR";
  if (!esEditor || !isRouteAllowedForRole(staff.role, "/dashboard/academia")) {
    redirect(DASHBOARD_HOME_BY_ROLE[staff.role]);
  }

  let cursos: Awaited<ReturnType<typeof listarCursosAdmin>> = [];
  let falloLectura = false;
  try {
    cursos = await listarCursosAdmin(prisma as never);
  } catch (error) {
    console.error("[dashboard/academia] No se pudo leer el catálogo:", error);
    falloLectura = true;
  }

  const totalLecciones = cursos.reduce((s, c) => s + c.totalLessons, 0);
  const totalMinutos = cursos.reduce((s, c) => s + c.totalMinutes, 0);
  const totalInscripciones = cursos.reduce((s, c) => s + c.inscripciones, 0);
  const publicados = cursos.filter((c) => c.status === "PUBLISHED").length;

  // Estructura completa (módulos y lecciones con contenido) para el editor.
  const estructuras = new Map<string, Awaited<ReturnType<typeof obtenerCursoAdmin>>>();
  if (!falloLectura) {
    for (const curso of cursos) {
      const estructura = await obtenerCursoAdmin(curso.id, prisma as never).catch(() => null);
      if (estructura?.ok) estructuras.set(curso.id, estructura);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
            Academia · Contenido
          </p>
          <h1 className="font-display text-4xl text-dk-cafe">Lo que se enseña</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-dk-humo">
            Cursos, módulos y lecciones reales. Solo lo <strong>Publicado</strong> llega al espacio
            de la alumna; el avance se guarda en el servidor con su cuenta.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs ${
              FEATURES.FEATURE_DK_ACADEMIA
                ? "border-dk-oro/50 bg-dk-oro/15 text-dk-oro-tinta"
                : "border-dk-linea bg-white text-dk-humo"
            }`}
          >
            {FEATURES.FEATURE_DK_ACADEMIA ? "Academia activa para alumnas" : "Academia apagada (flag)"}
          </span>
          <Link
            href="/mi-cuenta/academia"
            className="rounded-full border border-dk-linea bg-white px-3 py-1 text-xs text-dk-humo transition hover:border-dk-oro hover:text-dk-oro-tinta"
          >
            Ver como alumna →
          </Link>
        </div>
      </header>

      <StatGrid>
        <Stat label="Cursos" value={cursos.length} hint={`${publicados} publicados`} tone="gold" />
        <Stat label="Lecciones" value={totalLecciones} hint="En todos los cursos" />
        <Stat label="Minutos" value={totalMinutos} hint="Duración total estimada" />
        <Stat label="Inscripciones" value={totalInscripciones} hint="Alumnas inscritas (real)" />
      </StatGrid>

      {falloLectura ? (
        <p role="alert" className="rounded-[22px] border border-[#c8694b]/50 bg-[#f7e8df] px-5 py-4 text-sm text-[#8a3f28]">
          No pudimos leer el catálogo desde la base. Revisa la conexión (¿falta aplicar el esquema
          nuevo con <code className="rounded bg-white/70 px-1">prisma db push</code>?) y recarga.
        </p>
      ) : null}

      {!falloLectura && cursos.length === 0 ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <GraduationCap size={16} className="text-dk-oro-tinta" aria-hidden="true" />
              <CardTitle>Sin cursos todavía</CardTitle>
            </div>
            <CardDescription>
              La base está vacía. Siembra el catálogo editorial con{" "}
              <code className="rounded bg-dk-arena px-1 py-0.5">npm run seed:academia</code> o crea
              el primer curso con el formulario de abajo.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          {cursos.map((curso) => {
            const estructura = estructuras.get(curso.id);
            const cursoRow: CourseRow | null = estructura?.ok ? estructura.data.curso : null;
            const modules = estructura?.ok ? estructura.data.modules : [];
            return (
              <Card key={curso.id} className="min-w-0">
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>
                        {curso.title} <span className="italic text-dk-oro-tinta">{curso.accent}</span>
                      </CardTitle>
                      <CardDescription>
                        {curso.slug} · {curso.category || "sin categoría"} · {curso.totalLessons} lecciones ·{" "}
                        {curso.inscripciones} inscripciones ·{" "}
                        <span className="font-semibold text-dk-cafe">{ESTADO_ETIQUETA[curso.status] ?? curso.status}</span>
                        {curso.isFree ? " · gratuito" : " · premium"}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[.14em] text-dk-oro-tinta underline-offset-4 hover:underline">
                      Editar curso, módulos y lecciones
                    </summary>

                    {cursoRow ? (
                      <div className="mt-4 space-y-5">
                        <form action={editarCursoAction} className="space-y-2.5 rounded-[16px] border border-dk-linea bg-dk-crema/60 p-4">
                          <input type="hidden" name="courseId" value={curso.id} />
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <Campo label="Título">
                              <input name="title" required defaultValue={cursoRow.title} maxLength={120} className={inputCls} />
                            </Campo>
                            <Campo label="Acento (palabra final en dorado)">
                              <input name="accent" defaultValue={cursoRow.accent} maxLength={60} className={inputCls} />
                            </Campo>
                            <Campo label="Slug">
                              <input name="slug" required defaultValue={cursoRow.slug} maxLength={80} className={inputCls} />
                            </Campo>
                            <Campo label="Categoría">
                              <input name="category" defaultValue={cursoRow.category} maxLength={60} placeholder="Espiritualidad, Mente, Cuerpo…" className={inputCls} />
                            </Campo>
                            <Campo label="Nivel">
                              <select name="level" defaultValue={cursoRow.level} className={inputCls}>
                                <option value="Inicial">Inicial</option>
                                <option value="Intermedio">Intermedio</option>
                              </select>
                            </Campo>
                            <Campo label="Estado">
                              <select name="status" defaultValue={cursoRow.status} className={inputCls}>
                                <option value="PUBLISHED">Publicado</option>
                                <option value="DRAFT">Borrador</option>
                                <option value="ARCHIVED">Archivado</option>
                              </select>
                            </Campo>
                          </div>
                          <Campo label="Descripción">
                            <textarea name="description" defaultValue={cursoRow.description} maxLength={1000} rows={3} className={inputCls} />
                          </Campo>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Casilla name="isFree" label="Curso gratuito (sin membresía)" defaultChecked={cursoRow.isFree} />
                            <button type="submit" className={btnCls}>
                              Guardar curso
                            </button>
                          </div>
                        </form>

                        {modules.map((modulo) => (
                          <div key={modulo.id} className="rounded-[16px] border border-dk-linea p-4">
                            <form action={editarModuloAction} className="flex flex-wrap items-end gap-2">
                              <input type="hidden" name="moduleId" value={modulo.id} />
                              <div className="min-w-[180px] flex-1">
                                <Campo label="Módulo">
                                  <input name="title" required defaultValue={modulo.title} maxLength={120} className={inputCls} />
                                </Campo>
                              </div>
                              <div className="w-24">
                                <Campo label="Posición">
                                  <input name="position" type="number" min={0} max={999} defaultValue={modulo.position} className={inputCls} />
                                </Campo>
                              </div>
                              <button type="submit" className={btnCls}>
                                Guardar módulo
                              </button>
                            </form>

                            <div className="mt-3 space-y-2.5">
                              {modulo.lessons.map((leccion) => (
                                <LeccionForm key={leccion.id} leccion={leccion} modules={modules} />
                              ))}
                              {modulo.lessons.length === 0 ? (
                                <p className="text-xs text-dk-humo">Este módulo aún no tiene lecciones.</p>
                              ) : null}
                            </div>

                            <form action={borrarModuloAction} className="mt-3 flex flex-wrap items-center gap-3 border-t border-dk-linea pt-3">
                              <input type="hidden" name="moduleId" value={modulo.id} />
                              <Casilla name="confirmo" label="Confirmo borrar el módulo y sus lecciones" />
                              <button type="submit" className="rounded-full border border-[#c8694b]/60 px-3.5 py-1.5 text-xs font-semibold text-[#8a3f28] transition hover:bg-[#f7e8df]">
                                Borrar módulo
                              </button>
                            </form>

                            <div className="mt-2 space-y-1.5">
                              {modulo.lessons.map((leccion) => (
                                <form key={`del-${leccion.id}`} action={borrarLeccionAction} className="flex flex-wrap items-center gap-2 text-xs text-dk-humo">
                                  <input type="hidden" name="lessonId" value={leccion.id} />
                                  <span className="min-w-[160px] flex-1 truncate">{leccion.title}</span>
                                  <label className="flex items-center gap-1.5">
                                    <input type="checkbox" name="confirmo" required className="size-3.5 accent-[#C49A5A]" />
                                    Confirmo borrar
                                  </label>
                                  <button
                                    type="submit"
                                    className="rounded-full border border-[#c8694b]/60 px-3 py-1 font-semibold text-[#8a3f28] transition hover:bg-[#f7e8df]"
                                  >
                                    Borrar
                                  </button>
                                </form>
                              ))}
                            </div>
                          </div>
                        ))}

                        <form action={crearModuloAction} className="flex flex-wrap items-end gap-2 rounded-[16px] border border-dashed border-dk-linea p-4">
                          <input type="hidden" name="courseId" value={curso.id} />
                          <div className="min-w-[180px] flex-1">
                            <Campo label="Nuevo módulo">
                              <input name="title" required maxLength={120} placeholder="Título del módulo" className={inputCls} />
                            </Campo>
                          </div>
                          <div className="w-24">
                            <Campo label="Posición">
                              <input name="position" type="number" min={0} max={999} defaultValue={modules.length} className={inputCls} />
                            </Campo>
                          </div>
                          <button type="submit" className={btnCls}>
                            <Plus size={13} aria-hidden="true" /> Agregar módulo
                          </button>
                        </form>

                        {modules.length > 0 ? (
                          <form action={crearLeccionAction} className="space-y-2.5 rounded-[16px] border border-dashed border-dk-linea p-4">
                            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-dk-oro-tinta">
                              <BookOpen size={13} aria-hidden="true" /> Nueva lección
                            </p>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              <Campo label="Módulo">
                                <select name="moduleId" required className={inputCls}>
                                  {modules.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.title}
                                    </option>
                                  ))}
                                </select>
                              </Campo>
                              <Campo label="Slug (estable, ej. runas-5)">
                                <input name="slug" required maxLength={80} className={inputCls} />
                              </Campo>
                              <Campo label="Título">
                                <input name="title" required maxLength={160} className={inputCls} />
                              </Campo>
                              <div className="grid grid-cols-3 gap-2">
                                <Campo label="Tipo">
                                  <select name="kind" className={inputCls}>
                                    <option value="lectura">Lectura</option>
                                    <option value="audio">Audio</option>
                                    <option value="practica">Práctica</option>
                                  </select>
                                </Campo>
                                <Campo label="Minutos">
                                  <input name="minutes" type="number" min={1} max={600} defaultValue={5} className={inputCls} />
                                </Campo>
                                <Campo label="Posición">
                                  <input name="position" type="number" min={0} max={999} defaultValue={1} className={inputCls} />
                                </Campo>
                              </div>
                            </div>
                            <Campo label="Resumen">
                              <input name="summary" maxLength={300} className={inputCls} />
                            </Campo>
                            <Campo label="Contenido">
                              <textarea name="content" maxLength={20000} rows={4} className={inputCls} placeholder="El texto completo que lee la alumna…" />
                            </Campo>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Casilla name="isFreePreview" label="Muestra gratuita" />
                              <button type="submit" className={btnCls}>
                                <Plus size={13} aria-hidden="true" /> Crear lección
                              </button>
                            </div>
                          </form>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-dk-humo">No pudimos cargar el detalle de este curso.</p>
                    )}
                  </details>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="h-fit min-w-0">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Plus size={16} className="text-dk-oro-tinta" aria-hidden="true" />
              <CardTitle>Nuevo curso</CardTitle>
            </div>
            <CardDescription>
              Crea el curso en borrador y publícalo cuando esté listo. Las lecciones se agregan
              desde su tarjeta.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={crearCursoAction} className="space-y-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Campo label="Título">
                  <input name="title" required maxLength={120} className={inputCls} />
                </Campo>
                <Campo label="Acento">
                  <input name="accent" maxLength={60} className={inputCls} />
                </Campo>
                <Campo label="Slug">
                  <input name="slug" required maxLength={80} placeholder="mi-curso" className={inputCls} />
                </Campo>
                <Campo label="Categoría">
                  <input name="category" maxLength={60} placeholder="Espiritualidad…" className={inputCls} />
                </Campo>
                <Campo label="Nivel">
                  <select name="level" className={inputCls}>
                    <option value="Inicial">Inicial</option>
                    <option value="Intermedio">Intermedio</option>
                  </select>
                </Campo>
                <Campo label="Estado">
                  <select name="status" className={inputCls}>
                    <option value="DRAFT">Borrador</option>
                    <option value="PUBLISHED">Publicado</option>
                  </select>
                </Campo>
              </div>
              <Campo label="Descripción">
                <textarea name="description" maxLength={1000} rows={3} className={inputCls} />
              </Campo>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Casilla name="isFree" label="Curso gratuito" />
                <button type="submit" className={btnCls}>
                  Crear curso
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <p className="rounded-[22px] border border-dk-linea bg-white/60 px-5 py-4 text-[12px] leading-relaxed text-dk-humo">
        El avance de cada alumna se guarda en el servidor por lección y el porcentaje se calcula
        aquí: ningún número visible sale del navegador. La bitácora de las alumnas no aparece en
        este panel ni en ningún otro.
      </p>
    </div>
  );
}
