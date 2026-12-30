/**
 * Solicitudes aditivas del ecosistema holístico · PR 1.
 *
 * Reutiliza `CommunityWaitlist` (sin cambios de Prisma) para registrar dos
 * tipos de intención sin cobro:
 *  - `reserva`: «Quiero asistir / Apartar lugar» en una experiencia semilla.
 *  - `casa-profesional`: propuesta de casa holística, anfitriona o profesional.
 *
 * La fila se distingue por `source` (`red-holistica-reserva` /
 * `red-holistica-casa`) y por el prefijo de `note`. El email es único en la
 * tabla: un correo repetido se declara `duplicado` y nunca se sobrescribe.
 * `NOTA_MAX` se respeta para no romper la columna. Sin base configurada y sin
 * permiso temporal se responde error honesto (nunca falso éxito).
 */
import { z } from "zod";
import { NOTA_MAX } from "./waitlist";

const base = {
  nombre: z.string().trim().min(2, "Escribe tu nombre.").max(80),
  correo: z.string().trim().toLowerCase().email("Escribe un correo válido.").max(160),
  ciudad: z.string().trim().min(2, "Escribe tu ciudad.").max(80),
  estado: z.string().trim().max(60).optional().default(""),
  pais: z.string().trim().max(60).optional().default(""),
  zona: z.string().trim().max(48).optional().default(""),
  consentimiento: z.literal(true, { message: "Necesitamos tu consentimiento para contactarte." }),
  origen: z.literal("red-holistica").default("red-holistica"),
  web: z.string().max(200).optional().default(""),
};

export const solicitudSchema = z.discriminatedUnion("tipo", [
  z.object({
    ...base,
    tipo: z.literal("reserva"),
    casaId: z.string().trim().min(2).max(80),
    experienciaTitulo: z.string().trim().min(2).max(120),
    precioMXN: z.number().int().min(0).nullable().optional(),
    cupoMax: z.number().int().min(1).max(500).optional(),
    comentario: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    ...base,
    tipo: z.literal("casa-profesional"),
    perfil: z.enum(["Casa holística", "Anfitriona", "Terapeuta", "Coach", "Facilitador/a"]),
    descripcion: z.string().trim().min(10, "Cuéntanos un poco más (mínimo 10 caracteres).").max(400),
  }),
]);

export type Solicitud = z.infer<typeof solicitudSchema>;

/** Normaliza sin acentos, igual que `claveConteo` de la landing. */
function norm(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function claveCiudadSolicitud(ciudad: string, pais = ""): string {
  return `${norm(ciudad)}|${norm(pais)}`;
}

export function fuenteSolicitud(datos: Solicitud): string {
  return datos.tipo === "reserva" ? "red-holistica-reserva" : "red-holistica-casa";
}

/** Nota compacta y truncada a `NOTA_MAX` para la columna existente. */
export function notaSolicitud(datos: Solicitud): string {
  const lugar = [datos.ciudad, datos.estado, datos.pais].filter(Boolean).join(", ");
  const detalle =
    datos.tipo === "reserva"
      ? `reserva-intencion | ${datos.casaId} | ${datos.experienciaTitulo}${
          datos.precioMXN != null ? ` | ${datos.precioMXN} MXN` : ""
        }${datos.cupoMax ? ` | cupo ${datos.cupoMax}` : ""}${
          datos.comentario ? ` | ${datos.comentario}` : ""
        }`
      : `casa-profesional | ${datos.perfil} | ${datos.descripcion}`;
  const completa = `[solicitud-holistica] ${datos.nombre} | ${lugar} | ${detalle}`;
  return completa.length <= NOTA_MAX ? completa : `${completa.slice(0, NOTA_MAX - 1)}…`;
}

/** Base estructural compatible con `PrismaClient` y con dobles de prueba. */
export interface SolicitudDb {
  communityWaitlist: {
    create(args: {
      data: {
        email: string;
        nombre: string;
        ciudad: string;
        ciudadNorm: string;
        estadoRegion: string;
        pais: string;
        zonaHoraria: string;
        source: string;
        note: string;
        consentAt: Date;
      };
    }): Promise<unknown>;
  };
}

export type ResultadoSolicitud =
  | { ok: true; estado: "guardado" | "duplicado" | "temporal" }
  | { ok: false; code: "SIN_ALMACEN"; error: string };

const MEMORIA_MAX = 200;
const memoria: Array<{ correo: string }> = [];

/** Solo para pruebas: vacía la memoria de vista previa. */
export function limpiarSolicitudes(): void {
  memoria.length = 0;
}

export async function registrarSolicitud(
  datos: Solicitud,
  opciones: { db: SolicitudDb | null; permitirTemporal?: boolean },
): Promise<ResultadoSolicitud> {
  const fila = {
    email: datos.correo,
    nombre: datos.nombre,
    ciudad: datos.ciudad,
    ciudadNorm: claveCiudadSolicitud(datos.ciudad, datos.pais),
    estadoRegion: datos.estado,
    pais: datos.pais,
    zonaHoraria: datos.zona,
    source: fuenteSolicitud(datos),
    note: notaSolicitud(datos),
    consentAt: new Date(),
  };

  if (opciones.db) {
    try {
      await opciones.db.communityWaitlist.create({ data: fila });
      return { ok: true, estado: "guardado" };
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "P2002") return { ok: true, estado: "duplicado" };
      return {
        ok: false,
        code: "SIN_ALMACEN",
        error: "No pudimos guardar tu solicitud ahora. Inténtalo en unos minutos.",
      };
    }
  }

  if (!opciones.permitirTemporal) {
    return {
      ok: false,
      code: "SIN_ALMACEN",
      error: "No pudimos guardar tu solicitud ahora. Inténtalo en unos minutos.",
    };
  }

  if (!memoria.some((item) => item.correo === datos.correo)) {
    memoria.push({ correo: datos.correo });
    if (memoria.length > MEMORIA_MAX) memoria.shift();
  }
  return { ok: true, estado: "temporal" };
}
