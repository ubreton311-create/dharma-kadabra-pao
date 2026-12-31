/**
 * Ecosistema holístico persistido · PR 2 (núcleo puro y comprobable).
 *
 * Aquí vive la lógica que NO depende de Next ni de Prisma directamente:
 *  - Schemas Zod de reservas, solicitudes y operaciones ADMIN.
 *  - Cálculo de cupo real y creación de reserva en transacción (sin sobrecupo).
 *  - Combinación honesta de CityHub + casas/experiencias + CommunityWaitlist.
 *  - Operaciones del panel (alta, publicación, verificación, decisiones con motivo).
 *
 * `EcosistemaDb` es estructural: encaja `PrismaClient` (o su `$transaction`)
 * y también un doble en las pruebas. El servidor hace el cast en un único
 * punto (`lib/holistica/servidor.ts`) para no propagar `any`.
 */
import { z } from "zod";
import { normalizar, type Region } from "../../components/red-holistica/landing-data";
import { claveCiudad } from "./waitlist";
import type { NotificacionDb } from "./notifications";

export const FUENTE_RESERVA = "red-holistica";
export const FUENTE_ESPERA_CASA = "red-holistica-casa";

export const TIPOS_CASA = ["CASA", "CAFE", "CENTRO", "TEMAZCAL", "ESTUDIO"] as const;
export const TIPOS_EXPERIENCIA = ["CENA", "CAFE", "CIRCULO", "RETIRO", "TALLER"] as const;
export const ESTADOS_EXPERIENCIA = ["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"] as const;
export const ESTADOS_RESERVA = ["PENDING", "CONFIRMED", "CANCELLED"] as const;
export const PERFILES_SOLICITUD = ["CASA", "ANFITRIONA", "TERAPEUTA", "COACH", "FACILITADOR"] as const;
export const ESTADOS_SOLICITUD = ["PENDING", "APPROVED", "REJECTED"] as const;
export const ESTADOS_NODO = ["FORMING", "ACTIVE"] as const;

/** Perfil visible en la UI → enum de `HouseProfessionalApplication.kind`. */
export const PERFIL_A_KIND: Record<string, (typeof PERFILES_SOLICITUD)[number]> = {
  "Casa holística": "CASA",
  Anfitriona: "ANFITRIONA",
  Terapeuta: "TERAPEUTA",
  Coach: "COACH",
  "Facilitador/a": "FACILITADOR",
};

/** Etiqueta legible de los tipos de experiencia del hub ("Cena de conexión"…). */
export const TIPO_EXPERIENCIA_ETIQUETA: Record<(typeof TIPOS_EXPERIENCIA)[number], string> = {
  CENA: "Cena de conexión",
  CAFE: "Café",
  CIRCULO: "Círculo",
  RETIRO: "Retiro",
  TALLER: "Taller",
};

/* ------------------------------- validación ------------------------------- */

const texto = (max: number) => z.string().trim().max(max);

export const reservaSchema = z.object({
  experienciaId: z.string().trim().min(2, "Falta la experiencia.").max(80),
  nombre: z.string().trim().min(2, "Escribe tu nombre.").max(80),
  correo: z.string().trim().toLowerCase().email("Escribe un correo válido.").max(160),
  telefono: texto(40).optional().default(""),
  partySize: z.number().int().min(1, "Al menos un lugar.").max(10, "Máximo 10 lugares por solicitud.").default(1),
  wantsCopa: z.boolean().default(false),
  notas: texto(240).optional().default(""),
  consentimiento: z.literal(true, { message: "Necesitamos tu consentimiento para contactarte." }),
  origen: z.literal(FUENTE_RESERVA).default(FUENTE_RESERVA),
  /** Honeypot: si trae contenido se descarta sin escribir. */
  web: texto(200).optional().default(""),
});
export type ReservaInput = z.infer<typeof reservaSchema>;

export const solicitudCasaSchema = z.object({
  perfil: z.enum(["Casa holística", "Anfitriona", "Terapeuta", "Coach", "Facilitador/a"]),
  nombre: z.string().trim().min(2, "Escribe tu nombre o el de la casa.").max(80),
  correo: z.string().trim().toLowerCase().email("Escribe un correo válido.").max(160),
  ciudad: z.string().trim().min(2, "Escribe tu ciudad.").max(80),
  estado: texto(60).optional().default(""),
  pais: texto(60).optional().default(""),
  zona: texto(48).optional().default(""),
  descripcion: z.string().trim().min(10, "Cuéntanos un poco más (mínimo 10 caracteres).").max(400),
  consentimiento: z.literal(true, { message: "Necesitamos tu consentimiento para contactarte." }),
  origen: z.literal(FUENTE_RESERVA).default(FUENTE_RESERVA),
  web: texto(200).optional().default(""),
});
export type SolicitudCasaInput = z.infer<typeof solicitudCasaSchema>;

/** `true` solo si `Intl.DateTimeFormat` reconoce la zona (IANA real). */
export function esZonaIanaValida(valor: string): boolean {
  const limpia = valor.trim();
  if (!limpia || limpia.length > 64) return false;
  if (!/^[A-Za-z_]+\/[A-Za-z0-9_+\-/]+$/.test(limpia)) return false;
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: limpia });
    return true;
  } catch {
    return false;
  }
}

const zonaIana = z
  .string()
  .trim()
  .max(64)
  .refine(
    (valor) => valor === "" || esZonaIanaValida(valor),
    "Usa una zona IANA válida (p. ej. America/Tijuana).",
  );

export const nodoSchema = z.object({
  ciudad: z.string().trim().min(2, "Escribe la ciudad.").max(80),
  estadoRegion: texto(60).optional().default(""),
  pais: texto(60).optional().default("México"),
  timezone: zonaIana.optional().default(""),
  region: z.enum(["mexico", "latam", "norteamerica", "europa"]).default("mexico"),
  wave: z.number().int().min(1).max(4).default(1),
  status: z.enum(ESTADOS_NODO).default("FORMING"),
  slug: texto(90).optional(),
});
export type NodoInput = z.infer<typeof nodoSchema>;

export const casaAdminSchema = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre de la casa.").max(100),
  slug: texto(110).optional(),
  kind: z.enum(TIPOS_CASA).default("CASA"),
  ciudad: z.string().trim().min(2, "Escribe la ciudad.").max(80),
  estadoRegion: texto(60).optional().default(""),
  pais: texto(60).optional().default("México"),
  timezone: zonaIana.optional().default(""),
  hostName: texto(80).optional().default(""),
  descripcion: texto(500).optional().default(""),
  capacidad: z.number().int().min(1).max(200).default(8),
  contacto: z.string().trim().max(160).optional().default(""),
  telefono: texto(40).optional().default(""),
  verificado: z.boolean().default(false),
  esDemo: z.boolean().default(false),
  practicas: z.array(texto(40)).max(20).optional().default([]),
  necesidades: z.array(texto(40)).max(20).optional().default([]),
});
export type CasaAdminInput = z.infer<typeof casaAdminSchema>;

export const experienciaAdminSchema = z.object({
  titulo: z.string().trim().min(2, "Escribe el título.").max(140),
  slug: texto(150).optional(),
  houseId: z.string().trim().max(80).optional().default(""),
  kind: z.enum(TIPOS_EXPERIENCIA).default("CENA"),
  ciudad: z.string().trim().min(2, "Escribe la ciudad.").max(80),
  estadoRegion: texto(60).optional().default(""),
  pais: texto(60).optional().default("México"),
  timezone: zonaIana.optional().default("America/Tijuana"),
  inicio: z.string().trim().max(40).optional().default(""),
  fin: z.string().trim().max(40).optional().default(""),
  capacidad: z.number().int().min(1, "El cupo debe ser positivo.").max(200).default(8),
  precioMXN: z.number().int().min(0).max(999999).nullable().default(null),
  copaMXN: z.number().int().min(0).max(999999).nullable().default(null),
  descripcion: texto(600).optional().default(""),
  incluye: texto(300).optional().default(""),
  estado: z.enum(ESTADOS_EXPERIENCIA).default("DRAFT"),
  esDemo: z.boolean().default(false),
  practicas: z.array(texto(40)).max(20).optional().default([]),
  necesidades: z.array(texto(40)).max(20).optional().default([]),
});
export type ExperienciaAdminInput = z.infer<typeof experienciaAdminSchema>;

/** Operación ADMIN: una sola puerta con entidad + acción + datos validados. */
export const accionAdminSchema = z.union([
  z.object({ entidad: z.literal("nodo"), accion: z.literal("crear"), datos: nodoSchema }),
  z.object({
    entidad: z.literal("nodo"),
    accion: z.literal("actualizar"),
    id: z.string().trim().min(2),
    datos: nodoSchema.partial().extend({ status: z.enum(ESTADOS_NODO).optional() }),
  }),
  z.object({ entidad: z.literal("casa"), accion: z.literal("crear"), datos: casaAdminSchema }),
  z.object({
    entidad: z.literal("casa"),
    accion: z.literal("actualizar"),
    id: z.string().trim().min(2),
    datos: casaAdminSchema.partial().extend({
      estado: z.enum(["PENDING", "ACTIVE", "PAUSED"]).optional(),
      verificado: z.boolean().optional(),
    }),
  }),
  z.object({ entidad: z.literal("experiencia"), accion: z.literal("crear"), datos: experienciaAdminSchema }),
  z.object({
    entidad: z.literal("experiencia"),
    accion: z.literal("actualizar"),
    id: z.string().trim().min(2),
    datos: experienciaAdminSchema.partial(),
  }),
  z.object({
    entidad: z.literal("reserva"),
    accion: z.enum(["confirmar", "cancelar"]),
    id: z.string().trim().min(2),
    motivo: texto(240).optional().default(""),
  }),
  z.object({
    entidad: z.literal("solicitud"),
    accion: z.enum(["aprobar", "rechazar"]),
    id: z.string().trim().min(2),
    motivo: z.string().trim().min(4, "Escribe el motivo de la decisión.").max(240),
  }),
  z.object({ entidad: z.literal("cupos"), accion: z.literal("recalcular") }),
]);
export type AccionAdmin = z.infer<typeof accionAdminSchema>;

export function primeraIncidenciaZod(error: z.ZodError): string {
  const incidencia = error.issues[0];
  // `z.union` anida los errores de cada variante: se muestra el más concreto
  // en vez del genérico «Invalid input».
  if (incidencia && "errors" in incidencia && Array.isArray(incidencia.errors)) {
    const primera = incidencia.errors.flat()[0];
    if (primera) return primera.message ?? "Revisa los datos del formulario.";
  }
  return incidencia?.message ?? "Revisa los datos del formulario.";
}

/* --------------------------------- DTOs ---------------------------------- */

export type CasaPublica = {
  id: string;
  slug: string;
  nombre: string;
  anfitriona: string;
  ciudad: string;
  estadoRegion: string;
  pais: string;
  zona: string;
  tipo: string;
  capacidad: number;
  descripcion: string;
  estado: string;
  verificada: boolean;
  esDemo: boolean;
  practicas: string[];
  necesidades: string[];
  /** PR 4 · agenda y enlace de reserva opcionales (aditivo). */
  bookingUrl?: string | null;
  schedule?: unknown;
};

export type ExperienciaPublica = {
  id: string;
  slug: string;
  titulo: string;
  casaId: string | null;
  casaNombre: string;
  anfitriona: string;
  ciudad: string;
  estadoRegion: string;
  pais: string;
  zona: string;
  tipo: string;
  tipoCrudo: string;
  inicio: string | null;
  fin: string | null;
  cupoMax: number;
  lugaresTomados: number;
  cupoRestante: number;
  precioMXN: number | null;
  extraCopaMXN: number | null;
  descripcion: string;
  incluye: string;
  estado: string;
  esDemo: boolean;
  practicas: string[];
  necesidades: string[];
};

type FilaCasa = Record<string, unknown> & {
  id: string; slug: string; name: string; kind: string; city: string; stateRegion?: string | null;
  country?: string | null; timezone?: string | null; hostName?: string | null; description?: string | null;
  capacity: number; status: string; isVerified: boolean; isDemo: boolean;
  practices?: string[] | null; needs?: string[] | null;
};
type FilaExperiencia = Record<string, unknown> & {
  id: string; slug: string; title: string; houseId?: string | null; city: string; stateRegion?: string | null;
  country?: string | null; timezone?: string | null; kind: string; startsAt?: Date | string | null;
  endsAt?: Date | string | null; capacity: number; priceMXN?: number | null; extraCopaMXN?: number | null;
  description?: string | null; includes?: string | null; status: string; isDemo: boolean;
  practices?: string[] | null; needs?: string[] | null; house?: { name?: string; hostName?: string | null } | null;
};

const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.filter((x): x is string => typeof x === "string") : []);
const fechaISO = (valor: Date | string | null | undefined): string | null => {
  if (!valor) return null;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
};

export function aCasaPublica(fila: FilaCasa): CasaPublica {
  return {
    id: fila.id,
    slug: fila.slug,
    nombre: fila.name,
    anfitriona: fila.hostName ?? "",
    ciudad: fila.city,
    estadoRegion: fila.stateRegion ?? "",
    pais: fila.country ?? "",
    zona: fila.timezone ?? "",
    tipo: fila.kind,
    capacidad: fila.capacity,
    descripcion: fila.description ?? "",
    estado: fila.status,
    verificada: Boolean(fila.isVerified),
    esDemo: Boolean(fila.isDemo),
    practicas: lista(fila.practices),
    necesidades: lista(fila.needs),
    bookingUrl: (fila as Record<string, unknown>).bookingUrl == null ? null : String((fila as Record<string, unknown>).bookingUrl),
    schedule: (fila as Record<string, unknown>).schedule,
  };
}

export function aExperienciaPublica(fila: FilaExperiencia, tomados = 0): ExperienciaPublica {
  const cupoMax = Number(fila.capacity) || 0;
  return {
    id: fila.id,
    slug: fila.slug,
    titulo: fila.title,
    casaId: fila.houseId ?? null,
    casaNombre: fila.house?.name ?? "",
    anfitriona: fila.house?.hostName ?? "",
    ciudad: fila.city,
    estadoRegion: fila.stateRegion ?? "",
    pais: fila.country ?? "",
    zona: fila.timezone ?? "",
    tipo: TIPO_EXPERIENCIA_ETIQUETA[fila.kind as keyof typeof TIPO_EXPERIENCIA_ETIQUETA] ?? fila.kind,
    tipoCrudo: fila.kind,
    inicio: fechaISO(fila.startsAt),
    fin: fechaISO(fila.endsAt),
    cupoMax,
    lugaresTomados: tomados,
    cupoRestante: cupoRestante(cupoMax, tomados),
    precioMXN: fila.priceMXN ?? null,
    extraCopaMXN: fila.extraCopaMXN ?? null,
    descripcion: fila.description ?? "",
    incluye: fila.includes ?? "",
    estado: fila.status,
    esDemo: Boolean(fila.isDemo),
    practicas: lista(fila.practices),
    necesidades: lista(fila.needs),
  };
}

/* -------------------------- helpers puros (testeables) --------------------- */

export function slugDe(textoValor: string): string {
  return normalizar(textoValor)
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/** Clave de ciudad del hub, sin acentos y estable: `rosarito|mexico`. */
export function claveHub(ciudad: string, pais = ""): string {
  return claveCiudad(ciudad, pais);
}

export function cupoRestante(capacidad: number, tomados: number): number {
  return Math.max(0, Math.trunc(capacidad) - Math.trunc(tomados));
}

/** Solo PENDING y CONFIRMED ocupan lugar; CANCELLED libera el cupo. */
export function lugaresDe(reservas: readonly { status: string; partySize: number }[]): number {
  return reservas
    .filter((r) => r.status === "PENDING" || r.status === "CONFIRMED")
    .reduce((total, r) => total + (Number(r.partySize) || 0), 0);
}

/** Folio legible, determinista si se inyectan `ahora`/`azar` (pruebas). */
export function folioReserva(opciones: { ahora?: Date; azar?: () => number } = {}): string {
  const ahora = opciones.ahora ?? new Date();
  const azar = opciones.azar ?? Math.random;
  const base = ahora.toISOString().slice(0, 10).replace(/-/g, "");
  const sufijo = Math.floor(azar() * 46656).toString(36).toUpperCase().padStart(3, "0");
  return `DK-RH-${base}-${sufijo}`;
}

/** Importe informativo de la reserva manual (sin cobro, sin Stripe). */
export function importeEstimado(precioMXN: number | null, copaMXN: number | null, quiereCopa: boolean, lugares: number): number | null {
  if (precioMXN == null) return null;
  return precioMXN * lugares + (quiereCopa && copaMXN != null ? copaMXN * lugares : 0);
}

/* ------------------------------ base estructural --------------------------- */

type Tx = {
  holisticExperience: {
    findUnique(args: { where: { id: string } }): Promise<FilaExperiencia | null>;
  };
  experienceReservation: {
    aggregate(args: { where: { experienceId: string; status: { in: string[] } }; _sum: { partySize: true } }): Promise<{ _sum: { partySize: number | null } }>;
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
  };
};

export interface EcosistemaDb extends Tx {
  /** Aislamiento serializable en Postgres: dos envíos simultáneos no sobrevenden. */
  $transaction<T>(operacion: (tx: Tx) => Promise<T>, opciones?: { isolationLevel?: "Serializable" }): Promise<T>;
  cityHub: {
    findMany(args?: Record<string, unknown>): Promise<Array<Record<string, unknown>>>;
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
  };
  holisticHouse: {
    findMany(args?: Record<string, unknown>): Promise<FilaCasa[]>;
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
  };
  holisticExperience: Tx["holisticExperience"] & {
    findMany(args?: Record<string, unknown>): Promise<FilaExperiencia[]>;
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
  };
  experienceReservation: Tx["experienceReservation"] & {
    findMany(args?: Record<string, unknown>): Promise<Array<Record<string, unknown>>>;
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
  };
  houseProfessionalApplication: {
    findMany(args?: Record<string, unknown>): Promise<Array<Record<string, unknown>>>;
    findFirst(args?: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
  };
  communityWaitlist?: {
    upsert(args: { where: { email: string }; create: Record<string, unknown>; update: Record<string, unknown> }): Promise<unknown>;
    groupBy?(args: Record<string, unknown>): Promise<Array<Record<string, unknown>>>;
  };
}

export type ResultadoReserva =
  | {
      ok: true;
      folio: string;
      estado: "PENDING";
      cupoRestante: number;
      lugares: number;
      quiereCopa: boolean;
      importeEstimado: number | null;
      esDemo: boolean;
    }
  | {
      ok: false;
      code: "NO_ENCONTRADA" | "NO_PUBLICADA" | "CUPO_AGOTADO" | "COPA_NO_OFRECIDA" | "ERROR_BD";
      error: string;
      cupoRestante?: number;
    };

/**
 * Crea la reserva en una transacción: lee el cupo y escribe en el mismo
 * `$transaction`, de modo que dos envíos concurrentes no pueden sobrevender.
 * El cliente debe mapear `CUPO_AGOTADO` a 409 y `ERROR_BD` a 503.
 */
export async function crearReserva(
  db: EcosistemaDb,
  datos: ReservaInput,
  opciones: { customerId?: string | null; ahora?: Date; azar?: () => number; fuente?: string } = {},
): Promise<ResultadoReserva> {
  try {
    return await db.$transaction(async (tx) => {
      const experiencia = await tx.holisticExperience.findUnique({ where: { id: datos.experienciaId } });
      if (!experiencia) {
        return { ok: false, code: "NO_ENCONTRADA", error: "No encontramos esa experiencia." } as ResultadoReserva;
      }
      if (experiencia.status !== "PUBLISHED") {
        return { ok: false, code: "NO_PUBLICADA", error: "Esta experiencia todavía no está publicada." } as ResultadoReserva;
      }
      if (datos.wantsCopa && experiencia.extraCopaMXN == null) {
        return { ok: false, code: "COPA_NO_OFRECIDA", error: "Esta experiencia no ofrece copa opcional." } as ResultadoReserva;
      }

      const suma = await tx.experienceReservation.aggregate({
        where: { experienceId: datos.experienciaId, status: { in: ["PENDING", "CONFIRMED"] } },
        _sum: { partySize: true },
      });
      const tomados = Number(suma._sum?.partySize ?? 0);
      const restante = cupoRestante(Number(experiencia.capacity), tomados);
      if (restante < datos.partySize) {
        return {
          ok: false,
          code: "CUPO_AGOTADO",
          error: restante > 0 ? `Solo quedan ${restante} lugares.` : "La experiencia está llena.",
          cupoRestante: restante,
        } as ResultadoReserva;
      }

      const folio = folioReserva({ ahora: opciones.ahora, azar: opciones.azar });
      await tx.experienceReservation.create({
        data: {
          folio,
          experienceId: datos.experienciaId,
          customerId: opciones.customerId ?? null,
          guestName: datos.nombre,
          guestEmail: datos.correo,
          guestPhone: datos.telefono || null,
          partySize: datos.partySize,
          wantsCopa: datos.wantsCopa,
          notes: datos.notas,
          status: "PENDING",
          source: opciones.fuente ?? FUENTE_RESERVA,
        },
      });
      return {
        ok: true,
        folio,
        estado: "PENDING",
        cupoRestante: restante - datos.partySize,
        lugares: datos.partySize,
        quiereCopa: datos.wantsCopa,
        importeEstimado: importeEstimado(
          experiencia.priceMXN ?? null,
          experiencia.extraCopaMXN ?? null,
          datos.wantsCopa,
          datos.partySize,
        ),
        esDemo: Boolean(experiencia.isDemo),
      } as ResultadoReserva;
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    console.error("[holistica] No se pudo crear la reserva:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos guardar tu reserva ahora. Inténtalo en unos minutos." };
  }
}

/* --------------------------- solicitudes reales ---------------------------- */

export type ResultadoSolicitudReal =
  | { ok: true; estado: "guardado" | "duplicado"; id: string; compatibleWaitlist: boolean }
  | { ok: false; code: "ERROR_BD"; error: string };

/**
 * Guarda en `HouseProfessionalApplication` y, si la tabla histórica está
 * disponible, deja también la fila de compatibilidad en `CommunityWaitlist`
 * con `source: red-holistica-casa` (nunca sobrescribe una invitación existente).
 */
export async function registrarSolicitudCasa(
  db: EcosistemaDb,
  datos: SolicitudCasaInput,
  opciones: { ahora?: Date } = {},
): Promise<ResultadoSolicitudReal> {
  const correo = datos.correo.trim().toLowerCase();
  try {
    const previa = await db.houseProfessionalApplication.findFirst({
      where: { contactEmail: correo, status: "PENDING" },
    });
    if (previa) return { ok: true, estado: "duplicado", id: String(previa.id), compatibleWaitlist: false };

    const creada = await db.houseProfessionalApplication.create({
      data: {
        kind: PERFIL_A_KIND[datos.perfil] ?? "CASA",
        name: datos.nombre,
        city: datos.ciudad,
        stateRegion: datos.estado,
        country: datos.pais,
        timezone: datos.zona,
        description: datos.descripcion,
        contactEmail: correo,
        status: "PENDING",
        source: FUENTE_RESERVA,
      },
    });

    let compatibleWaitlist = false;
    if (db.communityWaitlist?.upsert) {
      try {
        await db.communityWaitlist.upsert({
          where: { email: correo },
          create: {
            email: correo,
            nombre: datos.nombre,
            ciudad: datos.ciudad,
            ciudadNorm: claveHub(datos.ciudad, datos.pais),
            estadoRegion: datos.estado,
            pais: datos.pais,
            zonaHoraria: datos.zona,
            source: FUENTE_ESPERA_CASA,
            note: `[solicitud-holistica] ${datos.perfil} · ${datos.ciudad}`.slice(0, 240),
            consentAt: opciones.ahora ?? new Date(),
          },
          update: {},
        });
        compatibleWaitlist = true;
      } catch (error) {
        console.warn("[holistica] Compatibilidad con CommunityWaitlist omitida:", error);
      }
    }
    return { ok: true, estado: "guardado", id: String(creada.id), compatibleWaitlist };
  } catch (error) {
    console.error("[holistica] No se pudo guardar la solicitud:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos guardar tu propuesta ahora. Inténtalo en unos minutos." };
  }
}

/* ---------------------- ciudades: combinación honesta ---------------------- */

export type CiudadEcosistema = {
  clave: string;
  nombre: string;
  estado: string;
  pais: string;
  zona: string;
  region: Region | "";
  ola: 1 | 2 | 3 | 4;
  status: "FORMING" | "ACTIVE" | "SIN_DATOS";
  /** Cifra real de `CommunityWaitlist`; `undefined` = sin dato (nunca 0 falso). */
  interesadas?: number;
  casas: number;
  experiencias: number;
  fuente: "cityHub" | "waitlist" | "escrita";
  esDemo: boolean;
};

type NodoFila = {
  id?: string; slug?: string; city: string; stateRegion?: string | null; country?: string | null;
  timezone?: string | null; region?: string | null; wave?: number | null; status?: string | null;
};

const regionValida = (valor: string | null | undefined): Region | "" =>
  valor === "mexico" || valor === "latam" || valor === "norteamerica" || valor === "europa" ? valor : "";
const olaValida = (valor: number | null | undefined): 1 | 2 | 3 | 4 =>
  valor === 2 || valor === 3 || valor === 4 ? valor : 1;

/**
 * Combina `CityHub`, casas/experiencias reales y los conteos de la lista de
 * espera. Toda ciudad nueva entra como `FORMING`; solo se publica una cifra
 * cuando viene de `CommunityWaitlist` (`conteos` con clave `ciudad|pais`).
 */
export function combinarCiudades(entrada: {
  nodos?: readonly NodoFila[];
  casas?: readonly { city?: string; country?: string | null; isDemo?: boolean }[];
  experiencias?: readonly { city?: string; country?: string | null; status?: string; isDemo?: boolean }[];
  conteos?: Record<string, number> | null;
  ciudadEscrita?: string | null;
}): CiudadEcosistema[] {
  const { nodos = [], casas = [], experiencias = [], conteos = null, ciudadEscrita = null } = entrada;
  const out = new Map<string, CiudadEcosistema>();

  const publicadas = experiencias.filter((e) => e.status === "PUBLISHED");
  const contar = (ciudad: string, pais = "") => {
    const casasAqui = casas.filter((c) => normalizar(c.city ?? "") === normalizar(ciudad)).length;
    const experienciasAqui = publicadas.filter((e) => normalizar(e.city ?? "") === normalizar(ciudad)).length;
    return { casas: casasAqui, experiencias: experienciasAqui };
  };

  for (const nodo of nodos) {
    const pais = nodo.country ?? "";
    const clave = claveHub(nodo.city, pais);
    const conteo = conteos?.[clave];
    const { casas: nCasas, experiencias: nExp } = contar(nodo.city, pais);
    const activo = nodo.status === "ACTIVE" || nCasas > 0 || nExp > 0;
    out.set(clave, {
      clave,
      nombre: nodo.city,
      estado: nodo.stateRegion ?? "",
      pais,
      zona: nodo.timezone ?? "",
      region: regionValida(nodo.region),
      ola: olaValida(nodo.wave),
      status: activo ? "ACTIVE" : "FORMING",
      ...(conteo != null && conteo > 0 ? { interesadas: conteo } : {}),
      casas: nCasas,
      experiencias: nExp,
      fuente: "cityHub",
      esDemo: [...casas, ...publicadas].some((x) => Boolean(x.isDemo)),
    });
  }

  // Interesadas reales en ciudades que todavía no tienen CityHub: «En formación».
  if (conteos) {
    for (const [clave, total] of Object.entries(conteos)) {
      if (!total || total <= 0 || out.has(clave)) continue;
      const nombre = clave.split("|")[0] || "";
      if (!nombre) continue;
      const pais = clave.split("|")[1] || "";
      const { casas: nCasas, experiencias: nExp } = contar(nombre, pais);
      out.set(clave, {
        clave,
        nombre: nombre.replace(/\b\w/g, (letra) => letra.toUpperCase()),
        estado: "",
        pais,
        zona: "",
        region: "",
        ola: 1,
        status: "FORMING",
        interesadas: total,
        casas: nCasas,
        experiencias: nExp,
        fuente: "waitlist",
        esDemo: false,
      });
    }
  }

  // Ciudad escrita a mano en el buscador: sin datos inventados, siempre FORMING.
  if (ciudadEscrita && ciudadEscrita.trim().length >= 2) {
    const nombre = ciudadEscrita.trim();
    const clave = claveHub(nombre);
    if (!out.has(clave)) {
      const conteo = conteos?.[clave];
      out.set(clave, {
        clave,
        nombre,
        estado: "",
        pais: "",
        zona: "",
        region: "",
        ola: 1,
        status: "FORMING",
        ...(conteo != null && conteo > 0 ? { interesadas: conteo } : {}),
        casas: 0,
        experiencias: 0,
        fuente: "escrita",
        esDemo: false,
      });
    }
  }

  return [...out.values()].sort((a, b) => a.ola - b.ola || a.nombre.localeCompare(b.nombre, "es"));
}

/** Texto honesto del estado de una ciudad: jamás inventa «N interesadas». */
export function estadoCiudad(ciudad: CiudadEcosistema): string {
  if (ciudad.interesadas != null && ciudad.interesadas > 0) {
    return `En formación · ${ciudad.interesadas.toLocaleString("es-MX")} interesadas`;
  }
  return ciudad.status === "ACTIVE" ? "Nodo activo" : "En formación";
}

/* ----------------------------- lecturas públicas --------------------------- */

export type LecturaPublica = {
  disponible: boolean;
  casas: CasaPublica[];
  experiencias: ExperienciaPublica[];
  motivo?: string;
};

/**
 * Lee solo casas `ACTIVE` y experiencias `PUBLISHED`. Si no hay base (o las
 * tablas aún no se aplicaron) devuelve `disponible: false` y listas vacías:
 * la UI cae a las semillas marcadas «Ejemplo / Semilla», nunca a cifras falsas.
 */
export async function leerCatalogoPublico(db: EcosistemaDb | null): Promise<LecturaPublica> {
  if (!db) return { disponible: false, casas: [], experiencias: [], motivo: "sin-base" };
  try {
    const [filasCasas, filasExperiencias, reservas] = await Promise.all([
      db.holisticHouse.findMany({ where: { status: "ACTIVE" }, orderBy: { createdAt: "asc" }, take: 100 }),
      db.holisticExperience.findMany({
        where: { status: "PUBLISHED" },
        orderBy: { startsAt: "asc" },
        take: 100,
        include: { house: { select: { name: true, hostName: true } } },
      }),
      db.experienceReservation.findMany({
        where: { status: { in: ["PENDING", "CONFIRMED"] } },
        select: { experienceId: true, partySize: true, status: true },
      }),
    ]);
    const ocupados = new Map<string, number>();
    for (const reserva of reservas) {
      const id = String(reserva.experienceId);
      const tam = Number(reserva.partySize) || 0;
      if (reserva.status === "PENDING" || reserva.status === "CONFIRMED") {
        ocupados.set(id, (ocupados.get(id) ?? 0) + tam);
      }
    }
    return {
      disponible: true,
      casas: filasCasas.map(aCasaPublica),
      experiencias: filasExperiencias.map((fila) => aExperienciaPublica(fila, ocupados.get(fila.id) ?? 0)),
    };
  } catch (error) {
    console.warn("[holistica] Catálogo no disponible (falta db push o base inaccesible):", error);
    return { disponible: false, casas: [], experiencias: [], motivo: "sin-tablas" };
  }
}

/** Recalcula los cupos reales de todas las experiencias (panel ADMIN). */
export async function recalcularCupos(db: EcosistemaDb): Promise<Array<{ id: string; titulo: string; capacidad: number; tomados: number; cupoRestante: number }>> {
  const [experiencias, reservas] = await Promise.all([
    db.holisticExperience.findMany({ select: { id: true, title: true, capacity: true } }),
    db.experienceReservation.findMany({ where: { status: { in: ["PENDING", "CONFIRMED"] } }, select: { experienceId: true, partySize: true, status: true } }),
  ]);
  return experiencias.map((fila) => {
    const propias = reservas.filter((r) => String(r.experienceId) === String(fila.id));
    const tomados = lugaresDe(propias.map((r) => ({ status: String(r.status), partySize: Number(r.partySize) || 0 })));
    const capacidad = Number((fila as Record<string, unknown>).capacity) || 0;
    return {
      id: String((fila as Record<string, unknown>).id),
      titulo: String((fila as Record<string, unknown>).title ?? ""),
      capacidad,
      tomados,
      cupoRestante: cupoRestante(capacidad, tomados),
    };
  });
}

/* ------------------------------ panel ADMIN -------------------------------- */

export type PanelHolistico = {
  nodos: Array<Record<string, unknown>>;
  casas: CasaPublica[];
  experiencias: ExperienciaPublica[];
  reservas: Array<Record<string, unknown>>;
  solicitudes: Array<Record<string, unknown>>;
  cupos: Array<{ id: string; titulo: string; capacidad: number; tomados: number; cupoRestante: number }>;
  disponible: boolean;
};

export const PANEL_VACIO: PanelHolistico = {
  nodos: [], casas: [], experiencias: [], reservas: [], solicitudes: [], cupos: [], disponible: false,
};

/** Lectura agregada del panel. Cada bloque degrada por separado. */
export async function leerPanel(db: EcosistemaDb | null): Promise<PanelHolistico> {
  if (!db) return PANEL_VACIO;
  const seguro = async <T>(etiqueta: string, leer: () => Promise<T>, vacio: T): Promise<T> => {
    try {
      return await leer();
    } catch (error) {
      console.warn(`[holistica/panel] Sin lectura de ${etiqueta}:`, error);
      return vacio;
    }
  };
  const [nodos, filasCasas, filasExperiencias, reservas, solicitudes, cupos] = await Promise.all([
    seguro("nodos", () => db.cityHub.findMany({ orderBy: { createdAt: "asc" }, take: 200 }), [] as Array<Record<string, unknown>>),
    seguro("casas", () => db.holisticHouse.findMany({ orderBy: { createdAt: "asc" }, take: 200 }), [] as FilaCasa[]),
    seguro("experiencias", () => db.holisticExperience.findMany({ orderBy: { createdAt: "asc" }, take: 200 }), [] as FilaExperiencia[]),
    seguro("reservas", () => db.experienceReservation.findMany({ orderBy: { createdAt: "desc" }, take: 200 }), [] as Array<Record<string, unknown>>),
    seguro("solicitudes", () => db.houseProfessionalApplication.findMany({ orderBy: { createdAt: "desc" }, take: 200 }), [] as Array<Record<string, unknown>>),
    seguro("cupos", () => recalcularCupos(db), [] as PanelHolistico["cupos"]),
  ]);
  const ocupados = new Map<string, number>();
  for (const reserva of reservas) {
    if (reserva.status !== "PENDING" && reserva.status !== "CONFIRMED") continue;
    const id = String(reserva.experienceId);
    ocupados.set(id, (ocupados.get(id) ?? 0) + (Number(reserva.partySize) || 0));
  }
  return {
    nodos,
    casas: filasCasas.map(aCasaPublica),
    experiencias: filasExperiencias.map((fila) => aExperienciaPublica(fila, ocupados.get(fila.id) ?? 0)),
    reservas,
    solicitudes,
    cupos,
    disponible: nodos.length > 0 || filasCasas.length > 0 || filasExperiencias.length > 0 || reservas.length > 0 || solicitudes.length > 0,
  };
}

export type ResultadoAccion =
  | { ok: true; entidad: string; accion: string; dato?: unknown }
  | { ok: false; code: "NO_ENCONTRADO" | "NO_VALIDO" | "ERROR_BD"; error: string; dato?: unknown };

/**
 * Ejecuta una acción ADMIN ya validada por `accionAdminSchema`.
 * Nunca borra filas: «cancelar» y «rechazar» solo cambian estado.
 */
export async function ejecutarAccionAdmin(
  db: EcosistemaDb,
  accion: AccionAdmin,
  principal: { id: string; email: string; role: string },
  opciones: { ahora?: Date } = {},
): Promise<ResultadoAccion> {
  const ahora = opciones.ahora ?? new Date();
  const base = { entidad: accion.entidad, accion: accion.accion };
  try {
    switch (accion.entidad) {
      case "nodo": {
        if (accion.accion === "crear") {
          const d = accion.datos;
          const slug = d.slug || slugDe(`${d.ciudad}-${d.pais}`);
          const dato = await db.cityHub.create({
            data: {
              slug, city: d.ciudad, stateRegion: d.estadoRegion, country: d.pais,
              timezone: d.timezone, region: d.region, wave: d.wave, status: d.status, source: "panel",
            },
          });
          return { ok: true, ...base, dato };
        }
        const { slug: _slug, ...resto } = accion.datos;
        const dato = await db.cityHub.update({ where: { id: accion.id }, data: resto });
        return { ok: true, ...base, dato };
      }
      case "casa": {
        if (accion.accion === "crear") {
          const d = accion.datos;
          const dato = await db.holisticHouse.create({
            data: {
              slug: d.slug || slugDe(`${d.nombre}-${d.ciudad}`), name: d.nombre, kind: d.kind,
              city: d.ciudad, stateRegion: d.estadoRegion, country: d.pais, timezone: d.timezone,
              hostName: d.hostName, description: d.descripcion, capacity: d.capacidad,
              contactEmail: d.contacto, contactPhone: d.telefono || null, status: "PENDING",
              isVerified: d.verificado, isDemo: d.esDemo, practices: d.practicas, needs: d.necesidades,
            },
          });
          return { ok: true, ...base, dato };
        }
        const mapa: Record<string, string> = {
          nombre: "name", kind: "kind", ciudad: "city", estadoRegion: "stateRegion", pais: "country",
          timezone: "timezone", hostName: "hostName", descripcion: "description", capacidad: "capacity",
          contacto: "contactEmail", telefono: "contactPhone", esDemo: "isDemo", practicas: "practices",
          necesidades: "needs", verificado: "isVerified", estado: "status",
        };
        const datos: Record<string, unknown> = {};
        for (const [clave, valor] of Object.entries(accion.datos)) {
          if (valor === undefined) continue;
          datos[mapa[clave] ?? clave] = clave === "telefono" ? valor || null : valor;
        }
        const dato = await db.holisticHouse.update({ where: { id: accion.id }, data: datos });
        return { ok: true, ...base, dato };
      }
      case "experiencia": {
        if (accion.accion === "crear") {
          const d = accion.datos;
          const dato = await db.holisticExperience.create({
            data: {
              slug: d.slug || slugDe(`${d.titulo}-${d.ciudad}`), title: d.titulo,
              ...(d.houseId ? { houseId: d.houseId } : {}),
              kind: d.kind, city: d.ciudad, stateRegion: d.estadoRegion, country: d.pais,
              timezone: d.timezone, startsAt: d.inicio ? new Date(d.inicio) : null,
              endsAt: d.fin ? new Date(d.fin) : null, capacity: d.capacidad,
              priceMXN: d.precioMXN, extraCopaMXN: d.copaMXN, description: d.descripcion,
              includes: d.incluye, status: d.estado, isDemo: d.esDemo,
              practices: d.practicas, needs: d.necesidades,
            },
          });
          return { ok: true, ...base, dato };
        }
        const mapa: Record<string, string> = {
          titulo: "title", houseId: "houseId", kind: "kind", ciudad: "city", estadoRegion: "stateRegion",
          pais: "country", timezone: "timezone", capacidad: "capacity", precioMXN: "priceMXN",
          copaMXN: "extraCopaMXN", descripcion: "description", incluye: "includes",
          estado: "status", esDemo: "isDemo", practicas: "practices", necesidades: "needs",
          inicio: "startsAt", fin: "endsAt",
        };
        const datos: Record<string, unknown> = {};
        for (const [clave, valor] of Object.entries(accion.datos)) {
          if (valor === undefined) continue;
          const destino = mapa[clave] ?? clave;
          datos[destino] = clave === "inicio" || clave === "fin" ? (valor ? new Date(String(valor)) : null) : valor;
        }
        if (datos.startsAt instanceof Date && Number.isNaN(datos.startsAt.getTime())) {
          return { ok: false, code: "NO_VALIDO", error: "La fecha de inicio no es válida." };
        }
        const dato = await db.holisticExperience.update({ where: { id: accion.id }, data: datos });
        return { ok: true, ...base, dato };
      }
      case "reserva": {
        const actual = await db.experienceReservation.findUnique({ where: { id: accion.id } });
        if (!actual) return { ok: false, code: "NO_ENCONTRADO", error: "No encontramos esa reserva." };
        const estado = accion.accion === "confirmar" ? "CONFIRMED" : "CANCELLED";
        /* Idempotente: re-aplicar la misma acción no vuelve a avisar. */
        const yaEnEstado = actual.status === estado;
        const nota = accion.motivo ? ` | ${accion.motivo}`.slice(0, 240) : "";
        const dato = await db.experienceReservation.update({
          where: { id: accion.id },
          data: { status: estado, notes: `${String(actual.notes ?? "")}${nota}`.slice(0, 240) },
        });
        if (!yaEnEstado && typeof actual.customerId === "string" && actual.customerId) {
          /* Import diferido: `notifications` arrastra `community/email` →
             `community/db` → `prisma`, que nunca debe cargar en el import-path. */
          const { crearNotificacionHolistica } = await import("./notifications");
          await crearNotificacionHolistica(db as unknown as NotificacionDb, {
            customerId: actual.customerId,
            email: typeof actual.guestEmail === "string" ? actual.guestEmail : null,
            kind: accion.accion === "confirmar" ? "RESERVATION_CONFIRMED" : "RESERVATION_CANCELLED",
            title: accion.accion === "confirmar" ? "Tu reserva fue confirmada" : "Tu reserva fue cancelada",
            body: `Folio ${actual.folio}. ${accion.motivo ? `Motivo: ${accion.motivo}` : "Consulta los detalles en el hub de la red."}`,
            targetUrl: "/red-holistica#casas",
            idempotencyKey: `holistica:reserva:${actual.id}:${estado}`,
          });
          // PR 6 · Cozy proactivo: al confirmar, dejar el seguimiento listo
          // para la próxima apertura de /mi-cuenta/cozy (con deduplicación).
          if (accion.accion === "confirmar") {
            try {
              const { crearSeguimientoCozy } = await import("./cozy-followup");
              const exp = await db.holisticExperience
                .findUnique({ where: { id: String(actual.experienceId) } })
                .catch(() => null);
              await crearSeguimientoCozy(db as unknown as Parameters<typeof crearSeguimientoCozy>[0], actual.customerId, {
                tipo: "reserva",
                refId: String(actual.id),
                titulo: String((exp as Record<string, unknown> | null)?.title ?? "") || `tu experiencia (folio ${String(actual.folio ?? "—")})`,
                cuando: new Date(),
              });
            } catch {
              /* El seguimiento nunca rompe la confirmación de la reserva. */
            }
          }
        }
        return { ok: true, ...base, dato };
      }
      case "solicitud": {
        const actual = await db.houseProfessionalApplication.findFirst({ where: { id: accion.id } });
        if (!actual) return { ok: false, code: "NO_ENCONTRADO", error: "No encontramos esa solicitud." };
        const estado = accion.accion === "aprobar" ? "APPROVED" : "REJECTED";
        /* Idempotente: re-aplicar la misma acción no vuelve a avisar. */
        const yaEnEstado = actual.status === estado;
        const dato = await db.houseProfessionalApplication.update({
          where: { id: accion.id },
          data: { status: estado, reviewNote: accion.motivo, reviewedBy: principal.id || principal.email, reviewedAt: ahora },
        });
        if (!yaEnEstado && typeof actual.customerId === "string" && actual.customerId) {
          /* Import diferido (misma razón que en «reserva»). */
          const { crearNotificacionHolistica } = await import("./notifications");
          await crearNotificacionHolistica(db as unknown as NotificacionDb, {
            customerId: actual.customerId,
            email: typeof actual.contactEmail === "string" ? actual.contactEmail : null,
            kind: accion.accion === "aprobar" ? "HOUSE_APPLICATION_APPROVED" : "HOUSE_APPLICATION_REJECTED",
            title: accion.accion === "aprobar" ? "Tu solicitud fue aprobada" : "Tu solicitud no fue aprobada",
            body: `${actual.name} · ${accion.motivo || "Revisa los detalles en tu cuenta."}`,
            targetUrl: "/red-holistica#profesionales",
            idempotencyKey: `holistica:solicitud:${actual.id}:${estado}`,
          });
        }
        return { ok: true, ...base, dato };
      }
      case "cupos": {
        const dato = await recalcularCupos(db);
        return { ok: true, ...base, dato };
      }
    }
  } catch (error) {
    const codigo = (error as { code?: string })?.code;
    if (codigo === "P2025" || codigo === "P2003") {
      return { ok: false, code: "NO_ENCONTRADO", error: "El registro ya no existe o apunta a una casa inexistente." };
    }
    if (codigo === "P2002") {
      return { ok: false, code: "NO_VALIDO", error: "Ya existe un registro con ese slug. Cambia el nombre o el identificador." };
    }
    console.error("[holistica/admin] Acción fallida:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos completar la acción. Revisa los datos e inténtalo de nuevo." };
  }
}
