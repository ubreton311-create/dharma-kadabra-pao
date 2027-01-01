/**
 * Directorio público real de profesionales y casas · PR 4.
 *
 * Lee únicamente `HouseProfessionalApplication` con `status = APPROVED`. Nunca
 * expone `contactEmail`, `contactPhone`, `reviewNote` ni `reviewedBy`: el CTA
 * lleva al formulario de solicitud de la propia sección o a un `bookingUrl`
 * explícitamente publicado por la persona.
 */
export type ProfesionalPublico = {
  id: string;
  name: string;
  kind: string;
  city: string;
  stateRegion: string;
  country: string;
  focus: string;
  practices: string[];
  description: string;
  bookingUrl: string | null;
  schedule: unknown;
  /** PR 7C · «Verificada» solo si una casa verificada comparte correo y ciudad. */
  verificada: boolean;
};

const lista = (valor: unknown): string[] =>
  Array.isArray(valor) ? valor.filter((x): x is string => typeof x === "string") : [];

export function aProfesionalPublico(fila: Record<string, unknown>): ProfesionalPublico {
  return {
    id: String(fila.id ?? ""),
    name: String(fila.name ?? ""),
    kind: String(fila.kind ?? ""),
    city: String(fila.city ?? ""),
    stateRegion: fila.stateRegion == null ? "" : String(fila.stateRegion),
    country: fila.country == null ? "" : String(fila.country),
    focus: fila.focus == null ? "" : String(fila.focus),
    practices: lista(fila.practices),
    description: String(fila.description ?? ""),
    bookingUrl: fila.bookingUrl == null ? null : String(fila.bookingUrl),
    schedule: fila.schedule,
    verificada: fila.verificada === true,
  };
}

export { etiquetaKind, agendaTexto } from "./agenda";

export async function cargarProfesionalesAprobados(): Promise<ProfesionalPublico[]> {
  if (!process.env.DATABASE_URL) return [];
  try {
    const { prisma } = await import("../prisma");
    const filas = await (prisma as unknown as {
      houseProfessionalApplication: {
        findMany(args: Record<string, unknown>): Promise<Array<Record<string, unknown>>>;
      };
    }).houseProfessionalApplication.findMany({
      where: { status: "APPROVED" },
      orderBy: { reviewedAt: "desc" },
      take: 100,
      select: {
        id: true, name: true, kind: true, city: true, stateRegion: true, country: true,
        focus: true, practices: true, description: true, bookingUrl: true, schedule: true,
        // Solo para el cruce interno; nunca se devuelve.
        contactEmail: true,
      },
    });
    // PR 7C · casas verificadas: cruce por correo y ciudad, sin exponer ningún dato de contacto.
    const casasVerificadas = await (prisma as unknown as {
      holisticHouse: { findMany(args: Record<string, unknown>): Promise<Array<Record<string, unknown>>> };
    }).holisticHouse.findMany({ where: { isVerified: true }, select: { city: true, contactEmail: true }, take: 500 });
    const verificadas = new Set(
      casasVerificadas.map((c) => `${String(c.contactEmail ?? "").toLowerCase()}|${String(c.city ?? "").toLowerCase()}`),
    );
    return filas.map((fila) =>
      aProfesionalPublico({
        ...fila,
        verificada: verificadas.has(`${String(fila.contactEmail ?? "").toLowerCase()}|${String(fila.city ?? "").toLowerCase()}`),
      }),
    );
  } catch (error) {
    console.warn("[holistica/directorio] Sin lectura de profesionales aprobados:", error);
    return [];
  }
}
