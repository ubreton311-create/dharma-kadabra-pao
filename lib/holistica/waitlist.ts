/**
 * Lista de espera de la red holística · lógica compartida.
 *
 * Objetivo: **registrar el interés**, no cobrar ni escribir correos.
 * Fase lógica PR A: la fila vive en `CommunityWaitlist` con la ubicación ya
 * normalizada en columnas propias (`ciudadNorm`, estado, país, zona,
 * intención, `consentAt`, `source`) y conserva la `note` histórica
 * `[red-holistica] nombre · ciudad · intención…` por compatibilidad.
 * El registro es un upsert amable: correo repetido actualiza sus datos y se
 * declara `duplicado`, nunca se duplica la fila. Si el despliegue llega antes
 * que `prisma db push` (error P2022: columna ausente), se cae al formato
 * histórico de solo-nota en vez de fallar el registro.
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
    .min(2, "Elige tu ciudad.")
    .max(80, "La ciudad no puede pasar de 80 caracteres."),
  /** Estado/región, país y zona horaria: opcionales, viajan solo a la nota. */
  estado: z.string().trim().max(60, "El estado no puede pasar de 60 caracteres.").optional().default(""),
  pais: z.string().trim().max(60, "El país no puede pasar de 60 caracteres.").optional().default(""),
  zona: z.string().trim().max(48, "La zona horaria no puede pasar de 48 caracteres.").optional().default(""),
  intencion: z.enum(INTENCIONES_HOLISTICAS),
  /** Consentimiento LFPDPPP marcado en el formulario. Opcional por compatibilidad
   *  con clientes anteriores; la UI actual solo envía tras marcar la casilla. */
  consentimiento: z.boolean().optional().default(false),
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
  ciudad?: string | null;
  ciudadNorm?: string | null;
  pais?: string | null;
};

/** Datos de ubicación normalizados que se guardan en columnas (PR A). */
export type DatosUbicacionFila = {
  nombre: string;
  ciudad: string;
  ciudadNorm: string;
  estadoRegion: string;
  pais: string;
  zonaHoraria: string;
  intencion: IntencionHolistica;
  source: typeof ORIGEN_HOLISTICO;
  note: string;
  consentAt?: Date;
};

/** Base estructural: encaja `PrismaClient` y también un doble de test. */
export interface ListaEsperaDb {
  communityWaitlist: {
    create(args: { data: { email: string; note: string } }): Promise<FilaEspera>;
    findUnique(args: { where: { email: string } }): Promise<FilaEspera | null>;
    upsert?(args: {
      where: { email: string };
      create: { email: string } & DatosUbicacionFila;
      update: Partial<DatosUbicacionFila>;
    }): Promise<FilaEspera>;
    update?(args: { where: { email: string }; data: Partial<DatosUbicacionFila> }): Promise<FilaEspera>;
    groupBy?(args: {
      by: string[];
      where?: Record<string, unknown>;
      _count?: { _all: boolean };
    }): Promise<Array<Record<string, unknown> & { _count?: { _all?: number } }>>;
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
  consentimiento: boolean;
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
    estadoRegion: registro.estado?.trim() ?? "",
    pais: registro.pais?.trim() ?? "",
    zonaHoraria: registro.zona?.trim() ?? "",
    intencion: registro.intencion,
    consentimiento: Boolean(registro.consentimiento),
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
    const datos = datosUbicacionDe(registro);
    const yaExiste = async () => {
      try {
        return Boolean(await db.communityWaitlist.findUnique({ where: { email: correo } }));
      } catch {
        return false;
      }
    };

    try {
      // Camino real (PR A): upsert por correo. Si ya estaba, actualiza la
      // ubicación declarada y se responde `duplicado` (mensaje amable, sin
      // duplicar la fila ni perder lo ya registrado).
      if (typeof db.communityWaitlist.upsert === "function") {
        const previa = await db.communityWaitlist.findUnique({ where: { email: correo } }).catch(() => null);
        const { consentAt, ...resto } = datos;
        await db.communityWaitlist.upsert({
          where: { email: correo },
          create: { email: correo, ...datos },
          update: { ...resto, ...(consentAt ? { consentAt } : {}) },
        });
        return { ok: true, estado: previa ? "duplicado" : "guardado" };
      }
      // Dobles de test y clientes mínimos: create + update ante duplicado.
      await db.communityWaitlist.create({ data: { email: correo, ...datos } });
      return { ok: true, estado: "guardado" };
    } catch (error) {
      if (esDuplicado(error)) {
        // Correo repetido: se refrescan los datos de ubicación cuando se puede.
        try {
          if (typeof db.communityWaitlist.update === "function") {
            const { consentAt, ...resto } = datosUbicacionDe(registro);
            await db.communityWaitlist.update({
              where: { email: correo },
              data: { ...resto, ...(consentAt ? { consentAt } : {}) },
            });
          }
        } catch {
          /* el duplicado amable no se vuelve error por el refresco */
        }
        return { ok: true, estado: "duplicado" };
      }
      if (esErrorSinColumnas(error)) {
        // Despliegue antes que `db push`: se conserva el registro con el
        // formato histórico (solo nota) en lugar de perderlo.
        try {
          await db.communityWaitlist.create({ data: { email: correo, note: nota } });
          return { ok: true, estado: "guardado" };
        } catch (errorLegado) {
          if (esDuplicado(errorLegado)) return { ok: true, estado: "duplicado" };
          console.error("[red-holistica] No se pudo guardar el registro (legado):", errorLegado);
        }
      } else if (await yaExiste()) {
        // Si la fila ya existía pero la base respondió de otra forma rara,
        // comprobamos antes de rendirnos: mejor «ya estabas» que un error falso.
        return { ok: true, estado: "duplicado" };
      } else {
        console.error("[red-holistica] No se pudo guardar el registro:", error);
      }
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

/* ----------------------- normalización y conteos (PR A) -------------------- */

/** Minúsculas sin acentos ni espacios de sobra: la clave de agrupación. */
export function normalizarParaClave(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Clave estable de ciudad: `ciudad|país` sin acentos (país puede ir vacío). */
export function claveCiudad(ciudad: string, pais?: string | null): string {
  return `${normalizarParaClave(ciudad)}|${normalizarParaClave(pais ?? "")}`;
}

/** Datos en columna de un registro, listos para `create`/`update`. */
export function datosUbicacionDe(registro: RegistroHolistico): DatosUbicacionFila {
  const datos: DatosUbicacionFila = {
    nombre: registro.nombre,
    ciudad: registro.ciudad.trim(),
    ciudadNorm: claveCiudad(registro.ciudad, registro.pais),
    estadoRegion: registro.estado?.trim() ?? "",
    pais: registro.pais?.trim() ?? "",
    zonaHoraria: registro.zona?.trim() ?? "",
    intencion: registro.intencion,
    source: ORIGEN_HOLISTICO,
    note: notaDeRegistro(registro),
  };
  if (registro.consentimiento) datos.consentAt = new Date();
  return datos;
}

/**
 * Parsea la nota histórica `[red-holistica] nombre · ciudad[, estado] [· país]
 * [· zona] · intención` para rellenar las columnas nuevas (backfill).
 * Devuelve `null` si la nota no es de esta lista o no trae ciudad utilizable.
 */
export function parsearNotaHolistico(nota: string): {
  nombre: string;
  ciudad: string;
  estadoRegion: string;
  pais: string;
  zonaHoraria: string;
  intencion: IntencionHolistica | "";
} | null {
  const prefijo = `[${ORIGEN_HOLISTICO}] `;
  if (!nota.startsWith(prefijo)) return null;
  const partes = nota.slice(prefijo.length).split(" · ").map((parte) => parte.trim()).filter(Boolean);
  if (partes.length < 3) return null;

  const nombre = partes[0];
  const ultima = partes[partes.length - 1];
  const intencion = (INTENCIONES_HOLISTICAS as readonly string[]).includes(ultima)
    ? (ultima as IntencionHolistica)
    : "";
  const medio = intencion ? partes.slice(1, -1) : partes.slice(1);
  if (medio.length === 0) return null;

  // Zona IANA al final del medio: «America/Tijuana», «Europe/Madrid»…
  let zonaHoraria = "";
  const posibleZona = medio[medio.length - 1];
  if (medio.length > 1 && /^[A-Za-z_]+\/[A-Za-z0-9_+\-/]+$/.test(posibleZona)) {
    zonaHoraria = medio.pop() as string;
  }
  // País: el segmento restante tras el lugar cuando hay más de uno.
  let pais = "";
  if (medio.length > 1) pais = medio.pop() as string;

  const lugar = medio[0] ?? "";
  const [ciudad, ...restoEstado] = lugar.split(",").map((parte) => parte.trim()).filter(Boolean);
  if (!ciudad) return null;
  return {
    nombre,
    ciudad,
    estadoRegion: restoEstado.join(", "),
    pais,
    zonaHoraria,
    intencion,
  };
}

/** Conteo real de interesadas por ciudad (clave normalizada). */
export type ConteoCiudad = {
  ciudadNorm: string;
  ciudad: string;
  pais: string;
  total: number;
};

/**
 * Lee los conteos reales de la lista holística. Devuelve `null` si no hay
 * lectura posible (sin base, sin `db push` todavía, o sin `groupBy`): la
 * interfaz debe mostrar entonces «En formación / —», nunca una cifra.
 */
export async function contarInteresadasPorCiudad(
  db: ListaEsperaDb | null,
): Promise<ConteoCiudad[] | null> {
  if (!db?.communityWaitlist?.groupBy) return null;
  try {
    const filas = await db.communityWaitlist.groupBy({
      by: ["ciudadNorm", "ciudad", "pais"],
      where: { source: ORIGEN_HOLISTICO, ciudadNorm: { not: null } },
      _count: { _all: true },
    });
    return filas
      .map((fila) => ({
        ciudadNorm: String(fila.ciudadNorm ?? ""),
        ciudad: String(fila.ciudad ?? ""),
        pais: String(fila.pais ?? ""),
        total: Number(fila._count?._all ?? 0),
      }))
      .filter((conteo) => conteo.ciudadNorm !== "" && conteo.total > 0)
      .sort((a, b) => b.total - a.total);
  } catch (error) {
    console.warn("[red-holistica] Sin lectura de conteos de lista de espera:", error);
    return null;
  }
}

/**
 * Total real para una ciudad escrita por la visitante. Busca primero la clave
 * completa `ciudad|país` y luego la ciudad sola (cuando no escribió país).
 * `undefined` = sin lectura para esa ciudad (no es un cero disfrazado).
 */
export function conteoParaCiudad(
  conteos: readonly ConteoCiudad[] | null | undefined,
  ciudad: string,
  pais?: string | null,
): number | undefined {
  if (!conteos) return undefined;
  const completa = claveCiudad(ciudad, pais);
  const porCompleta = conteos.find((conteo) => conteo.ciudadNorm === completa);
  if (porCompleta) return porCompleta.total;
  if (pais) return undefined;
  const porCiudad = conteos.filter(
    (conteo) => conteo.ciudadNorm.split("|")[0] === normalizarParaClave(ciudad),
  );
  return porCiudad.length === 1 ? porCiudad[0].total : undefined;
}

function esErrorSinColumnas(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const codigo = (error as { code?: unknown }).code;
  return codigo === "P2022" || codigo === "P2021" || codigo === "P2025";
}
