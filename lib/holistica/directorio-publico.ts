/**
 * Directorio público de solo lectura · PR 6.
 *
 * `GET /api/holistica/directorio-publico` publica, para futuras integraciones
 * (incluidos asistentes de IA), lo ya publicado:
 * - casas `ACTIVE` (con badge de verificación solo si `isVerified`),
 * - experiencias `PUBLISHED`,
 * - círculos públicos no cerrados,
 * - el catálogo de prácticas y necesidades,
 *   con filtros opcionales `?ciudad=` y `?q=` sin acentos.
 *
 * Nunca expone datos privados: sin `contactEmail`, sin teléfonos, sin
 * `reviewNote`/`reviewedBy`, sin clientas, sin mensajes. Si no hay base, el
 * directorio responde vacío con `disponible: false` (nunca cifras falsas).
 */
import { CATALOGO_PRACTICAS_Y_NECESIDADES, coincideConConsulta, normalizarCatalogo } from "./catalogo";
import { agendaTexto, etiquetaKind } from "./agenda";

type Fila = Record<string, unknown>;
const texto = (valor: unknown): string =>
  typeof valor === "string" ? valor : valor == null ? "" : String(valor);
const lista = (valor: unknown): string[] =>
  Array.isArray(valor) ? valor.filter((x): x is string => typeof x === "string") : [];
const iso = (valor: unknown): string | null => {
  if (!valor) return null;
  const d = valor instanceof Date ? valor : new Date(String(valor));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export interface DirectorioDb {
  holisticHouse?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
  holisticExperience?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
  circle?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
}

export type CasaDirectorio = {
  slug: string;
  name: string;
  kind: string;
  city: string;
  stateRegion: string;
  country: string;
  timezone: string;
  hostName: string;
  description: string;
  capacity: number;
  isVerified: boolean;
  isDemo: boolean;
  practices: string[];
  needs: string[];
  bookingUrl: string | null;
  schedule: unknown;
  agenda: string;
};

export type ExperienciaDirectorio = {
  slug: string;
  title: string;
  kind: string;
  city: string;
  stateRegion: string;
  country: string;
  timezone: string;
  houseName: string;
  startsAt: string | null;
  endsAt: string | null;
  capacity: number;
  priceMXN: number | null;
  description: string;
  includes: string;
  isDemo: boolean;
  practices: string[];
  needs: string[];
};

export type CirculoDirectorio = {
  slug: string;
  name: string;
  theme: string;
  description: string;
  city: string;
  timezone: string;
  capacity: number;
  mode: string;
  durationMinutes: number;
  status: string;
};

export type DirectorioPublico = {
  disponible: boolean;
  casas: CasaDirectorio[];
  experiencias: ExperienciaDirectorio[];
  circulos: CirculoDirectorio[];
  practicasYNecesidades: typeof CATALOGO_PRACTICAS_Y_NECESIDADES;
  totales: { casas: number; experiencias: number; circulos: number; practicas: number; necesidades: number };
};

async function seguro(leer: () => Promise<Fila[]>): Promise<Fila[]> {
  try {
    return await leer();
  } catch {
    return [];
  }
}

export function aCasaDirectorio(fila: Fila): CasaDirectorio {
  const schedule = fila.schedule ?? [];
  return {
    slug: texto(fila.slug),
    name: texto(fila.name),
    kind: texto(fila.kind),
    city: texto(fila.city),
    stateRegion: texto(fila.stateRegion),
    country: texto(fila.country),
    timezone: texto(fila.timezone),
    hostName: texto(fila.hostName),
    description: texto(fila.description),
    capacity: Number(fila.capacity) || 0,
    isVerified: Boolean(fila.isVerified),
    isDemo: Boolean(fila.isDemo),
    practices: lista(fila.practices),
    needs: lista(fila.needs),
    bookingUrl: fila.bookingUrl == null || texto(fila.bookingUrl) === "" ? null : texto(fila.bookingUrl),
    schedule,
    agenda: agendaTexto(schedule),
  };
}

export function aExperienciaDirectorio(fila: Fila): ExperienciaDirectorio {
  const casa = (fila.house ?? {}) as Fila;
  return {
    slug: texto(fila.slug),
    title: texto(fila.title),
    kind: texto(fila.kind),
    city: texto(fila.city),
    stateRegion: texto(fila.stateRegion),
    country: texto(fila.country),
    timezone: texto(fila.timezone),
    houseName: texto(casa.name),
    startsAt: iso(fila.startsAt),
    endsAt: iso(fila.endsAt),
    capacity: Number(fila.capacity) || 0,
    priceMXN: fila.priceMXN == null ? null : Number(fila.priceMXN),
    description: texto(fila.description),
    includes: texto(fila.includes),
    isDemo: Boolean(fila.isDemo),
    practices: lista(fila.practices),
    needs: lista(fila.needs),
  };
}

export function aCirculoDirectorio(fila: Fila): CirculoDirectorio {
  return {
    slug: texto(fila.slug),
    name: texto(fila.name),
    theme: texto(fila.theme),
    description: texto(fila.description),
    city: texto(fila.city),
    timezone: texto(fila.timezone),
    capacity: Number(fila.capacity) || 0,
    mode: texto(fila.mode),
    durationMinutes: Number(fila.durationMinutes) || 0,
    status: texto(fila.status),
  };
}

/**
 * Construye el directorio con filtros opcionales sin acentos. La consulta
 * `q` busca en nombre, descripción, prácticas, necesidades y ciudad; la
 * ciudad filtra por igualdad normalizada.
 */
export async function construirDirectorioPublico(
  db: DirectorioDb | null,
  entrada: { ciudad?: string; q?: string } = {},
): Promise<DirectorioPublico> {
  const ciudadNorm = normalizarCatalogo(entrada.ciudad ?? "");
  const q = (entrada.q ?? "").trim();
  const enCiudad = (valor: unknown) => !ciudadNorm || normalizarCatalogo(texto(valor)) === ciudadNorm;
  const coincideQ = (valores: readonly string[]) => !q || coincideConConsulta(valores, q);

  const [casasF, experienciasF, circulosF] = await Promise.all([
    seguro(() => db?.holisticHouse?.findMany({ where: { status: "ACTIVE" }, take: 200 }) ?? Promise.resolve([])),
    seguro(
      () =>
        db?.holisticExperience?.findMany({
          where: { status: "PUBLISHED" },
          take: 200,
          include: { house: { select: { name: true } } },
        }) ?? Promise.resolve([]),
    ),
    seguro(() => db?.circle?.findMany({ where: { isPublic: true }, take: 200 }) ?? Promise.resolve([])),
  ]);

  const casas = casasF
    .map(aCasaDirectorio)
    .filter((c) => enCiudad(c.city) && coincideQ([c.name, c.description, c.hostName, c.city, ...c.practices, ...c.needs]));
  const experiencias = experienciasF
    .map(aExperienciaDirectorio)
    .filter(
      (e) =>
        enCiudad(e.city) &&
        coincideQ([e.title, e.description, e.includes, e.houseName, e.city, ...e.practices, ...e.needs]),
    );
  const circulos = circulosF
    .map(aCirculoDirectorio)
    .filter((c) => c.status !== "CLOSED" && enCiudad(c.city) && coincideQ([c.name, c.theme, c.description, c.city]));

  const practicasYNecesidades = !q
    ? CATALOGO_PRACTICAS_Y_NECESIDADES
    : CATALOGO_PRACTICAS_Y_NECESIDADES.filter((nodo) =>
        coincideConConsulta([nodo.etiqueta, ...nodo.alias], q),
      );

  return {
    disponible: Boolean(db),
    casas,
    experiencias,
    circulos,
    practicasYNecesidades,
    totales: {
      casas: casas.length,
      experiencias: experiencias.length,
      circulos: circulos.length,
      practicas: practicasYNecesidades.filter((n) => n.categoria === "practica").length,
      necesidades: practicasYNecesidades.filter((n) => n.categoria === "necesidad").length,
    },
  };
}

export { etiquetaKind };
