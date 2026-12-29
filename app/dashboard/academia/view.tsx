/**
 * Dashboard · Academia
 *
 * El catálogo editorial de la Academia, con lo que necesita saber quien opera:
 * qué cursos hay, cuántas lecciones y minutos suman, si el flag está encendido
 * y de dónde sale el avance de cada alumna (del dispositivo, por ahora).
 *
 * No se edita contenido aquí: las lecciones viven en `lib/member/academia.ts`
 * hasta que la Academia tenga su propio modelo y su editor.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, Clock, GraduationCap } from "lucide-react";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { FEATURES } from "../../../lib/features";
import { COURSES, TOTAL_LESSONS, TOTAL_MINUTES, lessonKindLabel } from "../../../lib/member/academia";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";

export const dynamic = "force-dynamic";

export default async function AcademiaDashboardPage() {
  const staff = await getStaffPrincipal();
  if (!staff) redirect("/login?callbackUrl=/dashboard/academia");
  if (staff.role !== "ADMIN" || !isRouteAllowedForRole(staff.role, "/dashboard/academia")) {
    redirect(DASHBOARD_HOME_BY_ROLE[staff.role]);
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
            Tres cursos cortos pensados para acompañar la práctica, no para llenar horas. El
            catálogo es el mismo que ve la alumna en su espacio.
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
            {FEATURES.FEATURE_DK_ACADEMIA ? "Cuenta de alumna activa" : "Avance solo en dispositivo"}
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
        <Stat label="Cursos" value={COURSES.length} hint="Catálogo vigente" tone="gold" />
        <Stat label="Lecciones" value={TOTAL_LESSONS} hint="Cuatro por curso" />
        <Stat label="Minutos" value={TOTAL_MINUTES} hint="Duración total estimada" />
        <Stat
          label="Avance"
          value={FEATURES.FEATURE_DK_ACADEMIA ? "En cuenta" : "Local"}
          hint={
            FEATURES.FEATURE_DK_ACADEMIA
              ? "Se guarda con la cuenta de la alumna"
              : "Se guarda en el navegador de cada persona"
          }
        />
      </StatGrid>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Cursos</CardTitle>
              <CardDescription>Orden en el que aparecen en el espacio de miembro.</CardDescription>
            </div>
            <GraduationCap size={18} className="text-dk-oro-tinta" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="min-w-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Curso</TableHead>
                    <TableHead>Nivel</TableHead>
                    <TableHead className="text-right">Lecciones</TableHead>
                    <TableHead className="text-right">Minutos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {COURSES.map((course) => (
                    <TableRow key={course.slug}>
                      <TableCell>
                        <span className="block font-medium">{course.title} {course.accent}</span>
                        <span className="block text-xs text-dk-humo">{course.description}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-dk-humo">{course.level}</TableCell>
                      <TableCell className="text-right tabular-nums">{course.lessons.length}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {course.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <div className="flex items-center gap-2">
              <BookOpen size={16} className="text-dk-oro-tinta" aria-hidden="true" />
              <CardTitle>Lecciones</CardTitle>
            </div>
            <CardDescription>Una lista para revisar el orden de estudio.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-2.5">
              {COURSES.flatMap((course) => course.lessons).map((lesson, index) => (
                <li key={lesson.id} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-dk-arena text-[10px] font-semibold tabular-nums text-dk-oro-tinta">
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-dk-cafe">{lesson.title}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-dk-humo">
                      <Clock size={11} aria-hidden="true" /> {lesson.minutes} min · {lessonKindLabel(lesson.kind)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      <p className="rounded-[22px] border border-dk-linea bg-white/60 px-5 py-4 text-[12px] leading-relaxed text-dk-humo">
        Las lecciones de esta fase son contenido editorial del repositorio. Cuando la Academia tenga
        modelo propio, este panel pasará a editar cursos y lecciones; hasta entonces, cambiar un
        texto es un cambio de código y el avance de cada alumna no sale de su dispositivo.
      </p>
    </div>
  );
}
