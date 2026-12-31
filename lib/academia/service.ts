/**
 * Academia real · Fase lógica PR C (servicio de datos).
 *
 * Misma forma que `lib/circles/service.ts`: base inyectable, resultado
 * uniforme `{ ok, data } | { ok: false, status, error, code }`.
 *
 * Reglas que viven aquí:
 * - El espacio de miembro solo ve cursos `PUBLISHED`; borrador/archivado
 *   responde el mismo 404 que uno inexistente.
 * - El contenido de una lección solo sale si es muestra gratuita
 *   (`isFreePreview`) o si la persona está inscrita y el curso es gratuito
 *   o tiene `ACADEMIA_ACCESS`.
 * - El avance se calcula en el servidor desde `LessonProgress`: porcentaje
 *   del curso = lecciones completadas / total del curso. Nada de porcentajes
 *   que dependan del cliente.
 */
import { prisma } from "../prisma";

/* ---------------------------------- filas ---------------------------------- */

export interface CourseRow {
  id: string;
  slug: string;
  title: string;
  accent: string;
  description: string;
  level: string;
  category: string;
  isFree: boolean;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CourseModuleRow {
  id: string;
  courseId: string;
  title: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface LessonRow {
  id: string;
  slug: string;
  moduleId: string;
  courseId: string;
  title: string;
  summary: string;
  content: string;
  kind: string;
  minutes: number;
  position: number;
  isFreePreview: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EnrollmentRow {
  id: string;
  courseId: string;
  customerId: string;
  enrolledAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface LessonProgressRow {
  id: string;
  enrollmentId: string;
  lessonId: string;
  customerId: string;
  percent: number;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

type Delegate<T> = {
  findMany(args: any): Promise<T[]>;
  findUnique(args: any): Promise<T | null>;
  findFirst?(args: any): Promise<T | null>;
  create(args: any): Promise<T>;
  update(args: any): Promise<T>;
  upsert?(args: any): Promise<T>;
  delete?(args: any): Promise<T>;
};

export interface AcademiaDb {
  course: Delegate<CourseRow>;
  courseModule: Delegate<CourseModuleRow>;
  lesson: Delegate<LessonRow>;
  enrollment: Delegate<EnrollmentRow>;
  lessonProgress: Delegate<LessonProgressRow>;
}

function prismaDb(): AcademiaDb {
  return prisma as unknown as AcademiaDb;
}

function esUnicoDuplicado(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/* -------------------------------- resultado -------------------------------- */

export type AcademiaFailure = { ok: false; status: number; error: string; code?: string };
export type AcademiaResult<T> = { ok: true; data: T } | AcademiaFailure;

const noExiste = (que = "curso"): AcademiaFailure => ({
  ok: false,
  status: 404,
  error: que === "curso" ? "Ese curso no existe." : `Ese ${que} no existe.`,
  code: "NOT_FOUND",
});

/** Progreso del curso desde conteos reales (pura, testeable). */
export function calcularProgreso(done: number, total: number): { done: number; total: number; percent: number } {
  const safeDone = Math.max(0, Math.min(done, total));
  return { done: safeDone, total, percent: total === 0 ? 0 : Math.round((safeDone / total) * 100) };
}

/* ----------------------------------- DTOs ----------------------------------- */

export interface LeccionDto {
  slug: string;
  title: string;
  summary: string;
  kind: string;
  minutes: number;
  position: number;
  isFreePreview: boolean;
  /** `null` cuando la lección está protegida para esta vista. */
  content: string | null;
  completada: boolean;
  percent: number;
}

export interface ModuloDto {
  id: string;
  title: string;
  position: number;
  lessons: LeccionDto[];
}

export interface MiProgreso {
  done: number;
  total: number;
  percent: number;
}

export interface CursoResumen {
  slug: string;
  title: string;
  accent: string;
  description: string;
  level: string;
  category: string;
  isFree: boolean;
  totalModules: number;
  totalLessons: number;
  totalMinutes: number;
  inscrito: boolean;
  miProgreso: MiProgreso | null;
  siguienteLeccionSlug: string | null;
}

export interface CursoDetalle extends CursoResumen {
  modules: ModuloDto[];
}

export interface CursoAdmin extends CursoResumen {
  id: string;
  status: string;
  inscripciones: number;
}

/* --------------------------------- lecturas --------------------------------- */

async function enrollmentsDe(db: AcademiaDb, customerId: string | null): Promise<Map<string, EnrollmentRow>> {
  const mapa = new Map<string, EnrollmentRow>();
  if (!customerId) return mapa;
  const filas = await db.enrollment.findMany({ where: { customerId } });
  for (const fila of filas) mapa.set(fila.courseId, fila);
  return mapa;
}

async function progresoPorEnrollment(
  db: AcademiaDb,
  enrollmentIds: string[],
): Promise<Map<string, LessonProgressRow[]>> {
  const mapa = new Map<string, LessonProgressRow[]>();
  if (enrollmentIds.length === 0) return mapa;
  const filas = await db.lessonProgress.findMany({
    where: { enrollmentId: { in: enrollmentIds } },
  });
  for (const fila of filas) {
    const lista = mapa.get(fila.enrollmentId) ?? [];
    lista.push(fila);
    mapa.set(fila.enrollmentId, lista);
  }
  return mapa;
}

function ordenLecciones(a: LessonRow, b: LessonRow): number {
  return a.position - b.position || a.title.localeCompare(b.title, "es");
}

export async function listarCursos(
  entrada: { viewerId: string | null },
  db: AcademiaDb = prismaDb(),
): Promise<CursoResumen[]> {
  const cursos = await db.course.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { createdAt: "asc" },
  });
  if (cursos.length === 0) return [];

  const ids = cursos.map((c) => c.id);
  const [lecciones, mias] = await Promise.all([
    db.lesson.findMany({ where: { courseId: { in: ids } } }),
    enrollmentsDe(db, entrada.viewerId),
  ]);
  const progresos = await progresoPorEnrollment(db, [...mias.values()].map((e) => e.id));

  const porCurso = new Map<string, LessonRow[]>();
  for (const leccion of lecciones) {
    const lista = porCurso.get(leccion.courseId) ?? [];
    lista.push(leccion);
    porCurso.set(leccion.courseId, lista);
  }

  return cursos.map((curso) => {
    const propias = (porCurso.get(curso.id) ?? []).sort(ordenLecciones);
    const enrollment = mias.get(curso.id) ?? null;
    const filasProgreso = enrollment ? progresos.get(enrollment.id) ?? [] : [];
    const completadas = new Set(
      filasProgreso.filter((p) => p.completedAt).map((p) => p.lessonId),
    );
    const siguiente = enrollment
      ? propias.find((l) => !completadas.has(l.id)) ?? null
      : null;

    return {
      slug: curso.slug,
      title: curso.title,
      accent: curso.accent,
      description: curso.description,
      level: curso.level,
      category: curso.category,
      isFree: curso.isFree,
      totalModules: new Set(propias.map((l) => l.moduleId)).size,
      totalLessons: propias.length,
      totalMinutes: propias.reduce((sum, l) => sum + l.minutes, 0),
      inscrito: Boolean(enrollment),
      miProgreso: enrollment ? calcularProgreso(completadas.size, propias.length) : null,
      siguienteLeccionSlug: siguiente?.slug ?? null,
    } satisfies CursoResumen;
  });
}

function puedeLeer(curso: CourseRow, leccion: LessonRow, inscrito: boolean, tieneAcceso: boolean): boolean {
  if (leccion.isFreePreview) return true;
  return inscrito && (curso.isFree || tieneAcceso);
}

export async function obtenerCurso(
  entrada: { slug: string; viewerId: string | null; tieneAcceso: boolean },
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<CursoDetalle>> {
  const curso = await db.course.findUnique({ where: { slug: entrada.slug } });
  if (!curso || curso.status !== "PUBLISHED") return noExiste();

  const [modulos, lecciones, mias] = await Promise.all([
    db.courseModule.findMany({
      where: { courseId: curso.id },
      orderBy: { position: "asc" },
    }),
    db.lesson.findMany({
      where: { courseId: curso.id },
      orderBy: { position: "asc" },
    }),
    enrollmentsDe(db, entrada.viewerId),
  ]);

  const enrollment = mias.get(curso.id) ?? null;
  const progresos = enrollment
    ? await progresoPorEnrollment(db, [enrollment.id])
    : new Map<string, LessonProgressRow[]>();
  const filasProgreso = enrollment ? progresos.get(enrollment.id) ?? [] : [];
  const progresoPorLeccion = new Map(filasProgreso.map((p) => [p.lessonId, p]));

  const ordenadas = [...lecciones].sort(ordenLecciones);
  const completadas = new Set(filasProgreso.filter((p) => p.completedAt).map((p) => p.lessonId));
  const siguiente = enrollment ? ordenadas.find((l) => !completadas.has(l.id)) ?? null : null;
  const inscrito = Boolean(enrollment);

  const modules: ModuloDto[] = [...modulos]
    .sort((a, b) => a.position - b.position || a.title.localeCompare(b.title, "es"))
    .map((modulo) => ({
      id: modulo.id,
      title: modulo.title,
      position: modulo.position,
      lessons: ordenadas
        .filter((l) => l.moduleId === modulo.id)
        .map((leccion) => {
          const progreso = progresoPorLeccion.get(leccion.id);
          return {
            slug: leccion.slug,
            title: leccion.title,
            summary: leccion.summary,
            kind: leccion.kind,
            minutes: leccion.minutes,
            position: leccion.position,
            isFreePreview: leccion.isFreePreview,
            content: puedeLeer(curso, leccion, inscrito, entrada.tieneAcceso) ? leccion.content : null,
            completada: Boolean(progreso?.completedAt),
            percent: progreso?.percent ?? 0,
          } satisfies LeccionDto;
        }),
    }));

  return {
    ok: true,
    data: {
      slug: curso.slug,
      title: curso.title,
      accent: curso.accent,
      description: curso.description,
      level: curso.level,
      category: curso.category,
      isFree: curso.isFree,
      totalModules: modulos.length,
      totalLessons: ordenadas.length,
      totalMinutes: ordenadas.reduce((sum, l) => sum + l.minutes, 0),
      inscrito,
      miProgreso: inscrito ? calcularProgreso(completadas.size, ordenadas.length) : null,
      siguienteLeccionSlug: siguiente?.slug ?? null,
      modules,
    },
  };
}

/* ------------------------------- inscripción -------------------------------- */

/** Curso publicado por slug (para que el handler decida el entitlement). */
export async function cursoPublicado(
  slug: string,
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<CourseRow>> {
  const curso = await db.course.findUnique({ where: { slug } });
  if (!curso || curso.status !== "PUBLISHED") return noExiste();
  return { ok: true, data: curso };
}

export async function inscribirse(
  entrada: { slug: string; customerId: string },
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ slug: string; inscrito: true; yaEstaba: boolean }>> {
  const curso = await cursoPublicado(entrada.slug, db);
  if (!curso.ok) return curso;

  const existente = await db.enrollment.findFirst!({
    where: { courseId: curso.data.id, customerId: entrada.customerId },
  });
  if (existente) {
    return { ok: true, data: { slug: curso.data.slug, inscrito: true, yaEstaba: true } };
  }
  try {
    await db.enrollment.create({
      data: { courseId: curso.data.id, customerId: entrada.customerId },
    });
  } catch (error) {
    if (esUnicoDuplicado(error)) {
      return { ok: true, data: { slug: curso.data.slug, inscrito: true, yaEstaba: true } };
    }
    throw error;
  }
  return { ok: true, data: { slug: curso.data.slug, inscrito: true, yaEstaba: false } };
}

/* ---------------------------------- progreso --------------------------------- */

export interface ResultadoProgreso {
  lessonSlug: string;
  completada: boolean;
  percentLeccion: number;
  curso: MiProgreso;
  siguienteLeccionSlug: string | null;
}

export async function registrarProgreso(
  entrada: {
    slug: string;
    customerId: string;
    lessonRef: string;
    tieneAcceso: boolean;
    completed?: boolean;
    percent?: number;
  },
  now: Date = new Date(),
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<ResultadoProgreso>> {
  const cursoRes = await cursoPublicado(entrada.slug, db);
  if (!cursoRes.ok) return cursoRes;
  const curso = cursoRes.data;

  let enrollment = await db.enrollment.findFirst!({
    where: { courseId: curso.id, customerId: entrada.customerId },
  });
  if (!enrollment) {
    if (!curso.isFree && !entrada.tieneAcceso) {
      return {
        ok: false,
        status: 403,
        error: "Este curso es parte de la membresía anual. Actívala para guardar tu avance.",
        code: "MEMBERSHIP_REQUIRED",
      };
    }
    enrollment = await db.enrollment.create({
      data: { courseId: curso.id, customerId: entrada.customerId },
    });
  }

  const leccion =
    (await db.lesson.findFirst!({ where: { courseId: curso.id, id: entrada.lessonRef } })) ??
    (await db.lesson.findFirst!({ where: { courseId: curso.id, slug: entrada.lessonRef } }));
  if (!leccion) return noExiste("lección");

  const previa = await db.lessonProgress.findFirst!({
    where: { enrollmentId: enrollment.id, lessonId: leccion.id },
  });

  let percent: number;
  if (entrada.completed === true) percent = 100;
  else if (entrada.completed === false) percent = 0;
  else if (typeof entrada.percent === "number") percent = Math.max(0, Math.min(100, Math.round(entrada.percent)));
  else percent = previa?.percent ?? 0;

  const completada = percent >= 100;
  const fila = await db.lessonProgress.upsert!({
    where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId: leccion.id } },
    create: {
      enrollmentId: enrollment.id,
      lessonId: leccion.id,
      customerId: entrada.customerId,
      percent,
      completedAt: completada ? now : null,
    },
    update: {
      percent,
      completedAt: completada ? previa?.completedAt ?? now : null,
    },
  });

  // PR 6 · Cozy proactivo: al completar una lección (primera vez), dejar el
  // seguimiento «¿Cómo te sentiste después de…?» listo en sus avisos.
  if (completada && !previa?.completedAt) {
    try {
      const { crearSeguimientoCozy } = await import("../holistica/cozy-followup");
      await crearSeguimientoCozy(db as unknown as Parameters<typeof crearSeguimientoCozy>[0], entrada.customerId, {
        tipo: "leccion",
        refId: `${curso.id}:${leccion.id}`,
        titulo: leccion.title,
        cuando: now,
      });
    } catch {
      /* El seguimiento nunca rompe el guardado del avance. */
    }
  }

  const [todas, progresos] = await Promise.all([
    db.lesson.findMany({ where: { courseId: curso.id }, orderBy: { position: "asc" } }),
    db.lessonProgress.findMany({ where: { enrollmentId: enrollment.id } }),
  ]);
  const hechas = new Set(progresos.filter((p) => p.completedAt).map((p) => p.lessonId));
  const ordenadas = [...todas].sort(ordenLecciones);
  const siguiente = ordenadas.find((l) => !hechas.has(l.id)) ?? null;

  return {
    ok: true,
    data: {
      lessonSlug: leccion.slug,
      completada: Boolean(fila.completedAt),
      percentLeccion: fila.percent,
      curso: calcularProgreso(hechas.size, ordenadas.length),
      siguienteLeccionSlug: siguiente?.slug ?? null,
    },
  };
}

/* ------------------------------ administración ------------------------------ */

export async function listarCursosAdmin(db: AcademiaDb = prismaDb()): Promise<CursoAdmin[]> {
  const cursos = await db.course.findMany({ orderBy: { createdAt: "asc" } });
  if (cursos.length === 0) return [];
  const ids = cursos.map((c) => c.id);
  const [lecciones, inscripciones] = await Promise.all([
    db.lesson.findMany({ where: { courseId: { in: ids } } }),
    db.enrollment.findMany({ where: { courseId: { in: ids } } }),
  ]);
  const porCurso = new Map<string, LessonRow[]>();
  for (const l of lecciones) {
    const lista = porCurso.get(l.courseId) ?? [];
    lista.push(l);
    porCurso.set(l.courseId, lista);
  }
  const conteoInsc = new Map<string, number>();
  for (const e of inscripciones) conteoInsc.set(e.courseId, (conteoInsc.get(e.courseId) ?? 0) + 1);

  return cursos.map((curso) => {
    const propias = porCurso.get(curso.id) ?? [];
    return {
      id: curso.id,
      slug: curso.slug,
      title: curso.title,
      accent: curso.accent,
      description: curso.description,
      level: curso.level,
      category: curso.category,
      isFree: curso.isFree,
      status: curso.status,
      inscripciones: conteoInsc.get(curso.id) ?? 0,
      totalModules: new Set(propias.map((l) => l.moduleId)).size,
      totalLessons: propias.length,
      totalMinutes: propias.reduce((s, l) => s + l.minutes, 0),
      inscrito: false,
      miProgreso: null,
      siguienteLeccionSlug: null,
    } satisfies CursoAdmin;
  });
}

export interface EntradaCurso {
  slug: string;
  title: string;
  accent?: string;
  description?: string;
  level?: string;
  category?: string;
  isFree?: boolean;
  status?: string;
}

const duplicaSlug = (slug: string): AcademiaFailure => ({
  ok: false,
  status: 409,
  error: `Ya existe un curso con el slug «${slug}».`,
  code: "SLUG_TAKEN",
});

export async function crearCurso(
  entrada: EntradaCurso,
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string; slug: string }>> {
  try {
    const fila = await db.course.create({
      data: {
        slug: entrada.slug,
        title: entrada.title,
        accent: entrada.accent ?? "",
        description: entrada.description ?? "",
        level: entrada.level ?? "Inicial",
        category: entrada.category ?? "",
        isFree: entrada.isFree ?? false,
        status: entrada.status ?? "DRAFT",
      },
    });
    return { ok: true, data: { id: fila.id, slug: fila.slug } };
  } catch (error) {
    if (esUnicoDuplicado(error)) return duplicaSlug(entrada.slug);
    throw error;
  }
}

export async function editarCurso(
  id: string,
  parche: Partial<Omit<EntradaCurso, "slug">> & { slug?: string },
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string; slug: string }>> {
  const actual = await db.course.findUnique({ where: { id } });
  if (!actual) return noExiste();
  try {
    const fila = await db.course.update({ where: { id }, data: parche });
    return { ok: true, data: { id: fila.id, slug: fila.slug } };
  } catch (error) {
    if (esUnicoDuplicado(error)) return duplicaSlug(parche.slug ?? actual.slug);
    throw error;
  }
}

export async function crearModulo(
  courseId: string,
  entrada: { title: string; position?: number },
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string }>> {
  const curso = await db.course.findUnique({ where: { id: courseId } });
  if (!curso) return noExiste();
  const fila = await db.courseModule.create({
    data: { courseId, title: entrada.title, position: entrada.position ?? 0 },
  });
  return { ok: true, data: { id: fila.id } };
}

export async function editarModulo(
  id: string,
  parche: { title?: string; position?: number },
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string }>> {
  const actual = await db.courseModule.findUnique({ where: { id } });
  if (!actual) return noExiste("módulo");
  await db.courseModule.update({ where: { id }, data: parche });
  return { ok: true, data: { id } };
}

export async function borrarModulo(
  id: string,
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string }>> {
  const actual = await db.courseModule.findUnique({ where: { id } });
  if (!actual) return noExiste("módulo");
  await db.courseModule.delete!({ where: { id } });
  return { ok: true, data: { id } };
}

export interface EntradaLeccion {
  moduleId: string;
  slug: string;
  title: string;
  summary?: string;
  content?: string;
  kind?: string;
  minutes?: number;
  position?: number;
  isFreePreview?: boolean;
}

export async function crearLeccion(
  entrada: EntradaLeccion,
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string; slug: string }>> {
  const modulo = await db.courseModule.findUnique({ where: { id: entrada.moduleId } });
  if (!modulo) return noExiste("módulo");
  try {
    const fila = await db.lesson.create({
      data: {
        slug: entrada.slug,
        moduleId: modulo.id,
        courseId: modulo.courseId,
        title: entrada.title,
        summary: entrada.summary ?? "",
        content: entrada.content ?? "",
        kind: entrada.kind ?? "lectura",
        minutes: entrada.minutes ?? 5,
        position: entrada.position ?? 0,
        isFreePreview: entrada.isFreePreview ?? false,
      },
    });
    return { ok: true, data: { id: fila.id, slug: fila.slug } };
  } catch (error) {
    if (esUnicoDuplicado(error)) return duplicaSlug(entrada.slug);
    throw error;
  }
}

export async function editarLeccion(
  id: string,
  parche: Partial<Omit<EntradaLeccion, "moduleId">> & { moduleId?: string },
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string; slug: string }>> {
  const actual = await db.lesson.findUnique({ where: { id } });
  if (!actual) return noExiste("lección");

  let courseId = actual.courseId;
  if (parche.moduleId && parche.moduleId !== actual.moduleId) {
    const destino = await db.courseModule.findUnique({ where: { id: parche.moduleId } });
    if (!destino) return noExiste("módulo");
    courseId = destino.courseId;
  }
  try {
    const fila = await db.lesson.update({
      where: { id },
      data: { ...parche, courseId },
    });
    return { ok: true, data: { id: fila.id, slug: fila.slug } };
  } catch (error) {
    if (esUnicoDuplicado(error)) return duplicaSlug(parche.slug ?? actual.slug);
    throw error;
  }
}

export async function borrarLeccion(
  id: string,
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ id: string }>> {
  const actual = await db.lesson.findUnique({ where: { id } });
  if (!actual) return noExiste("lección");
  await db.lesson.delete!({ where: { id } });
  return { ok: true, data: { id } };
}

/** Estructura completa para el editor del dashboard (todos los estados). */
export async function obtenerCursoAdmin(
  idOslug: string,
  db: AcademiaDb = prismaDb(),
): Promise<AcademiaResult<{ curso: CourseRow; modules: Array<CourseModuleRow & { lessons: LessonRow[] }> }>> {
  const curso =
    (await db.course.findUnique({ where: { id: idOslug } })) ??
    (await db.course.findUnique({ where: { slug: idOslug } }));
  if (!curso) return noExiste();
  const [modulos, lecciones] = await Promise.all([
    db.courseModule.findMany({ where: { courseId: curso.id }, orderBy: { position: "asc" } }),
    db.lesson.findMany({ where: { courseId: curso.id }, orderBy: { position: "asc" } }),
  ]);
  const ordenadas = [...lecciones].sort(ordenLecciones);
  return {
    ok: true,
    data: {
      curso,
      modules: [...modulos]
        .sort((a, b) => a.position - b.position)
        .map((modulo) => ({
          ...modulo,
          lessons: ordenadas.filter((l) => l.moduleId === modulo.id),
        })),
    },
  };
}
