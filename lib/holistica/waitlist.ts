/**
 * Lista de espera de la red holística · lógica compartida.
 *
 * Objetivo de esta fase: **registrar el interés**, no cobrar ni escribir
 * correos. Reutiliza la tabla existente `CommunityWaitlist` (correo único +
 * nota de 240 caracteres) en vez de añadir una migración: la nota guarda
 * `[red-holistica] nombre · ciudad · intención`, que basta para priorizar por
 * ciudad e intención desde el panel, y el origen se puede filtrar por prefijo.
 *
 * Estados posibles al registrar:
 * - `guardado`   la fila existe en Postgres.
 * - `duplicado`  ese correo ya estaba: no se duplica ni se rompe.
 * - `temporal`   no hay base configurada (vista previa): se guarda en memoria
 *                del proceso y la interfaz lo dice con todas sus letras.
 *
 * En producción, sin base disponible, se responde error: nunca se muestra un
 * «estás en la lista» que no sea cierto.
 */
import { z } from "zod";

export const INTENCIONES_HOLISTICAS = ["amor", "tribu", "proposito", "sanacion"] as const;
export type IntencionHolistica = (typeof INTENCIONES_HOLISTICAS)[number];

export const ORIGEN_HOLISTICO = "red-holistica";
/** Tope de `CommunityWaitlist.note` en `prisma/schema.prisma`. */
export const NOTA_MAX = 240;
/** Cuántos registros temporales se conservan en memoria (vista previa). */
export const MEMORIA_MAX = 500;

export const registroHolisticoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre.")
    .max(80, "El nombre no puede pasar de 80 caracteres."),
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .email("Escribe un correo válido.")
    .max(160, "El correo no puede pasar de 160 caracteres."),
  ciudad: z
    .string()
    .trim()
    .min(2, "Escribe tu ciudad: puede ser cualquiera del mundo.")
    .max(80, "La ciudad no puede pasar de 80 caracteres."),
  /** Estado/región, país y zona horaria: opcionales, viajan solo a la nota. */
  estado: z.string().trim().max(60, "El estado no puede pasar de 60 caracteres.").optional().default(""),
  pais: z.string().trim().max(60, "El país no puede pasar de 60 caracteres.").optional().default(""),
  zona: z.string().trim().max(48, "La zona horaria no puede pasar de 48 caracteres.").optional().default(""),
  intencion: z.enum(INTENCIONES_HOLISTICAS),
  origen: z.literal(ORIGEN_HOLISTICO).default(ORIGEN_HOLISTICO),
  /** Honeypot: el formulario lo deja vacío; si llega algo, es un bot. */
  web: z.string().max(200).optional().default(""),
});

export type RegistroHolistico = z.infer<typeof registroHolisticoSchema>;

/** Fila mínima que necesitamos de `CommunityWaitlist`. */
export type FilaEspera = {
  id: string;
  email: string;
  note?: string | null;
};

/** Base estructural: encaja `PrismaClient` y también un doble de test. */
export interface ListaEsperaDb {
  communityWaitlist: {
    create(args: { data: { email: string; note: string } }): Promise<FilaEspera>;
    findUnique(args: { where: { email: string } }): Promise<FilaEspera | null>;
  };
}

export type ResultadoRegistro =
  | { ok: true; estado: "guardado" | "duplicado" | "temporal" }
  | { ok: false; code: "SIN_ALMACEN"; error: string };

/** Primer mensaje de validación, listo para mostrar en el formulario. */
export function primeraIncidencia(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisa los datos del formulario.";
}

/**
 * Nota que se guarda en la fila: compacta, filtrable y sin datos sensibles.
 *
 * El lugar se arma con lo que la persona dio: `ciudad, estado · país` y, si lo
 * eligió, la zona horaria al final. Con solo ciudad e intención, la nota queda
 * exactamente como antes (`[red-holistica] Ana · Tijuana · tribu`): los campos
 * nuevos son aditivos, no cambian el contrato existente.
 */
export function notaDeRegistro(
  registro: Pick<RegistroHolistico, "nombre" | "ciudad" | "intencion"> &
    Partial<Pick<RegistroHolistico, "estado" | "pais" | "zona">>,
): string {
  const lugar = [registro.ciudad, registro.estado].filter(Boolean).join(", ");
  const conPais = registro.pais ? `${lugar} · ${registro.pais}` : lugar;
  const conZona = registro.zona ? `${conPais} · ${registro.zona}` : conPais;
  const nota = `[${ORIGEN_HOLISTICO}] ${registro.nombre} · ${conZona} · ${registro.intencion}`;
  return nota.slice(0, NOTA_MAX);
}

/** Correo enmascarado para los logs: nunca se escribe completo. */
export function correoEnmascarado(correo: string): string {
  const [usuario, dominio] = correo.split("@");
  if (!dominio) return "***";
  return `${usuario.slice(0, 1)}***@${dominio}`;
}

function esDuplicado(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const codigo = (error as { code?: unknown }).code;
  return codigo === "P2002";
}

/* --------------------------- memoria de vista previa --------------------- */

export type RegistroTemporal = {
  correo: string;
  nombre: string;
  ciudad: string;
  estadoRegion: string;
  pais: string;
  zonaHoraria: string;
  intencion: IntencionHolistica;
  creadoEn: string;
};

const memoria = new Map<string, RegistroTemporal>();

function guardarEnMemoria(registro: RegistroHolistico): void {
  const correo = registro.correo;
  if (memoria.has(correo)) {
    memoria.delete(correo);
  } else if (memoria.size >= MEMORIA_MAX) {
    const primero = memoria.keys().next().value;
    if (primero) memoria.delete(primero);
  }
  memoria.set(correo, {
    correo,
    nombre: registro.nombre,
    ciudad: registro.ciudad,
    estadoRegion: registro.estadoRegion ?? "",
    pais: registro.pais ?? "",
    zonaHoraria: registro.zonaHoraria ?? "",
    intencion: registro.intencion,
    creadoEn: new Date().toISOString(),
  });
}

/** Registros temporales de este proceso (diagnóstico y pruebas). */
export function leerMemoria(): RegistroTemporal[] {
  return [...memoria.values()];
}

export function limpiarMemoria(): void {
  memoria.clear();
}

/* ------------------------------- registro -------------------------------- */

/**
 * Registra el interés. Nunca lanza: devuelve el estado para que el handler
 * elija el código HTTP y la interfaz el mensaje exacto.
 */
export async function registrarEnLista(
  registro: RegistroHolistico,
  opciones: { db?: ListaEsperaDb | null; permitirTemporal?: boolean } = {},
): Promise<ResultadoRegistro> {
  const { db = null, permitirTemporal = false } = opciones;
  const correo = registro.correo.trim().toLowerCase();
  const nota = notaDeRegistro(registro);

  if (db) {
    try {
      await db.communityWaitlist.create({ data: { email: correo, note: nota } });
      return { ok: true, estado: "guardado" };
    } catch (error) {
      if (esDuplicado(error)) return { ok: true, estado: "duplicado" };
      // Si la fila ya existía pero la base respondió de otra forma rara,
      // comprobamos antes de rendirnos: mejor «ya estabas» que un error falso.
      try {
        const existente = await db.communityWaitlist.findUnique({ where: { email: correo } });
        if (existente) return { ok: true, estado: "duplicado" };
      } catch {
        /* seguimos al diagnóstico de abajo */
      }
      console.error("[red-holistica] No se pudo guardar el registro:", error);
    }
  }

  if (permitirTemporal) {
    guardarEnMemoria(registro);
    console.info(
      `[red-holistica] Registro temporal (sin base de datos): ${correoEnmascarado(correo)} · ${registro.ciudad} · ${registro.intencion}`,
    );
    return { ok: true, estado: "temporal" };
  }

  return {
    ok: false,
    code: "SIN_ALMACEN",
    error: "No pudimos registrarte en la lista. Inténtalo en unos minutos.",
  };
}
