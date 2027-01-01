/**
 * Emparejamiento honesto Cozy → red real · PR 7C.
 *
 * Módulo PURO (sin Prisma ni red). Recibe filas ya filtradas por el cargador
 * del servidor y devuelve, como máximo, tres tarjetas reales con su «Por qué
 * te lo sugiero». Reglas:
 *
 * - Nunca inventa: si no hay coincidencia, dice «Aún no hay actividades activas
 *   en [Ciudad]; puedes proponer una casa o anotarte en la lista».
 * - Lugar: ciudad exacta > país (fallback) > red completa (solo cursos gratuitos,
 *   y solo con coincidencia de práctica).
 * - Temas: prácticas/necesidades del catálogo detectadas en la memoria
 *   consentida y en el perfil holístico visible. La memoria nunca sale del módulo.
 * - Salida con lista blanca de campos: ningún dato de otra clienta ni texto
 *   de memoria llega a la respuesta.
 */
import { coincideConConsulta, buscarEnCatalogo, normalizarCatalogo, CATALOGO_PRACTICAS_Y_NECESIDADES } from "../holistica/catalogo";
import type { CozyReason } from "./razones";

export type TipoEmparejamiento = "experiencia" | "casa" | "circulo" | "curso" | "profesional";
export type NivelLugar = "ciudad" | "pais" | "red";

/** Lo que sabemos de la clienta (solo lo propio y consentido). */
export interface PerfilEmparejamiento {
  ciudad: string;
  pais: string;
  /** Etiquetas canónicas del catálogo (p. ej. «Respiración», «Duelo»). */
  temas: string[];
  memoriaUsada: boolean;
  perfilUsado: boolean;
}

export interface CandidatoExperiencia {
  slug: string;
  titulo: string;
  casa: string;
  ciudad: string;
  pais: string;
  /** ms desde epoch; `null` = fecha por confirmar. */
  inicioMs: number | null;
  fechaTexto: string;
  precio: string;
  practicas: string[];
  necesidades: string[];
}

export interface CandidatoCasa {
  slug: string;
  nombre: string;
  ciudad: string;
  pais: string;
  anfitriona: string;
  cupo: number;
  practicas: string[];
  necesidades: string[];
}

export interface CandidatoCirculo {
  slug: string;
  nombre: string;
  tema: string;
  descripcion: string;
  ciudad: string;
  modo: string;
}

export interface CandidatoCurso {
  slug: string;
  titulo: string;
  categoria: string;
  descripcion: string;
}

export interface CandidatoProfesional {
  id: string;
  nombre: string;
  tipo: string;
  ciudad: string;
  pais: string;
  enfoque: string;
  practicas: string[];
  bookingUrl: string | null;
  verificada: boolean;
}

export interface RedEmparejable {
  experiencias: CandidatoExperiencia[];
  casas: CandidatoCasa[];
  circulos: CandidatoCirculo[];
  cursos: CandidatoCurso[];
  profesionales: CandidatoProfesional[];
}

/** Tarjeta con lista blanca de campos: es lo único que sale al cliente. */
export interface TarjetaEmparejada {
  tipo: TipoEmparejamiento;
  titulo: string;
  detalle: string;
  ciudad: string;
  destino: string;
  cta: string;
  externo: boolean;
  razones: CozyReason[];
}

export interface ResultadoEmparejamiento {
  tarjetas: TarjetaEmparejada[];
  sinCoincidencia: boolean;
  mensaje: string;
  /** Nivel de la mejor coincidencia; `null` si no hay ninguna. */
  nivel: NivelLugar | null;
}

const norm = (valor: string): string => normalizarCatalogo(valor ?? "");
const cuentaTexto = (valor: string): string => (valor ? valor.trim() : "");

/**
 * Temas del catálogo que aparecen en textos libres (memoria consentida).
 * Busca etiqueta y alias como frase completa, sin acentos.
 */
export function temasDeTexto(textos: readonly string[]): string[] {
  const unidos = ` ${textos.map((t) => norm(t)).join(" | ")} `;
  const hallados = new Set<string>();
  for (const nodo of CATALOGO_PRACTICAS_Y_NECESIDADES) {
    const claves = [nodo.etiqueta, ...nodo.alias].map((c) => norm(c)).filter((c) => c.length >= 4);
    if (claves.some((c) => unidos.includes(` ${c} `) || unidos.includes(` ${c}s `))) {
      hallados.add(nodo.etiqueta);
    }
  }
  return [...hallados];
}

/** Combina temas de memoria y de perfil sin repetir, y los valida contra el catálogo. */
export function temasDelPerfil(textosMemoria: readonly string[], practicasPerfil: readonly string[]): string[] {
  const desdePerfil = practicasPerfil.flatMap((p) => buscarEnCatalogo(p).map((n) => n.etiqueta));
  return [...new Set([...temasDeTexto(textosMemoria), ...desdePerfil])];
}

function lugarDe(ciudadFila: string, paisFila: string, perfil: PerfilEmparejamiento): NivelLugar | null {
  const ciudadPerfil = norm(perfil.ciudad);
  const paisPerfil = norm(perfil.pais);
  if (ciudadPerfil && norm(ciudadFila) === ciudadPerfil) return "ciudad";
  if (paisPerfil && paisFila && norm(paisFila) === paisPerfil) return "pais";
  return null;
}

/** Temas del perfil que coinciden con los valores de la fila. */
function coincidencias(temas: readonly string[], valores: readonly string[]): string[] {
  const limpios = valores.map(cuentaTexto).filter(Boolean);
  return temas.filter((tema) => coincideConConsulta(limpios, tema));
}

interface Propuesta {
  tarjeta: TarjetaEmparejada;
  nivel: NivelLugar | null;
  solapes: number;
  puntos: number;
  orden: string;
}

const ETIQUETA_FUENTE: Record<TipoEmparejamiento, string> = {
  experiencia: "Experiencias publicadas",
  casa: "Casas activas",
  circulo: "Círculos activos",
  curso: "Academia · curso publicado y gratuito",
  profesional: "Profesionales aprobados",
};

function razonesDe(
  tipo: TipoEmparejamiento,
  nivel: NivelLugar | null,
  solapados: string[],
  perfil: PerfilEmparejamiento,
  ciudadFila: string,
  paisFila: string,
): CozyReason[] {
  const razones: CozyReason[] = [];
  if (solapados.length > 0) {
    razones.push({
      clave: "practica",
      titulo: "Práctica o necesidad",
      detalle: `Coincide con: ${solapados.join(", ")}.`,
    });
  }
  if (solapados.length > 0 && perfil.memoriaUsada) {
    razones.push({
      clave: "memoria",
      titulo: "Memoria usada",
      detalle: "Usé lo que guardaste con tu consentimiento para acotar esta coincidencia.",
    });
  }
  if (nivel === "ciudad") {
    razones.push({ clave: "ciudad", titulo: "Coincidencia de ciudad", detalle: `Está en ${ciudadFila}, tu ciudad.` });
  } else if (nivel === "pais") {
    const ciudadTxt = perfil.ciudad ? `No hay todavía en ${perfil.ciudad}; ` : "";
    razones.push({
      clave: "ciudad",
      titulo: "Fallback por país",
      detalle: `${ciudadTxt}está en ${paisFila}, tu país.`,
    });
  }
  razones.push({ clave: "fuente", titulo: "Fuente", detalle: ETIQUETA_FUENTE[tipo] });
  return razones;
}

/**
 * Motor principal. `ahoraMs` se inyecta para pruebas. Las experiencias con
 * fecha pasada se descartan aunque su estado sea PUBLISHED.
 */
export function emparejar(
  perfil: PerfilEmparejamiento,
  red: RedEmparejable,
  opciones: { limite?: number; ahoraMs?: number } = {},
): ResultadoEmparejamiento {
  const limite = opciones.limite ?? 3;
  const ahora = opciones.ahoraMs ?? Date.now();
  const temas = perfil.temas;
  const propuestas: Propuesta[] = [];

  for (const e of red.experiencias) {
    if (e.inicioMs !== null && e.inicioMs < ahora) continue;
    const nivel = lugarDe(e.ciudad, e.pais, perfil);
    const solapados = coincidencias(temas, [...e.practicas, ...e.necesidades, e.titulo]);
    if (!nivel && solapados.length === 0) continue;
    propuestas.push({
      tarjeta: {
        tipo: "experiencia",
        titulo: `${e.casa ? `${e.casa} · ` : ""}${e.titulo}`,
        detalle: `Experiencia publicada · ${e.fechaTexto || "fecha por confirmar"} · ${e.precio}`,
        ciudad: e.ciudad,
        destino: "/red-holistica#casas",
        cta: "Reservar lugar",
        externo: false,
        razones: razonesDe("experiencia", nivel, solapados, perfil, e.ciudad, e.pais),
      },
      nivel,
      solapes: solapados.length,
      puntos: solapados.length * 3 + puntosNivel(nivel),
      orden: e.titulo,
    });
  }

  for (const c of red.casas) {
    const nivel = lugarDe(c.ciudad, c.pais, perfil);
    const solapados = coincidencias(temas, [...c.practicas, ...c.necesidades, c.nombre]);
    if (!nivel && solapados.length === 0) continue;
    propuestas.push({
      tarjeta: {
        tipo: "casa",
        titulo: c.nombre,
        detalle: `Casa activa · cupo ${c.cupo || "por confirmar"} · ${c.anfitriona || "anfitriona por confirmar"}`,
        ciudad: c.ciudad,
        destino: "/red-holistica#casas",
        cta: "Ver casa",
        externo: false,
        razones: razonesDe("casa", nivel, solapados, perfil, c.ciudad, c.pais),
      },
      nivel,
      solapes: solapados.length,
      puntos: solapados.length * 3 + puntosNivel(nivel),
      orden: c.nombre,
    });
  }

  for (const c of red.circulos) {
    // Los círculos no tienen país: solo cuentan por ciudad o por tema.
    const nivel = lugarDe(c.ciudad, "", perfil);
    const solapados = coincidencias(temas, [c.tema, c.descripcion, c.nombre]);
    if (!nivel && solapados.length === 0) continue;
    propuestas.push({
      tarjeta: {
        tipo: "circulo",
        titulo: c.nombre,
        detalle: `Círculo activo · ${c.tema || "tema por confirmar"} · ${c.modo || "modo por confirmar"}`,
        ciudad: c.ciudad,
        destino: "/mi-cuenta/comunidad/circulos",
        cta: "Unirme al círculo",
        externo: false,
        razones: razonesDe("circulo", nivel, solapados, perfil, c.ciudad, ""),
      },
      nivel,
      solapes: solapados.length,
      puntos: solapados.length * 3 + puntosNivel(nivel),
      orden: c.nombre,
    });
  }

  for (const c of red.cursos) {
    // La Academia es de la red completa: solo entra con coincidencia de tema.
    const solapados = coincidencias(temas, [c.titulo, c.categoria, c.descripcion]);
    if (solapados.length === 0) continue;
    propuestas.push({
      tarjeta: {
        tipo: "curso",
        titulo: c.titulo,
        detalle: `Curso gratuito publicado · ${c.categoria || "Academia"}`,
        ciudad: "",
        destino: "/mi-cuenta/academia",
        cta: "Ver curso gratis",
        externo: false,
        razones: razonesDe("curso", null, solapados, perfil, "", ""),
      },
      nivel: null,
      solapes: solapados.length,
      puntos: solapados.length * 3,
      orden: c.titulo,
    });
  }

  for (const p of red.profesionales) {
    const nivel = lugarDe(p.ciudad, p.pais, perfil);
    const solapados = coincidencias(temas, [...p.practicas, p.enfoque, p.nombre]);
    if (!nivel && solapados.length === 0) continue;
    const externo = Boolean(p.bookingUrl && /^https?:\/\//i.test(p.bookingUrl));
    propuestas.push({
      tarjeta: {
        tipo: "profesional",
        titulo: p.nombre,
        detalle: `Perfil aprobado · ${p.tipo || "profesional"}${p.enfoque ? ` · ${p.enfoque}` : ""}${p.verificada ? " · Verificada" : ""}`,
        ciudad: p.ciudad,
        destino: externo ? (p.bookingUrl as string) : "/red-holistica#profesionales",
        cta: externo ? "Agendar cita" : "Solicitar acompañamiento",
        externo,
        razones: razonesDe("profesional", nivel, solapados, perfil, p.ciudad, p.pais),
      },
      nivel,
      solapes: solapados.length,
      puntos: solapados.length * 3 + puntosNivel(nivel),
      orden: p.nombre,
    });
  }

  propuestas.sort((a, b) => b.puntos - a.puntos || a.orden.localeCompare(b.orden));
  const elegidas = propuestas.slice(0, limite);

  if (elegidas.length === 0) {
    return {
      tarjetas: [],
      sinCoincidencia: true,
      mensaje: mensajeSinCoincidencia(perfil.ciudad),
      nivel: null,
    };
  }
  return {
    tarjetas: elegidas.map((p) => p.tarjeta),
    sinCoincidencia: false,
    mensaje: "",
    nivel: elegidas[0].nivel ?? "red",
  };
}

function puntosNivel(nivel: NivelLugar | null): number {
  if (nivel === "ciudad") return 2;
  if (nivel === "pais") return 1;
  return 0;
}

/** Texto honesto y fijo cuando no hay coincidencia real. */
export function mensajeSinCoincidencia(ciudad: string): string {
  const lugar = ciudad.trim();
  return lugar
    ? `Aún no hay actividades activas en ${lugar}; puedes proponer una casa o anotarte en la lista.`
    : "Aún no hay actividades activas que coincidan contigo; puedes proponer una casa o anotarte en la lista.";
}

/** ¿Qué fuentes se pueden usar? Sin consentimiento ni perfil visible, nada se personaliza. */
export function fuentesPermitidas(entrada: {
  memoriaHabilitada: boolean;
  memoriaVigente: boolean;
  perfilVisible: boolean;
}): { memoria: boolean; perfil: boolean } {
  return {
    memoria: entrada.memoriaHabilitada && entrada.memoriaVigente,
    perfil: entrada.perfilVisible,
  };
}
