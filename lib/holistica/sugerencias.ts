/**
 * Cozy conectado al ecosistema real · PR 3.
 *
 * Antes de recomendar, se consultan `HolisticExperience` (PUBLISHED),
 * `HolisticHouse` (ACTIVE), `Circle` (público, no cerrado) y `CityHub` de la
 * ciudad de la persona. Si no hay coincidencia real se devuelve una opción
 * honesta de lista de espera: Cozy nunca inventa un círculo, una casa ni un
 * precio. DeepSeek sigue siendo el proveedor y la memoria sigue opt-in.
 */
import { cargasCozy } from "../../components/red-holistica/ecosistema-data";
import { normalizar } from "../../components/red-holistica/landing-data";
import { etiquetaKind } from "./agenda";

/** Palabras clave de cada carga para buscar en prácticas/necesidades reales. */
export const PALABRAS_CARGA: Record<string, string[]> = {
  sueno: ["sueño", "dormir", "insomnio", "descanso", "respiración", "meditación"],
  duelo: ["duelo", "perdí", "perdi", "pérdida", "falleció", "escritura", "palabra", "círculo", "contención"],
  ansiedad: ["ansiedad", "respiración", "calma", "meditación", "círculo"],
  soledad: ["soledad", "tribu", "cena", "café", "conexión", "círculo"],
  burnout: ["burnout", "pausa", "retiro", "cuerpo", "propósito", "descanso"],
  cambios: ["cambio", "transición", "ciclo", "coaching", "propósito", "café"],
  // PR 6 · cargas ampliadas (la Constelación las cubre desde el catálogo).
  menopausia: ["menopausia", "climaterio", "bochorno", "calor", "hormonas", "ciclo"],
  estres: ["estrés", "tensión", "presion", "presión", "pausa", "calma"],
  proposito: ["propósito", "sentido", "rumbo", "proyecto", "trabajo", "crear"],
};

/**
 * Respuesta cálida de Cozy para una carga elegida con chip (PR 6). Reutiliza
 * el texto editorial de las seis cargas del hub y añade las nuevas sin
 * diagnosticar: nombra lo que se siente y abre un siguiente paso posible.
 */
const RESPUESTAS_CARGA_EXTRA: Record<string, string> = {
  menopausia:
    "Gracias por nombrarlo. Esta etapa pidió mucho del cuerpo y a veces nadie lo dice en voz alta. No tienes que atravesarla a solas: hay espacios pequeños para hablar de cuerpo, ciclo y descanso sin vergüenza.",
  estres:
    "Se nota el peso cuando todo pide respuesta a la vez. Bajar un cambio no es rendirse: una pausa breve, guiada y acompañada, puede devolverte un poco de suelo mientras ordenas lo demás.",
  proposito:
    "Sentir que falta un rumbo cansa más que trabajar. Podemos empezar por algo pequeño y concreto: una conversación, una lección breve o un café con quien ya está creando lo suyo.",
};

export function respuestaCalidaPorCarga(carga: string): string {
  const editorial = cargasCozy.find((x) => x.id === carga);
  if (editorial) return editorial.respuesta;
  if (RESPUESTAS_CARGA_EXTRA[carga]) return RESPUESTAS_CARGA_EXTRA[carga];
  return "Gracias por contármelo. No tienes que sostenerlo todo a solas: podemos ordenar juntas un siguiente paso pequeño y real, sin prisa y sin diagnósticos.";
}

/** Etiqueta legible de una carga (chip) para la UI de miembro. */
export const ETIQUETAS_CARGA: Record<string, string> = {
  sueno: "No puedo dormir…",
  duelo: "Perdí a alguien…",
  ansiedad: "Ansiedad…",
  soledad: "Soledad…",
  burnout: "Estoy agotada…",
  cambios: "Mi vida está cambiando…",
  menopausia: "Menopausia…",
  estres: "Estrés…",
  proposito: "Busco mi propósito…",
};

export const CARGAS_COZY_IDS: readonly string[] = Object.keys(ETIQUETAS_CARGA);

/** Detecta la carga más cercana al texto, sin diagnóstico ni inferencia clínica. */
export function cargaDesdeTexto(textoEntrada: string): string {
  const limpio = normalizar(textoEntrada);
  let mejor = "";
  let puntos = 0;
  for (const [carga, palabras] of Object.entries(PALABRAS_CARGA)) {
    const coincide = palabras.reduce((n, palabra) => n + (limpio.includes(normalizar(palabra)) ? 1 : 0), 0);
    if (coincide > puntos) {
      mejor = carga;
      puntos = coincide;
    }
  }
  return mejor;
}

export type TipoSugerencia =
  | "experiencia"
  | "casa"
  | "circulo"
  | "nodo"
  | "curso"
  | "profesional"
  | "espera";

export type SugerenciaReal = {
  tipo: TipoSugerencia;
  titulo: string;
  detalle: string;
  destino: string;
  ciudad: string;
  esDemo: boolean;
};

type Fila = Record<string, unknown>;

/** Delegados mínimos: encajan `PrismaClient` y un doble de pruebas. */
export interface SugerenciasDb {
  holisticExperience?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
  holisticHouse?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
  circle?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
  cityHub?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
  // PR 6 · cursos de Academia y profesionales aprobados también recomiendan.
  course?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
  houseProfessionalApplication?: { findMany(args?: Record<string, unknown>): Promise<Fila[]> };
}

const texto = (valor: unknown): string => (typeof valor === "string" ? valor : valor == null ? "" : String(valor));
const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.map(texto) : []);
const norm = (valor: unknown) => normalizar(texto(valor));
const nombreCasa = (valor: unknown): string => {
  if (valor && typeof valor === "object") return texto((valor as Record<string, unknown>).name);
  return "";
};

function relevancia(fila: Fila, claves: readonly string[], carga: string): number {
  const campos = [
    texto(fila.title), texto(fila.name), texto(fila.description), texto(fila.theme),
    texto(fila.kind), texto(fila.includes), texto(fila.category), texto(fila.level),
    texto(fila.focus), ...lista(fila.practices), ...lista(fila.needs),
  ].map((x) => normalizar(x));
  const unido = campos.join(" ");
  let puntos = claves.reduce((n, clave) => n + (unido.includes(clave) ? 1 : 0), 0);
  if (unido.includes(carga)) puntos += 2;
  return puntos;
}

async function seguro<T>(leer: () => Promise<T[]>, etiqueta: string): Promise<T[]> {
  try {
    return await leer();
  } catch (error) {
    console.warn(`[holistica/cozy] Sin lectura de ${etiqueta}:`, error);
    return [];
  }
}

/**
 * Busca coincidencias reales para una carga y una ciudad. `sinDatos` distingue
 * «no hay nada publicado» de «hubo un error de lectura»; en ambos casos la
 * respuesta ofrece la lista de espera, sin fingir una recomendación.
 */
export async function buscarSugerenciasReales(
  db: SugerenciasDb | null,
  entrada: { carga?: string; ciudad?: string; limite?: number } = {},
): Promise<{ sugerencias: SugerenciaReal[]; ejemplos: SugerenciaReal[]; sinDatos: boolean; ciudad: string }> {
  const { carga = "", ciudad = "", limite = 3 } = entrada;
  const ciudadNorm = ciudad ? normalizar(ciudad) : "";
  const claves = (PALABRAS_CARGA[carga] ?? []).map((x) => normalizar(x));
  const enCiudad = (fila: Fila) => !ciudadNorm || norm(fila.city) === ciudadNorm;
  const sugerencias: Array<SugerenciaReal & { puntos: number }> = [];

  const [experiencias, casas, circulos, nodos, cursos, profesionales] = await Promise.all([
    seguro(() => db?.holisticExperience?.findMany({ where: { status: "PUBLISHED" }, take: 200 }) ?? Promise.resolve([]), "experiencias"),
    seguro(() => db?.holisticHouse?.findMany({ where: { status: "ACTIVE" }, take: 200 }) ?? Promise.resolve([]), "casas"),
    seguro(() => db?.circle?.findMany({ where: { isPublic: true }, take: 200 }) ?? Promise.resolve([]), "círculos"),
    seguro(() => db?.cityHub?.findMany({ take: 200 }) ?? Promise.resolve([]), "nodos"),
    // PR 6 · cursos publicados (sin ciudad: la Academia es de la red completa).
    seguro(() => db?.course?.findMany({ where: { status: "PUBLISHED" }, take: 100 }) ?? Promise.resolve([]), "cursos"),
    seguro(
      () => db?.houseProfessionalApplication?.findMany({ where: { status: "APPROVED" }, take: 100 }) ?? Promise.resolve([]),
      "profesionales",
    ),
  ]);

  for (const fila of experiencias.filter(enCiudad)) {
    const precio = fila.priceMXN == null ? "Precio por confirmar" : `$${Number(fila.priceMXN)} MXN`;
    const copa = fila.extraCopaMXN == null ? "" : ` · copa opcional $${Number(fila.extraCopaMXN)} MXN`;
    sugerencias.push({
      tipo: "experiencia",
      titulo: `${nombreCasa(fila.house) || texto(fila.city)} · ${texto(fila.title)}`,
      detalle: `${Boolean(fila.isDemo) ? "Ejemplo / Semilla" : "Experiencia publicada"} · ${precio}${copa} · ${texto(fila.timezone) || "zona por confirmar"}`,
      destino: "#casas",
      ciudad: texto(fila.city),
      esDemo: Boolean(fila.isDemo),
      puntos: relevancia(fila, claves, carga),
    });
  }
  for (const fila of casas.filter(enCiudad)) {
    sugerencias.push({
      tipo: "casa",
      titulo: texto(fila.name),
      detalle: `${Boolean(fila.isDemo) ? "Ejemplo / Semilla" : "Casa activa"} · ${texto(fila.hostName) || "anfitriona por confirmar"} · cupo ${Number(fila.capacity) || 0}`,
      destino: "#casas",
      ciudad: texto(fila.city),
      esDemo: Boolean(fila.isDemo),
      puntos: relevancia(fila, claves, carga),
    });
  }
  for (const fila of circulos.filter((c) => enCiudad(c) && texto(c.status) !== "CLOSED")) {
    sugerencias.push({
      tipo: "circulo",
      titulo: texto(fila.name) || texto(fila.theme),
      detalle: `Círculo real · ${texto(fila.theme) || "tema por confirmar"} · ${texto(fila.timezone) || "zona por confirmar"}`,
      destino: "#cozy",
      ciudad: texto(fila.city),
      esDemo: false,
      puntos: relevancia(fila, claves, carga),
    });
  }
  for (const fila of cursos) {
    sugerencias.push({
      tipo: "curso",
      titulo: texto(fila.title),
      detalle: `Curso publicado · ${texto(fila.category) || "Academia"} · Nivel ${texto(fila.level) || "Inicial"}${Boolean(fila.isFree) ? " · gratuito" : ""}`,
      destino: "/mi-cuenta/academia",
      ciudad: "",
      esDemo: false,
      puntos: relevancia(fila, claves, carga),
    });
  }
  for (const fila of profesionales.filter(enCiudad)) {
    const practicas = lista(fila.practices).slice(0, 3).join(" · ");
    sugerencias.push({
      tipo: "profesional",
      titulo: texto(fila.name),
      detalle: `Perfil aprobado · ${etiquetaKind(texto(fila.kind))}${texto(fila.focus) ? ` · ${texto(fila.focus)}` : ""}${practicas ? ` · ${practicas}` : " · enfoque por confirmar"}`,
      destino: texto(fila.bookingUrl) || "#profesionales",
      ciudad: texto(fila.city),
      esDemo: false,
      puntos: relevancia(fila, claves, carga),
    });
  }
  for (const fila of nodos.filter((n) => !ciudadNorm || norm(n.city) === ciudadNorm)) {
    sugerencias.push({
      tipo: "nodo",
      titulo: `${texto(fila.city)} · ${texto(fila.status) === "ACTIVE" ? "Nodo activo" : "En formación"}`,
      detalle: `CityHub real · ${texto(fila.timezone) || "zona por confirmar"}`,
      destino: "#ciudades",
      ciudad: texto(fila.city),
      esDemo: texto(fila.source) === "seed",
      puntos: 0,
    });
  }

  const ordenadas: SugerenciaReal[] = sugerencias
    .sort((a, b) => b.puntos - a.puntos || a.tipo.localeCompare(b.tipo))
    .slice(0, limite)
    .map(({ puntos: _puntos, ...resto }) => resto);

  /* Solo una propuesta REAL (no semilla y no un CityHub en formación) cuenta
     como coincidencia: si no la hay, Cozy lo dice y ofrece la lista de espera.
     Los ejemplos se entregan aparte, nunca como recomendación. */
  const propuestas = ordenadas.filter(
    (s) =>
      !s.esDemo &&
      (s.tipo === "experiencia" ||
        s.tipo === "casa" ||
        s.tipo === "circulo" ||
        s.tipo === "curso" ||
        s.tipo === "profesional"),
  );
  const ejemplos = ordenadas.filter((s) => !propuestas.includes(s));
  if (propuestas.length === 0) {
    return { sugerencias: [sugerenciaHonesta(ciudad)], ejemplos, sinDatos: true, ciudad };
  }
  return { sugerencias: propuestas, ejemplos, sinDatos: false, ciudad };
}

/** Opción honesta cuando no hay coincidencia real en la base. */
export function sugerenciaHonesta(ciudad = ""): SugerenciaReal {
  const lugar = ciudad ? ` en ${ciudad}` : "";
  return {
    tipo: "espera",
    titulo: `Todavía no hay una propuesta publicada${lugar}`,
    detalle: "No encontramos círculos, casas, experiencias, cursos ni profesionales reales para esta carga. Puedes dejar tu interés y te avisaremos cuando abra.",
    destino: "#lista",
    ciudad,
    esDemo: false,
  };
}

/**
 * Bloque que se inyecta al prompt de Cozy (DeepSeek) con datos REALES.
 * Instruye explícitamente a no inventar y a ofrecer la lista de espera.
 */
export function bloqueContextoCozy(sugerencias: readonly SugerenciaReal[], ciudad: string): string {
  const lugar = ciudad ? ` en ${ciudad}` : "";
  if (sugerencias.length === 0 || sugerencias.every((s) => s.tipo === "espera")) {
    return [
      "",
      "## Red presencial disponible (datos reales)",
      `No hay círculos, casas, experiencias, cursos ni profesionales publicados${lugar} en este momento.`,
      "Dilo con honestidad, sin inventar nombres, fechas, precios ni cupos, y ofrece la lista de espera de la red como siguiente paso.",
    ].join("\n");
  }
  return [
    "",
    "## Red presencial disponible (datos reales)",
    `Solo puedes recomendar lo que aparece aquí${lugar}. No inventes otros círculos, casas, experiencias, cursos, profesionales, precios ni fechas:`,
    ...sugerencias.map((s) => `- [${s.tipo}] ${s.titulo}: ${s.detalle}${s.esDemo ? " (Ejemplo / Semilla: dilo con claridad)" : ""}`),
    "Si la persona pregunta por algo que no está en esta lista, dilo con honestidad y ofrece la lista de espera. Nunca presentes un ejemplo como dato confirmado.",
  ].join("\n");
}
