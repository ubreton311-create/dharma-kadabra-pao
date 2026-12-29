/**
 * POST /api/waitlist · lista de espera de la red holística.
 *
 * Público, sin sesión, detrás de `FEATURE_DK_HOLISTIC_LANDING` y sin cobros ni
 * correos: solo escribe el interés en `CommunityWaitlist` (correo único + nota
 * con nombre, ciudad e intención).
 *
 * Honestidad del resultado:
 * - 201 `base-de-datos` → la fila se creó.
 * - 200 `duplicado`     → ese correo ya estaba; no se duplica.
 * - 202 `temporal`      → el entorno no tiene `DATABASE_URL` (vista previa): se
 *                         guarda en memoria del proceso y la interfaz avisa de
 *                         que el registro es temporal.
 * - 503                 → había base configurada y aun así no se pudo guardar:
 *                         error real, sin mensaje de éxito falso.
 */
import { NextResponse } from "next/server";
import { featureEnabled } from "../../../lib/features";
import {
  primeraIncidencia,
  registrarEnLista,
  registroHolisticoSchema,
  type ListaEsperaDb,
} from "../../../lib/holistica/waitlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SIN_CACHE = { "Cache-Control": "no-store" };

/** La base se carga en diferido: sin `DATABASE_URL` la landing sigue en pie. */
async function cargarDb(): Promise<ListaEsperaDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../../../lib/prisma");
    return prisma as unknown as ListaEsperaDb;
  } catch (error) {
    console.error("[red-holistica] Prisma no disponible para la lista de espera:", error);
    return null;
  }
}

export async function POST(request: Request) {
  if (!featureEnabled("FEATURE_DK_HOLISTIC_LANDING")) {
    return NextResponse.json(
      { ok: false, error: "La red holística todavía no está disponible." },
      { status: 404, headers: SIN_CACHE },
    );
  }

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "No pudimos leer el formulario." },
      { status: 400, headers: SIN_CACHE },
    );
  }

  const datos = registroHolisticoSchema.safeParse(cuerpo);
  if (!datos.success) {
    return NextResponse.json(
      { ok: false, error: primeraIncidencia(datos.error) },
      { status: 400, headers: SIN_CACHE },
    );
  }

  // Honeypot relleno: se responde 202 sin guardar nada y sin dar pistas.
  if (datos.data.web.trim() !== "") {
    return NextResponse.json(
      { ok: true, almacenamiento: "descartado" },
      { status: 202, headers: SIN_CACHE },
    );
  }

  // Política: si el entorno nunca tuvo base (`DATABASE_URL` ausente) se admite
  // el registro temporal —así una vista previa sin base no miente ni se rompe—.
  // Si la base está configurada y falla, se responde error: no se tapa una
  // caída real con un «estás en la lista».
  const dbConfigurada = Boolean(process.env.DATABASE_URL);
  const db = await cargarDb();
  const resultado = await registrarEnLista(datos.data, {
    db,
    permitirTemporal: !dbConfigurada,
  });

  if (!resultado.ok) {
    return NextResponse.json(
      { ok: false, error: resultado.error, code: resultado.code },
      { status: 503, headers: SIN_CACHE },
    );
  }

  if (resultado.estado === "temporal") {
    return NextResponse.json(
      { ok: true, almacenamiento: "temporal" },
      { status: 202, headers: SIN_CACHE },
    );
  }

  if (resultado.estado === "duplicado") {
    return NextResponse.json(
      { ok: true, duplicado: true, almacenamiento: "base-de-datos" },
      { status: 200, headers: SIN_CACHE },
    );
  }

  return NextResponse.json(
    { ok: true, duplicado: false, almacenamiento: "base-de-datos" },
    { status: 201, headers: SIN_CACHE },
  );
}
