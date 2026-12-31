/**
 * Match holístico real · PR 3 (núcleo puro, comprobable sin Postgres).
 *
 * - `HolisticMatchProfile` es opt-in (`isDiscoverable` nace apagado) y su DTO
 *   público NUNCA incluye correo, teléfono ni `customerId` ajeno.
 * - `MatchInterest` guarda el interés privado; solo pasa a `MUTUAL` cuando la
 *   otra persona ya se interesó por la misma intención. `DECLINED` es «Pasar»
 *   y excluye el perfil del mazo. `@@unique` evita duplicados.
 * - El mazo mezcla perfiles reales descubribles y, si faltan, completa con las
 *   semillas `isDemo` («Ejemplo / Semilla»), nunca presentadas como reales.
 *
 * `MatchDb` es estructural: encaja `PrismaClient` y un doble de pruebas.
 */
import { z } from "zod";
import { ORDEN_INTENCIONES, normalizar, type Intencion, type NivelCompat } from "../../components/red-holistica/landing-data";

export const INTENCION_MATCH = ORDEN_INTENCIONES;
export const ESTADOS_INTERES = ["PENDING", "MUTUAL", "DECLINED", "BLOCKED"] as const;

export type Compat = { valores: NivelCompat; practicas: NivelCompat; ciudad: NivelCompat; ritmo: NivelCompat };

/** Tarjeta pública del mazo; `customerId` ajeno nunca sale al cliente. */
export type PerfilMatch = {
  id: string;
  displayName: string;
  ageRange: string | null;
  city: string;
  stateRegion: string;
  country: string;
  timezone: string;
  intentions: Intencion[];
  practices: string[];
  lifeMoment: string;
  frase: string;
  isDemo: boolean;
  showCity: boolean;
  /** Solo en semillas: compatibilidad ilustrativa, declarada como ejemplo. */
  compat?: Compat;
  /** Semillas: el «match consciente» declarado de la demo. */
  mutuo?: boolean;
};

type FilaPerfil = Record<string, unknown> & {
  id: string;
  customerId: string;
  displayName: string;
  ageRange?: string | null;
  city: string;
  stateRegion?: string | null;
  country?: string | null;
  timezone?: string | null;
  intentions?: string[] | null;
  practices?: string[] | null;
  lifeMoment?: string | null;
  frase?: string | null;
  isDiscoverable: boolean;
  showCity: boolean;
  isDemo: boolean;
};

const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.filter((x): x is string => typeof x === "string") : []);
const intencionesDe = (valor: unknown): Intencion[] =>
  lista(valor).filter((x): x is Intencion => (ORDEN_INTENCIONES as readonly string[]).includes(x));

export function aPerfilMatch(fila: FilaPerfil): PerfilMatch {
  const mostrar = Boolean(fila.showCity);
  return {
    id: fila.id,
    displayName: fila.displayName,
    ageRange: fila.ageRange ?? null,
    city: mostrar ? fila.city : "",
    stateRegion: mostrar ? fila.stateRegion ?? "" : "",
    country: mostrar ? fila.country ?? "" : "",
    timezone: fila.timezone ?? "",
    intentions: intencionesDe(fila.intentions),
    practices: lista(fila.practices),
    lifeMoment: fila.lifeMoment ?? "",
    frase: fila.frase ?? "",
    isDemo: Boolean(fila.isDemo),
    showCity: mostrar,
  };
}

/* ------------------------------- validación ------------------------------- */

const zonaIana = z.string().trim().max(64).refine(
  (valor) => {
    if (valor === "") return true;
    if (!/^[A-Za-z_]+\/[A-Za-z0-9_+\-/]+$/.test(valor)) return false;
    try {
      new Intl.DateTimeFormat("es-MX", { timeZone: valor });
      return true;
    } catch {
      return false;
    }
  },
  "Usa una zona IANA válida (p. ej. America/Tijuana).",
);

export const perfilHolisticoSchema = z.object({
  displayName: z.string().trim().min(2, "Escribe cómo quieres que te nombremos.").max(60),
  ageRange: z.string().trim().max(20).optional().default(""),
  city: z.string().trim().min(2, "Escribe tu ciudad.").max(80),
  stateRegion: z.string().trim().max(60).optional().default(""),
  country: z.string().trim().max(60).optional().default("México"),
  timezone: zonaIana.optional().default(""),
  intentions: z.array(z.enum(ORDEN_INTENCIONES)).min(1, "Elige al menos una intención.").max(4),
  practices: z.array(z.string().trim().max(40)).max(12).optional().default([]),
  lifeMoment: z.string().trim().max(120).optional().default(""),
  frase: z.string().trim().max(200).optional().default(""),
  /** Opt-in explícito: nadie aparece en el mazo sin marcarlo. */
  isDiscoverable: z.boolean().default(false),
  showCity: z.boolean().default(true),
});
export type PerfilHolisticoInput = z.infer<typeof perfilHolisticoSchema>;

export const interesSchema = z.object({
  toProfileId: z.string().trim().min(2, "Falta el perfil.").max(80),
  intention: z.enum(ORDEN_INTENCIONES),
  accion: z.enum(["interes", "pasar"]).default("interes"),
  /** «Intención especial»: nota privada corta, nunca pública. */
  nota: z.string().trim().max(140).optional().default(""),
});
export type InteresInput = z.infer<typeof interesSchema>;

export function primeraIncidenciaMatch(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisa los datos del formulario.";
}

/* --------------------------- composición del mazo -------------------------- */

/**
 * Perfiles reales primero; si hay menos de `minimo`, se completan con semillas.
 * Se excluyen los `DECLINED`/`BLOCKED` y se filtra por intención y ciudad.
 */
export function combinarMazo(
  reales: readonly PerfilMatch[],
  semillas: readonly PerfilMatch[],
  opciones: { intencion: Intencion; ciudad?: string; excluidos?: readonly string[]; minimo?: number } = { intencion: "amor" },
): PerfilMatch[] {
  const { intencion, ciudad = "", excluidos = [], minimo = 4 } = opciones;
  const ciudadNorm = ciudad ? normalizar(ciudad) : "";
  const fuera = new Set(excluidos);
  const sirve = (p: PerfilMatch) =>
    !fuera.has(p.id) &&
    p.intentions.includes(intencion) &&
    (!ciudadNorm || normalizar(p.city) === ciudadNorm);

  const base = reales.filter((p) => !p.isDemo && sirve(p));
  const demos = semillas.filter((p) => p.isDemo && sirve(p));
  const salida = [...base];
  for (const semilla of demos) {
    if (salida.length >= minimo) break;
    salida.push(semilla);
  }
  return salida;
}

/* ------------------------------ base estructural --------------------------- */

type FilaInteres = Record<string, unknown> & {
  id: string;
  fromCustomerId: string;
  toProfileId: string;
  toCustomerId: string;
  intention: string;
  status: string;
  note?: string | null;
};

type TxMatch = {
  holisticMatchProfile: {
    findUnique(args: { where: { id: string } }): Promise<FilaPerfil | null>;
  };
  matchInterest: {
    findFirst(args?: Record<string, unknown>): Promise<FilaInteres | null>;
    create(args: { data: Record<string, unknown> }): Promise<FilaInteres>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<FilaInteres>;
  };
};

export interface MatchDb extends TxMatch {
  $transaction<T>(operacion: (tx: TxMatch) => Promise<T>, opciones?: { isolationLevel?: "Serializable" }): Promise<T>;
  holisticMatchProfile: TxMatch["holisticMatchProfile"] & {
    findMany(args?: Record<string, unknown>): Promise<FilaPerfil[]>;
    findFirst?(args?: Record<string, unknown>): Promise<FilaPerfil | null>;
    upsert(args: Record<string, unknown>): Promise<FilaPerfil>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<FilaPerfil>;
  };
  matchInterest: TxMatch["matchInterest"] & {
    findMany(args?: Record<string, unknown>): Promise<FilaInteres[]>;
    updateMany?(args: Record<string, unknown>): Promise<{ count: number }>;
    count?(args?: Record<string, unknown>): Promise<number>;
  };
}

export type ResultadoInteres =
  | {
      ok: true;
      estado: "PENDING" | "MUTUAL" | "DECLINED";
      perfil: PerfilMatch;
      id: string;
      /** `true` solo si esta llamada transicionó el interés a MUTUAL (nunca en reintentos). */
      recienMutuo?: boolean;
    }
  | { ok: false; code: "NO_DISPONIBLE" | "PROPIO" | "ERROR_BD"; error: string };

/**
 * Registra interés/pasar en transacción serializable y detecta reciprocidad.
 * El interés ajeno solo se revela cuando ambas partes lo declararon (MUTUAL).
 */
export async function registrarInteres(
  db: MatchDb,
  fromCustomerId: string,
  datos: InteresInput,
  opciones: { ahora?: Date } = {},
): Promise<ResultadoInteres> {
  try {
    return await db.$transaction(async (tx) => {
      const destino = await tx.holisticMatchProfile.findUnique({ where: { id: datos.toProfileId } });
      if (!destino || !destino.isDiscoverable) {
        return { ok: false, code: "NO_DISPONIBLE", error: "Ese perfil ya no está disponible." } as ResultadoInteres;
      }
      if (destino.customerId === fromCustomerId) {
        return { ok: false, code: "PROPIO", error: "No puedes marcar interés en tu propio perfil." } as ResultadoInteres;
      }
      const perfil = aPerfilMatch(destino);
      const toCustomerId = destino.customerId;
      const estadoObjetivo = datos.accion === "pasar" ? "DECLINED" : null;

      const existente = await tx.matchInterest.findFirst({
        where: { fromCustomerId, toProfileId: datos.toProfileId, intention: datos.intention },
      });

      if (estadoObjetivo === "DECLINED") {
        const fila = existente
          ? await tx.matchInterest.update({ where: { id: existente.id }, data: { status: "DECLINED" } })
          : await tx.matchInterest.create({
              data: {
                fromCustomerId, toProfileId: datos.toProfileId, toCustomerId,
                intention: datos.intention, status: "DECLINED", note: "",
              },
            });
        return { ok: true, estado: "DECLINED", perfil, id: fila.id } as ResultadoInteres;
      }

      const reciproco = await tx.matchInterest.findFirst({
        where: {
          fromCustomerId: toCustomerId,
          toCustomerId: fromCustomerId,
          intention: datos.intention,
          status: { in: ["PENDING", "MUTUAL"] },
        },
      });

      const estado = reciproco ? "MUTUAL" : "PENDING";
      /* La transición a MUTUAL ocurre una sola vez por dirección: reintentar
         (doble clic, reenvío) no vuelve a avisar a nadie. */
      const recienMutuo = estado === "MUTUAL" && existente?.status !== "MUTUAL";
      let fila: FilaInteres;
      if (existente && existente.status !== "BLOCKED") {
        fila = await tx.matchInterest.update({
          where: { id: existente.id },
          data: { status: estado, note: datos.nota || existente.note || "" },
        });
      } else if (existente && existente.status === "BLOCKED") {
        return { ok: false, code: "NO_DISPONIBLE", error: "Esta conexión está bloqueada." } as ResultadoInteres;
      } else {
        fila = await tx.matchInterest.create({
          data: {
            fromCustomerId, toProfileId: datos.toProfileId, toCustomerId,
            intention: datos.intention, status: estado, note: datos.nota,
          },
        });
      }
      if (reciproco && reciproco.status !== "MUTUAL") {
        await tx.matchInterest.update({ where: { id: reciproco.id }, data: { status: "MUTUAL" } });
      }
      return { ok: true, estado, perfil, id: fila.id, recienMutuo } as ResultadoInteres;
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    console.error("[holistica/match] No se pudo registrar el interés:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos guardar tu intención. Inténtalo en unos minutos." };
  }
}

/* ----------------------------- perfil propio ------------------------------ */

export type ResultadoPerfil =
  | { ok: true; perfil: PerfilMatch; creado: boolean }
  | { ok: false; code: "ERROR_BD"; error: string };

/** Crea/edita el perfil de la clienta autenticada. `isDemo` nunca lo pone el cliente. */
export async function guardarPerfilHolistico(
  db: MatchDb | null,
  customerId: string,
  datos: PerfilHolisticoInput,
): Promise<ResultadoPerfil> {
  if (!db) return { ok: false, code: "ERROR_BD", error: "El perfil real aún no está disponible; vuelve en unos minutos." };
  const valores = {
    displayName: datos.displayName,
    ageRange: datos.ageRange || null,
    city: datos.city,
    stateRegion: datos.stateRegion,
    country: datos.country,
    timezone: datos.timezone,
    intentions: datos.intentions,
    practices: datos.practices,
    lifeMoment: datos.lifeMoment,
    frase: datos.frase,
    isDiscoverable: datos.isDiscoverable,
    showCity: datos.showCity,
  };
  try {
    const previo = await db.holisticMatchProfile.findFirst?.({ where: { customerId } });
    const fila = await db.holisticMatchProfile.upsert({
      where: { customerId },
      create: { customerId, ...valores, isDemo: false },
      update: { ...valores, isDemo: false },
    });
    return { ok: true, perfil: aPerfilMatch(fila), creado: !previo };
  } catch (error) {
    console.error("[holistica/match] No se pudo guardar el perfil:", error);
    return { ok: false, code: "ERROR_BD", error: "No pudimos guardar tu perfil. Inténtalo en unos minutos." };
  }
}

export async function perfilPropio(db: MatchDb | null, customerId: string): Promise<PerfilMatch | null> {
  if (!db) return null;
  try {
    const fila = await db.holisticMatchProfile.findFirst?.({ where: { customerId } });
    return fila ? aPerfilMatch(fila) : null;
  } catch {
    return null;
  }
}

/** Solo perfiles descubribles; los datos privados no salen del DTO. */
export async function listarPerfilesPublicos(db: MatchDb | null): Promise<PerfilMatch[]> {
  if (!db) return [];
  try {
    const filas = await db.holisticMatchProfile.findMany({ where: { isDiscoverable: true }, take: 200 });
    return filas.map(aPerfilMatch);
  } catch (error) {
    console.warn("[holistica/match] Sin lectura de perfiles:", error);
    return [];
  }
}

/** Intereses propios (emitidos o recibidos); ajenos nunca se listan. */
export async function listarMisIntereses(db: MatchDb | null, customerId: string): Promise<FilaInteres[]> {
  if (!db) return [];
  try {
    return await db.matchInterest.findMany({
      where: { OR: [{ fromCustomerId: customerId }, { toCustomerId: customerId }] },
      take: 200,
    });
  } catch {
    return [];
  }
}

/** Un MUTUAL solo se entrega a una de las dos personas; sin datos de contacto. */
export type MutuoMatch = {
  perfilId: string;
  displayName: string;
  ciudad: string;
  intention: string;
  destino: string;
};

/**
 * Lista los MUTUAL de una clienta resolviendo el perfil de la OTRA parte.
 * Nunca selecciona correo, teléfono ni notas privadas ajenas.
 */
export async function listarMutuos(db: MatchDb | null, customerId: string): Promise<MutuoMatch[]> {
  if (!db) return [];
  try {
    const filas = (await db.matchInterest.findMany({ where: { status: "MUTUAL" }, take: 500 }))
      .filter((f) => f.fromCustomerId === customerId || f.toCustomerId === customerId);
    if (filas.length === 0) return [];
    const otros = [...new Set(filas.map((f) => (f.fromCustomerId === customerId ? f.toCustomerId : f.fromCustomerId)))];
    const perfiles = await db.holisticMatchProfile.findMany({ where: { customerId: { in: otros } }, take: 500 });
    const porCliente = new Map(perfiles.map((p) => [p.customerId, aPerfilMatch(p)]));
    const idPorCliente = new Map(perfiles.map((p) => [p.customerId, p.id]));
    return filas.map((fila) => {
      const otroId = fila.fromCustomerId === customerId ? fila.toCustomerId : fila.fromCustomerId;
      const otro = porCliente.get(otroId);
      const ciudad = otro?.showCity ? otro.city : "";
      return {
        perfilId: idPorCliente.get(otroId) ?? "",
        displayName: otro?.displayName ?? "Persona de la red",
        ciudad,
        intention: fila.intention,
        destino: ciudad ? `/red-holistica?ciudad=${encodeURIComponent(ciudad)}#casas` : "/red-holistica#cozy",
      };
    });
  } catch (error) {
    console.warn("[holistica/match] Sin lectura de mutuales:", error);
    return [];
  }
}

export type MetricaMatch = {
  mutuos: number;
  porIntencion: Array<{ intention: string; total: number }>;
  porCiudad: Array<{ city: string; total: number }>;
};

/** Métricas reales de MUTUAL por intención y ciudad (sin cifras inventadas). */
export async function metricasMatch(db: MatchDb | null): Promise<MetricaMatch | null> {
  if (!db) return null;
  try {
    const filas = await db.matchInterest.findMany({ where: { status: "MUTUAL" }, take: 1000 });
    const porIntencion = new Map<string, number>();
    const perfiles = await db.holisticMatchProfile.findMany({ take: 1000 }).catch(() => [] as FilaPerfil[]);
    const ciudadDe = new Map(perfiles.map((p) => [p.customerId, p.city]));
    const porCiudad = new Map<string, number>();
    for (const fila of filas) {
      porIntencion.set(fila.intention, (porIntencion.get(fila.intention) ?? 0) + 1);
      const ciudad = ciudadDe.get(fila.fromCustomerId) || "Sin ciudad";
      porCiudad.set(ciudad, (porCiudad.get(ciudad) ?? 0) + 1);
    }
    const orden = (a: { total: number }, b: { total: number }) => b.total - a.total;
    return {
      mutuos: filas.length,
      porIntencion: [...porIntencion].map(([intention, total]) => ({ intention, total })).sort(orden),
      porCiudad: [...porCiudad].map(([city, total]) => ({ city, total })).sort(orden),
    };
  } catch (error) {
    console.warn("[holistica/match] Sin lectura de métricas:", error);
    return null;
  }
}
