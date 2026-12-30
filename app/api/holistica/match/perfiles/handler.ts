/**
 * GET /api/holistica/match/perfiles · mazo real del Match Holístico (PR 3).
 *
 * Público: solo perfiles `isDiscoverable`, sin `customerId`, correo ni notas.
 * Si faltan reales se completan con 4 semillas «Ejemplo / Semilla» (código).
 * `intencion` y `ciudad` filtran; los MUTUAL solo aparecen con sesión y solo
 * cuando la otra parte ya declaró el interés recíproco.
 */
import { NextResponse } from "next/server";
import { errorApi, gateHolistica, okApi } from "../../../../../lib/holistica/http";
import { leerMazoMatch } from "../../../../../lib/holistica/match-servidor";
import { sesionMatch } from "../../../../../lib/holistica/match-http";
import { ORDEN_INTENCIONES, type Intencion } from "../../../../../components/red-holistica/landing-data";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const url = new URL(request.url);
  const intencionRaw = url.searchParams.get("intencion") ?? "amor";
  if (!(ORDEN_INTENCIONES as string[]).includes(intencionRaw)) {
    return errorApi(400, "Esa intención no existe.", "VALIDACION");
  }
  try {
    const mazo = await leerMazoMatch({
      intencion: intencionRaw as Intencion,
      ciudad: (url.searchParams.get("ciudad") ?? "").slice(0, 80),
      customerId: await sesionMatch(),
    });
    return okApi({
      ok: true,
      datosReales: mazo.datosReales,
      perfiles: mazo.perfiles,
      ciudades: mazo.ciudades,
      perfilPropio: mazo.perfilPropio,
      mutuos: mazo.mutuos,
      metricas: mazo.metricas,
      aviso: mazo.datosReales
        ? "Perfiles reales con visibilidad autorizada. Las semillas se etiquetan «Ejemplo / Semilla»."
        : "Aún no hay perfiles publicados: estás viendo ejemplos declarados como semilla.",
    });
  } catch (error) {
    console.error("[holistica/match/perfiles]", error);
    return NextResponse.json({ ok: false, error: "No pudimos leer el mazo." }, { status: 503 });
  }
}
