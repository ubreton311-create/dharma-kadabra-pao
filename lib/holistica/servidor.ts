/**
 * Puente servidor → ecosistema persistido (PR 2).
 *
 * Único punto donde se importa `PrismaClient` de forma dinámica y se hace el
 * cast a `EcosistemaDb`. Sin `DATABASE_URL` (o con las tablas aún sin aplicar)
 * todo devuelve degradación honesta: `disponible: false`, listas vacías y
 * ninguna cifra inventada. La UI pública cae entonces a las semillas marcadas
 * «Ejemplo / Semilla».
 */
import { ciudadesBase, claveConteo, normalizar, type Ciudad, type Region } from "../../components/red-holistica/landing-data";
import {
  combinarCiudades,
  claveHub,
  leerCatalogoPublico,
  leerPanel,
  type CasaPublica,
  type CiudadEcosistema,
  type EcosistemaDb,
  type ExperienciaPublica,
  type PanelHolistico,
} from "./ecosistema";
import { contarInteresadasPorCiudad, type ListaEsperaDb } from "./waitlist";

/** Prisma solo se carga si hay base configurada; nunca en el build. */
export async function cargarDbEcosistema(): Promise<EcosistemaDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../prisma");
    return prisma as unknown as EcosistemaDb;
  } catch (error) {
    console.warn("[holistica] Prisma no disponible:", error);
    return null;
  }
}

export type DatosHub = {
  /** `true` solo si se leyó el catálogo real de Postgres. */
  disponible: boolean;
  casas: CasaPublica[];
  experiencias: ExperienciaPublica[];
  /** Ciudades ya combinadas para el mapa (incluye nodos nuevos «En formación»). */
  ciudades: Ciudad[];
  conteos?: Record<string, number>;
  nodos: CiudadEcosistema[];
};

const VACIO: DatosHub = {
  disponible: false,
  casas: [],
  experiencias: [],
  ciudades: ciudadesBase,
  nodos: [],
};

/** Clasificación de una ciudad nueva para el filtro por región (no es un dato de negocio). */
function regionDe(pais: string): Region {
  const p = normalizar(pais);
  if (!p || p === "mexico") return "mexico";
  if (["chile", "argentina", "colombia", "peru", "brasil", "uruguay", "mexico"].includes(p)) return "latam";
  if (["estados unidos", "usa", "canada", "eeuu"].includes(p)) return "norteamerica";
  return "europa";
}

/**
 * Convierte la combinación de CityHub + casas/eventos + CommunityWaitlist al
 * contrato `Ciudad[]` que ya consume `MapaExpansion`. Las ciudades base nunca
 * pierden su información editorial; solo reciben cifras reales (`espera`).
 */
export function ciudadesParaMapa(nodos: readonly CiudadEcosistema[]): Ciudad[] {
  const salida: Ciudad[] = ciudadesBase.map((ciudad) => {
    const clave = claveHub(ciudad.nombre, ciudad.pais);
    const nodo = nodos.find((n) => n.clave === clave);
    return nodo?.interesadas != null && nodo.interesadas > 0
      ? { ...ciudad, espera: nodo.interesadas }
      : { ...ciudad };
  });
  const conocidas = new Set(ciudadesBase.map((c) => normalizar(c.nombre)));
  for (const nodo of nodos) {
    if (conocidas.has(normalizar(nodo.nombre))) continue;
    salida.push({
      id: nodo.clave,
      nombre: nodo.nombre,
      ...(nodo.estado ? { estado: nodo.estado } : {}),
      pais: nodo.pais,
      zona: nodo.zona,
      region: nodo.region || regionDe(nodo.pais),
      ola: nodo.ola,
      encuentros: [],
      ...(nodo.interesadas != null && nodo.interesadas > 0 ? { espera: nodo.interesadas } : {}),
    });
    conocidas.add(normalizar(nodo.nombre));
  }
  return salida;
}

/**
 * Lectura completa del hub público. Cada bloque degrada por separado: si la
 * tabla de casas no existe pero la de espera sí, los conteos reales se publican
 * igual y el catálogo cae a semillas.
 */
export async function leerDatosHub(): Promise<DatosHub> {
  const db = await cargarDbEcosistema();
  if (!db) return VACIO;

  const catalogo = await leerCatalogoPublico(db);
  let conteos: Awaited<ReturnType<typeof contarInteresadasPorCiudad>> = null;
  let filasNodos: Array<Record<string, unknown>> = [];
  /* Cada lectura degrada por separado: si `CityHub` aún no existe pero la
     waitlist sí, los conteos reales se publican igual. */
  const [conteosLeidos, nodosLeidos] = await Promise.all([
    contarInteresadasPorCiudad(db as unknown as ListaEsperaDb).catch((error) => {
      console.warn("[holistica] Sin lectura de conteos:", error);
      return null;
    }),
    db.cityHub.findMany({ take: 300 }).catch((error) => {
      console.warn("[holistica] Sin lectura de nodos:", error);
      return [] as Array<Record<string, unknown>>;
    }),
  ]);
  conteos = conteosLeidos;
  filasNodos = nodosLeidos;

  const mapaConteos = conteos
    ? Object.fromEntries(conteos.map((c) => [claveConteo(c.ciudad, c.pais) || c.ciudadNorm, c.total]))
    : undefined;

  const nodos = combinarCiudades({
    nodos: filasNodos.map((fila) => ({
      city: String(fila.city ?? ""),
      stateRegion: fila.stateRegion == null ? "" : String(fila.stateRegion),
      country: fila.country == null ? "" : String(fila.country),
      timezone: fila.timezone == null ? "" : String(fila.timezone),
      region: fila.region == null ? "" : String(fila.region),
      wave: Number(fila.wave) || 1,
      status: fila.status == null ? "FORMING" : String(fila.status),
    })).filter((nodo) => nodo.city.length > 0),
    casas: catalogo.casas.map((casa) => ({ city: casa.ciudad, country: casa.pais, isDemo: casa.esDemo })),
    experiencias: catalogo.experiencias.map((exp) => ({
      city: exp.ciudad, country: exp.pais, status: exp.estado, isDemo: exp.esDemo,
    })),
    conteos: mapaConteos,
  });

  return {
    disponible: catalogo.disponible,
    casas: catalogo.casas,
    experiencias: catalogo.experiencias,
    ciudades: ciudadesParaMapa(nodos),
    conteos: mapaConteos,
    nodos,
  };
}

/** Lectura del panel ADMIN con degradación independiente por bloque. */
export async function leerPanelHolistico(): Promise<PanelHolistico> {
  return leerPanel(await cargarDbEcosistema());
}
