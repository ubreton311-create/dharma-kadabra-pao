/**
 * Bitácora privada · Fase lógica PR C (servicio de datos).
 *
 * Aislamiento estricto: TODA lectura y escritura filtra por `customerId`
 * en la consulta (`findFirst` con id + dueña). Una entrada ajena es
 * indistinguible de una inexistente: la misma respuesta 404. El contenido
 * no se registra en analítica, notificaciones ni moderación, y este módulo
 * no tiene ninguna ruta hacia esos sistemas.
 */
import { prisma } from "../prisma";

export interface JournalEntryRow {
  id: string;
  customerId: string;
  title: string;
  prompt: string;
  content: string;
  mood: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

type Delegate<T> = {
  findMany(args: any): Promise<T[]>;
  findUnique(args: any): Promise<T | null>;
  findFirst?(args: any): Promise<T | null>;
  create(args: any): Promise<T>;
  update(args: any): Promise<T>;
  delete?(args: any): Promise<T>;
  deleteMany?(args: any): Promise<{ count: number }>;
};

export interface JournalDb {
  journalEntry: Delegate<JournalEntryRow>;
}

function prismaDb(): JournalDb {
  return prisma as unknown as JournalDb;
}

/* -------------------------------- resultado -------------------------------- */

export type JournalFailure = { ok: false; status: number; error: string; code?: string };
export type JournalResult<T> = { ok: true; data: T } | JournalFailure;

const noExiste = (): JournalFailure => ({
  ok: false,
  status: 404,
  error: "Esa entrada no existe.",
  code: "NOT_FOUND",
});

/* --------------------------------- constantes ------------------------------- */

export const TITULO_MAX = 120;
export const CONTENIDO_MAX = 20000;
export const PROMPT_MAX = 500;
export const ETIQUETAS_MAX = 10;
export const ETIQUETA_MAX = 40;

/** Ánimos válidos (mismos ids que la UI editorial). "" = sin ánimo. */
export const MOODS = ["calma", "gratitud", "movimiento", "duda", "cansancio"] as const;

/**
 * Normaliza etiquetas desde cualquier entrada (lista o texto separado por
 * comas): recorta, colapsa espacios, quita vacías y duplicadas (sin importar
 * mayúsculas), acota cantidad y largo. Pura y testeable.
 */
export function normalizarEtiquetas(valor: unknown): string[] {
  const crudas: string[] = Array.isArray(valor)
    ? valor.filter((v): v is string => typeof v === "string")
    : typeof valor === "string"
      ? valor.split(",")
      : [];
  const vistas = new Set<string>();
  const limpias: string[] = [];
  for (const cruda of crudas) {
    const etiqueta = cruda.replace(/\s+/g, " ").trim().slice(0, ETIQUETA_MAX);
    if (!etiqueta) continue;
    const clave = etiqueta.toLowerCase();
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    limpias.push(etiqueta);
    if (limpias.length >= ETIQUETAS_MAX) break;
  }
  return limpias;
}

export function contarPalabras(texto: string): number {
  const limpio = texto.trim();
  return limpio ? limpio.split(/\s+/).length : 0;
}

/* ----------------------------------- DTO ------------------------------------ */

export interface EntradaDto {
  id: string;
  title: string;
  prompt: string;
  content: string;
  mood: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  words: number;
}

function aDto(row: JournalEntryRow): EntradaDto {
  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt,
    content: row.content,
    mood: row.mood,
    tags: row.tags ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    words: contarPalabras(row.content),
  };
}

/* --------------------------------- operaciones ------------------------------- */

export async function listarEntradas(
  customerId: string,
  db: JournalDb = prismaDb(),
): Promise<EntradaDto[]> {
  const filas = await db.journalEntry.findMany({
    where: { customerId },
    orderBy: { updatedAt: "desc" },
  });
  return filas.map(aDto);
}

/** Entrada propia por id; `null` si no existe o es de otra persona. */
export async function obtenerEntrada(
  customerId: string,
  id: string,
  db: JournalDb = prismaDb(),
): Promise<EntradaDto | null> {
  const fila = await db.journalEntry.findFirst!({
    where: { id, customerId },
  });
  return fila ? aDto(fila) : null;
}

export interface EntradaInput {
  title?: string;
  prompt?: string;
  content: string;
  mood?: string;
  tags?: unknown;
}

export async function crearEntrada(
  customerId: string,
  entrada: EntradaInput,
  db: JournalDb = prismaDb(),
): Promise<EntradaDto> {
  const fila = await db.journalEntry.create({
    data: {
      customerId,
      title: (entrada.title ?? "").trim().slice(0, TITULO_MAX),
      prompt: (entrada.prompt ?? "").trim().slice(0, PROMPT_MAX),
      content: entrada.content.trim().slice(0, CONTENIDO_MAX),
      mood: entrada.mood ?? "",
      tags: normalizarEtiquetas(entrada.tags),
    },
  });
  return aDto(fila);
}

export async function actualizarEntrada(
  customerId: string,
  id: string,
  parche: Partial<EntradaInput>,
  db: JournalDb = prismaDb(),
): Promise<JournalResult<EntradaDto>> {
  const actual = await db.journalEntry.findFirst!({
    where: { id, customerId },
  });
  if (!actual) return noExiste();

  const datos: Record<string, unknown> = {};
  if (parche.title !== undefined) datos.title = parche.title.trim().slice(0, TITULO_MAX);
  if (parche.prompt !== undefined) datos.prompt = parche.prompt.trim().slice(0, PROMPT_MAX);
  if (parche.content !== undefined) datos.content = parche.content.trim().slice(0, CONTENIDO_MAX);
  if (parche.mood !== undefined) datos.mood = parche.mood;
  if (parche.tags !== undefined) datos.tags = normalizarEtiquetas(parche.tags);

  const fila = await db.journalEntry.update({ where: { id }, data: datos });
  return { ok: true, data: aDto(fila) };
}

export async function borrarEntrada(
  customerId: string,
  id: string,
  db: JournalDb = prismaDb(),
): Promise<JournalResult<{ id: string }>> {
  const actual = await db.journalEntry.findFirst!({
    where: { id, customerId },
  });
  if (!actual) return noExiste();
  await db.journalEntry.delete!({ where: { id } });
  return { ok: true, data: { id } };
}

export async function borrarTodas(
  customerId: string,
  db: JournalDb = prismaDb(),
): Promise<{ count: number }> {
  const resultado = await db.journalEntry.deleteMany!({
    where: { customerId },
  });
  return { count: resultado.count };
}

/** Exportación completa de la dueña (JSON descargable). Nunca ajena. */
export async function exportarEntradas(
  customerId: string,
  now: Date = new Date(),
  db: JournalDb = prismaDb(),
): Promise<{ exportedAt: Date; entries: EntradaDto[] }> {
  const entries = await listarEntradas(customerId, db);
  return {
    exportedAt: now,
    entries: entries.map((e) => ({
      ...e,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    })),
  };
}
