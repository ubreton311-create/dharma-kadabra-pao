/**
 * Modelo de vista del panel `/dashboard/red-holistica` (PR 2).
 *
 * Convierte las filas crudas de Prisma en un DTO plano y serializable: el
 * componente cliente nunca recibe `Date` ni objetos con datos sensibles de más.
 * Los conteos de interesadas vienen de `CommunityWaitlist` y solo se publican
 * cuando la lectura fue real (`undefined` = sin dato, no un cero disfrazado).
 */
import type { CasaPublica, ExperienciaPublica, PanelHolistico } from "./ecosistema";
import { claveHub } from "./ecosistema";

export type NodoVista = {
  id: string;
  ciudad: string;
  estado: string;
  pais: string;
  zona: string;
  region: string;
  ola: number;
  status: string;
  slug: string;
  interesadas?: number;
  casas: number;
  experiencias: number;
};

export type ReservaVista = {
  id: string;
  folio: string;
  experienciaId: string;
  nombre: string;
  correo: string;
  lugares: number;
  quiereCopa: boolean;
  status: string;
  creadoEn: string;
};

export type SolicitudVista = {
  id: string;
  kind: string;
  nombre: string;
  ciudad: string;
  pais: string;
  correo: string;
  descripcion: string;
  status: string;
  motivo: string;
  creadoEn: string;
};

export type CupoVista = { id: string; titulo: string; capacidad: number; tomados: number; cupoRestante: number };

export type PanelVista = {
  disponible: boolean;
  nodos: NodoVista[];
  casas: CasaPublica[];
  experiencias: ExperienciaPublica[];
  reservas: ReservaVista[];
  solicitudes: SolicitudVista[];
  cupos: CupoVista[];
  conteos: Record<string, number>;
};

const texto = (valor: unknown): string => (typeof valor === "string" ? valor : valor == null ? "" : String(valor));
const numero = (valor: unknown, defecto = 0): number => {
  const n = Number(valor);
  return Number.isFinite(n) ? n : defecto;
};
const iso = (valor: unknown): string => {
  if (valor instanceof Date) return valor.toISOString();
  if (typeof valor === "string") return valor;
  return "";
};

/** `conteos` es el mapa real `clave ciudad|país → total` leído de la waitlist. */
export function aPanelVista(panel: PanelHolistico, conteos?: Record<string, number> | null): PanelVista {
  const casas = panel.casas;
  const experiencias = panel.experiencias;
  const nodos: NodoVista[] = panel.nodos.map((fila) => {
    const ciudad = texto(fila.city);
    const pais = texto(fila.country);
    const interesadas = conteos?.[claveHub(ciudad, pais)];
    return {
      id: texto(fila.id),
      slug: texto(fila.slug),
      ciudad,
      estado: texto(fila.stateRegion),
      pais,
      zona: texto(fila.timezone),
      region: texto(fila.region),
      ola: numero(fila.wave, 1),
      status: texto(fila.status) || "FORMING",
      ...(interesadas != null && interesadas > 0 ? { interesadas } : {}),
      casas: casas.filter((c) => c.ciudad === ciudad).length,
      experiencias: experiencias.filter((e) => e.ciudad === ciudad && e.estado === "PUBLISHED").length,
    };
  });

  const reservas: ReservaVista[] = panel.reservas.map((fila) => ({
    id: texto(fila.id),
    folio: texto(fila.folio),
    experienciaId: texto(fila.experienceId),
    nombre: texto(fila.guestName),
    correo: texto(fila.guestEmail),
    lugares: numero(fila.partySize, 1),
    quiereCopa: Boolean(fila.wantsCopa),
    status: texto(fila.status) || "PENDING",
    creadoEn: iso(fila.createdAt),
  }));

  const solicitudes: SolicitudVista[] = panel.solicitudes.map((fila) => ({
    id: texto(fila.id),
    kind: texto(fila.kind),
    nombre: texto(fila.name),
    ciudad: texto(fila.city),
    pais: texto(fila.country),
    correo: texto(fila.contactEmail),
    descripcion: texto(fila.description),
    status: texto(fila.status) || "PENDING",
    motivo: texto(fila.reviewNote),
    creadoEn: iso(fila.createdAt),
  }));

  return {
    disponible: panel.disponible,
    nodos,
    casas,
    experiencias,
    reservas,
    solicitudes,
    cupos: panel.cupos,
    conteos: conteos ?? {},
  };
}
