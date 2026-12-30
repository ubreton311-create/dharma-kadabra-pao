/**
 * POST /api/holistica/solicitudes · intenciones del ecosistema (PR 1).
 *
 * Público, sin cobros y detrás de `FEATURE_DK_HOLISTIC_LANDING`. Escribe en la
 * tabla existente `CommunityWaitlist` con `source` diferenciado; sin
 * `DATABASE_URL` admite registro temporal de vista previa y lo declara (202),
 * igual que `/api/waitlist`. El honeypot `web` se descarta sin guardar.
 */
import { NextResponse } from "next/server";
import { featureEnabled } from "../../../../lib/features";
import {
  registrarSolicitud,
  solicitudSchema,
  type SolicitudDb,
} from "../../../../lib/holistica/solicitudes";
import { primeraIncidencia } from "../../../../lib/holistica/waitlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SIN_CACHE = { "Cache-Control": "no-store" };

async function cargarDb(): Promise<SolicitudDb | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { prisma } = await import("../../../../lib/prisma");
    return prisma as unknown as SolicitudDb;
  } catch (error) {
    console.error("[red-holistica] Prisma no disponible para solicitudes:", error);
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

  const datos = solicitudSchema.safeParse(cuerpo);
  if (!datos.success) {
    return NextResponse.json(
      { ok: false, error: primeraIncidencia(datos.error) },
      { status: 400, headers: SIN_CACHE },
    );
  }

  if (datos.data.web.trim() !== "") {
    return NextResponse.json({ ok: true, almacenamiento: "descartado" }, { status: 202, headers: SIN_CACHE });
  }

  const dbConfigurada = Boolean(process.env.DATABASE_URL);
  const db = await cargarDb();
  const resultado = await registrarSolicitud(datos.data, {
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
      { ok: true, almacenamiento: "temporal", estado: "temporal" },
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
