/**
 * Acciones del editor de Academia · Fase lógica PR C.
 *
 * Solo ADMIN o COLLABORATOR (la ruta del dashboard también lo exige).
 * Cada cambio escribe en la base y deja su fila en `AuditLog`. Los
 * borrados de módulo/lección piden una casilla de confirmación en el
 * formulario: sin confirmación no se ejecuta nada.
 */
import { revalidatePath } from "next/cache";
import { getStaffPrincipal, type StaffPrincipal } from "../../../lib/rbac";
import { registrarAuditoria } from "../../../lib/audit";
import {
  borrarLeccion,
  borrarModulo,
  crearCurso,
  crearLeccion,
  crearModulo,
  editarCurso,
  editarLeccion,
  editarModulo,
} from "../../../lib/academia/service";
import { prisma } from "../../../lib/prisma";

const RUTA = "/dashboard/academia";
const RUTA_ALUMNA = "/mi-cuenta/academia";

async function exigirEditor(): Promise<StaffPrincipal | null> {
  const staff = await getStaffPrincipal().catch(() => null);
  if (!staff) return null;
  if (staff.role !== "ADMIN" && staff.role !== "COLLABORATOR") return null;
  return staff;
}

const texto = (formData: FormData, name: string, max: number) =>
  String(formData.get(name) ?? "").trim().slice(0, max);
const entero = (formData: FormData, name: string, defecto: number, min: number, max: number) => {
  const n = Number.parseInt(String(formData.get(name) ?? ""), 10);
  return Number.isInteger(n) ? Math.max(min, Math.min(max, n)) : defecto;
};
const casilla = (formData: FormData, name: string) => formData.get(name) === "on";
const slugValido = (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 2 && slug.length <= 80;
const KINDS = ["audio", "lectura", "practica"] as const;
const kindValido = (kind: string): string => (KINDS as readonly string[]).includes(kind) ? kind : "lectura";
const ESTADOS = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
const estadoValido = (estado: string): string => (ESTADOS as readonly string[]).includes(estado) ? estado : "DRAFT";
const NIVELES = ["Inicial", "Intermedio"] as const;

function refrescar() {
  revalidatePath(RUTA);
  revalidatePath(RUTA_ALUMNA);
}

async function auditar(
  staff: StaffPrincipal,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown>,
) {
  await registrarAuditoria({
    actorId: staff.id,
    actorEmail: staff.email,
    action,
    targetType,
    targetId,
    metadata,
  });
}

/* ---------------------------------- cursos ---------------------------------- */

export async function crearCursoAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const slug = texto(formData, "slug", 80).toLowerCase();
  const title = texto(formData, "title", 120);
  if (!slugValido(slug) || title.length < 2) return;

  const nivel = texto(formData, "level", 20);
  const resultado = await crearCurso(
    {
      slug,
      title,
      accent: texto(formData, "accent", 60),
      description: texto(formData, "description", 1000),
      level: (NIVELES as readonly string[]).includes(nivel) ? nivel : "Inicial",
      category: texto(formData, "category", 60),
      isFree: casilla(formData, "isFree"),
      status: estadoValido(texto(formData, "status", 20)),
    },
    prisma as never,
  ).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "COURSE_CREATE", "course", resultado.data.id, { slug });
  refrescar();
}

export async function editarCursoAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const id = texto(formData, "courseId", 80);
  const title = texto(formData, "title", 120);
  const slug = texto(formData, "slug", 80).toLowerCase();
  if (!id || title.length < 2 || !slugValido(slug)) return;

  const nivel = texto(formData, "level", 20);
  const resultado = await editarCurso(
    id,
    {
      slug,
      title,
      accent: texto(formData, "accent", 60),
      description: texto(formData, "description", 1000),
      level: (NIVELES as readonly string[]).includes(nivel) ? nivel : undefined,
      category: texto(formData, "category", 60),
      isFree: casilla(formData, "isFree"),
      status: estadoValido(texto(formData, "status", 20)),
    },
    prisma as never,
  ).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "COURSE_UPDATE", "course", id, { slug, status: texto(formData, "status", 20) });
  refrescar();
}

/* ---------------------------------- módulos --------------------------------- */

export async function crearModuloAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const courseId = texto(formData, "courseId", 80);
  const title = texto(formData, "title", 120);
  if (!courseId || title.length < 2) return;

  const resultado = await crearModulo(
    courseId,
    { title, position: entero(formData, "position", 0, 0, 999) },
    prisma as never,
  ).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "MODULE_CREATE", "course_module", resultado.data.id, { courseId, title });
  refrescar();
}

export async function editarModuloAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const id = texto(formData, "moduleId", 80);
  const title = texto(formData, "title", 120);
  if (!id || title.length < 2) return;

  const resultado = await editarModulo(
    id,
    { title, position: entero(formData, "position", 0, 0, 999) },
    prisma as never,
  ).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "MODULE_UPDATE", "course_module", id, { title });
  refrescar();
}

export async function borrarModuloAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const id = texto(formData, "moduleId", 80);
  if (!id || !casilla(formData, "confirmo")) return;

  const resultado = await borrarModulo(id, prisma as never).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "MODULE_DELETE", "course_module", id, { cascade: "lessons" });
  refrescar();
}

/* ---------------------------------- lecciones -------------------------------- */

export async function crearLeccionAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const moduleId = texto(formData, "moduleId", 80);
  const slug = texto(formData, "slug", 80).toLowerCase();
  const title = texto(formData, "title", 160);
  if (!moduleId || !slugValido(slug) || title.length < 2) return;

  const resultado = await crearLeccion(
    {
      moduleId,
      slug,
      title,
      summary: texto(formData, "summary", 300),
      content: texto(formData, "content", 20000),
      kind: kindValido(texto(formData, "kind", 20)),
      minutes: entero(formData, "minutes", 5, 1, 600),
      position: entero(formData, "position", 0, 0, 999),
      isFreePreview: casilla(formData, "isFreePreview"),
    },
    prisma as never,
  ).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "LESSON_CREATE", "lesson", resultado.data.id, { slug, moduleId });
  refrescar();
}

export async function editarLeccionAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const id = texto(formData, "lessonId", 80);
  const slug = texto(formData, "slug", 80).toLowerCase();
  const title = texto(formData, "title", 160);
  if (!id || !slugValido(slug) || title.length < 2) return;

  const moduleId = texto(formData, "moduleId", 80);
  const resultado = await editarLeccion(
    id,
    {
      ...(moduleId ? { moduleId } : {}),
      slug,
      title,
      summary: texto(formData, "summary", 300),
      content: texto(formData, "content", 20000),
      kind: kindValido(texto(formData, "kind", 20)),
      minutes: entero(formData, "minutes", 5, 1, 600),
      position: entero(formData, "position", 0, 0, 999),
      isFreePreview: casilla(formData, "isFreePreview"),
    },
    prisma as never,
  ).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "LESSON_UPDATE", "lesson", id, { slug });
  refrescar();
}

export async function borrarLeccionAction(formData: FormData): Promise<void> {
  const staff = await exigirEditor();
  if (!staff) return;
  const id = texto(formData, "lessonId", 80);
  if (!id || !casilla(formData, "confirmo")) return;

  const resultado = await borrarLeccion(id, prisma as never).catch(() => null);
  if (!resultado?.ok) return;
  await auditar(staff, "LESSON_DELETE", "lesson", id, {});
  refrescar();
}
