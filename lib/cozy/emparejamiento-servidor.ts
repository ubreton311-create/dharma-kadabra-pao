/**
 * Lectura de datos reales para el emparejamiento de Cozy · PR 7C.
 *
 * Solo consulta filas públicas y en estado correcto:
 *  - Experiencias PUBLISHED, no demo, con fecha vigente o por confirmar.
 *  - Casas ACTIVE, no demo.
 *  - Círculos públicos en formación o activos.
 *  - Cursos PUBLISHED y gratuitos.
 *  - Profesionales APPROVED. `contactEmail` se usa SOLO para el cruce con
 *    casas verificadas y nunca sale del servidor.
 *
 * La memoria y el perfil que se leen son SIEMPRE los de la clienta que pregunta.
 */
import { cargarDbMatch } from "../holistica/match-servidor";
import { etiquetaKind } from "../holistica/agenda";
import { canAccess } from "../entitlements";
import { COZY_MEMORY_ENTITLEMENT, cozyMemoryEnabled } from "./access";
import { memoriasParaPrompt } from "./service";
import {
  fuentesPermitidas,
  temasDelPerfil,
  type CandidatoCasa,
  type CandidatoCirculo,
  type CandidatoCurso,
  type CandidatoExperiencia,
  type CandidatoProfesional,
  type PerfilEmparejamiento,
  type RedEmparejable,
} from "./emparejamiento";

type Delegado = { findMany(args: Record<string, unknown>): Promise<Array<Record<string, unknown>>> };
type DbEmparejamiento = {
  holisticExperience?: Delegado;
  holisticHouse?: Delegado;
  circle?: Delegado;
  course?: Delegado;
  houseProfessionalApplication?: Delegado;
  holisticMatchProfile?: { findFirst(args: Record<string, unknown>): Promise<Record<string, unknown> | null> };
};

const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.filter((x): x is string => typeof x === "string") : []);
const texto = (valor: unknown): string => (typeof valor === "string" ? valor : valor == null ? "" : String(valor));

function fechaLegible(inicio: Date | null, zona: string): string {
  if (!inicio) return "";
  try {
    return new Intl.DateTimeFormat("es-MX", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: zona || "America/Tijuana",
    }).format(inicio);
  } catch {
    return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Tijuana" }).format(inicio);
  }
}

/** Carga la red REAL. Sin base configurada devuelve una red vacía (sin inventar). */
export async function cargarRedEmparejable(ahoraMs: number = Date.now()): Promise<RedEmparejable> {
  const vacia: RedEmparejable = { experiencias: [], casas: [], circulos: [], cursos: [], profesionales: [] };
  const db = (await cargarDbMatch()) as unknown as DbEmparejamiento | null;
  if (!db) return vacia;

  const leer = async (fn: () => Promise<Array<Record<string, unknown>>> | undefined): Promise<Array<Record<string, unknown>>> => {
    try {
      return (await fn()) ?? [];
    } catch (error) {
      console.warn("[cozy/emparejamiento] Sin lectura:", error);
      return [];
    }
  };

  const [exp, casas, circulos, cursos, profs, casasVerificadas] = await Promise.all([
    leer(() =>
      db.holisticExperience?.findMany({
        where: {
          status: "PUBLISHED",
          isDemo: false,
          OR: [{ startsAt: null }, { startsAt: { gte: new Date(ahoraMs) } }],
        },
        select: {
          slug: true, title: true, city: true, country: true, timezone: true, startsAt: true,
          priceMXN: true, practices: true, needs: true, house: { select: { name: true } },
        },
        orderBy: { startsAt: "asc" },
        take: 200,
      }),
    ),
    leer(() =>
      db.holisticHouse?.findMany({
        where: { status: "ACTIVE", isDemo: false },
        select: { slug: true, name: true, city: true, country: true, hostName: true, capacity: true, practices: true, needs: true },
        take: 200,
      }),
    ),
    leer(() =>
      db.circle?.findMany({
        where: { isPublic: true, status: { in: ["FORMING", "ACTIVE"] } },
        select: { slug: true, name: true, theme: true, description: true, city: true, mode: true },
        take: 200,
      }),
    ),
    leer(() =>
      db.course?.findMany({
        where: { status: "PUBLISHED", isFree: true },
        select: { slug: true, title: true, category: true, description: true },
        take: 100,
      }),
    ),
    leer(() =>
      db.houseProfessionalApplication?.findMany({
        where: { status: "APPROVED" },
        select: { id: true, name: true, kind: true, city: true, country: true, focus: true, practices: true, bookingUrl: true, contactEmail: true },
        take: 200,
      }),
    ),
    leer(() =>
      db.holisticHouse?.findMany({
        where: { isVerified: true },
        select: { city: true, contactEmail: true },
        take: 500,
      }),
    ),
  ]);

  // Cruce interno: un profesional es «Verificada» si una casa verificada comparte correo y ciudad.
  const verificadas = new Set(casasVerificadas.map((c) => `${texto(c.contactEmail).toLowerCase()}|${texto(c.city).toLowerCase()}`));

  return {
    experiencias: exp.map((e): CandidatoExperiencia => {
      const inicio = e.startsAt instanceof Date ? e.startsAt : e.startsAt ? new Date(texto(e.startsAt)) : null;
      const precio = e.priceMXN == null ? "precio por confirmar" : `$${Number(e.priceMXN)} MXN`;
      return {
        slug: texto(e.slug),
        titulo: texto(e.title),
        casa: texto((e.house as { name?: unknown } | null)?.name),
        ciudad: texto(e.city),
        pais: texto(e.country),
        inicioMs: inicio ? inicio.getTime() : null,
        fechaTexto: fechaLegible(inicio, texto(e.timezone)),
        precio,
        practicas: lista(e.practices),
        necesidades: lista(e.needs),
      };
    }),
    casas: casas.map((c): CandidatoCasa => ({
      slug: texto(c.slug),
      nombre: texto(c.name),
      ciudad: texto(c.city),
      pais: texto(c.country),
      anfitriona: texto(c.hostName),
      cupo: Number(c.capacity) || 0,
      practicas: lista(c.practices),
      necesidades: lista(c.needs),
    })),
    circulos: circulos.map((c): CandidatoCirculo => ({
      slug: texto(c.slug),
      nombre: texto(c.name),
      tema: texto(c.theme),
      descripcion: texto(c.description),
      ciudad: texto(c.city),
      modo: texto(c.mode),
    })),
    cursos: cursos.map((c): CandidatoCurso => ({
      slug: texto(c.slug),
      titulo: texto(c.title),
      categoria: texto(c.category),
      descripcion: texto(c.description),
    })),
    profesionales: profs.map((p): CandidatoProfesional => ({
      id: texto(p.id),
      nombre: texto(p.name),
      tipo: etiquetaKind(texto(p.kind)),
      ciudad: texto(p.city),
      pais: texto(p.country),
      enfoque: texto(p.focus),
      practicas: lista(p.practices),
      bookingUrl: p.bookingUrl == null ? null : texto(p.bookingUrl),
      verificada: verificadas.has(`${texto(p.contactEmail).toLowerCase()}|${texto(p.city).toLowerCase()}`),
    })),
  };
}

/**
 * Perfil propio de la clienta: memoria (solo con flag, entitlement y consentimiento
 * vigente) y perfil holístico (solo si es descubrible). Nunca lee datos de otra.
 */
export async function cargarPerfilPropio(customerId: string): Promise<{
  perfil: PerfilEmparejamiento;
  memorias: string[];
  visibleEnRed: boolean;
}> {
  const memoriaHabilitada = cozyMemoryEnabled();
  const entitled = memoriaHabilitada
    ? await canAccess(customerId, COZY_MEMORY_ENTITLEMENT).catch(() => false)
    : false;
  const memoriaVigente = memoriaHabilitada && entitled;
  const memorias = memoriaVigente ? await memoriasParaPrompt(customerId).catch(() => []) : [];

  let ciudad = "";
  let pais = "";
  let practicasPerfil: string[] = [];
  let visibleEnRed = false;
  try {
    const db = (await cargarDbMatch()) as unknown as DbEmparejamiento | null;
    const fila = await db?.holisticMatchProfile?.findFirst({ where: { customerId } });
    if (fila && fila.isDiscoverable === true) {
      visibleEnRed = true;
      ciudad = texto(fila.city);
      pais = texto(fila.country);
      practicasPerfil = lista(fila.practices);
    }
  } catch {
    // Sin base o sin perfil: se sigue sin personalizar; nada se inventa.
  }

  // `memoriasParaPrompt` ya exige consentimiento vigente: sin consentimiento llega vacío.
  const fuentes = fuentesPermitidas({
    memoriaHabilitada: memoriaVigente,
    memoriaVigente: memorias.length > 0,
    perfilVisible: visibleEnRed,
  });
  const textosMemoria = fuentes.memoria ? memorias : [];
  const practicas = fuentes.perfil ? practicasPerfil : [];
  const temas = temasDelPerfil(textosMemoria, practicas);

  return {
    perfil: {
      ciudad: fuentes.perfil ? ciudad : "",
      pais: fuentes.perfil ? pais : "",
      temas,
      memoriaUsada: fuentes.memoria && textosMemoria.length > 0,
      perfilUsado: fuentes.perfil,
    },
    memorias: textosMemoria,
    visibleEnRed,
  };
}
