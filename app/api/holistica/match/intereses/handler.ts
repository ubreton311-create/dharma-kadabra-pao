/**
 * GET|POST /api/holistica/match/intereses · consentimiento recíproco (PR 3).
 *
 * Requiere sesión. «Me interesa» / «Intención especial» guarda PENDING privado;
 * solo si la otra persona ya se interesó por la misma intención pasa a MUTUAL.
 * «Pasar» guarda DECLINED para no repetir el perfil. Nunca se devuelven
 * intereses de terceras personas.
 */
import { errorApi, gateHolistica, leerCuerpo, okApi } from "../../../../../lib/holistica/http";
import { SIN_SESION, sesionMatch } from "../../../../../lib/holistica/match-http";
import { cargarDbMatch, leerMazoMatch, registrarMiInteres } from "../../../../../lib/holistica/match-servidor";
import { interesSchema, listarMisIntereses, primeraIncidenciaMatch } from "../../../../../lib/holistica/match";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HTTP_ERROR: Record<string, number> = {
  NO_DISPONIBLE: 409,
  PROPIO: 400,
  ERROR_BD: 503,
};

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const filas = await listarMisIntereses(await cargarDbMatch(), customerId);
  return okApi({
    ok: true,
    intereses: filas.map((fila) => ({
      id: fila.id,
      toProfileId: fila.toProfileId,
      intention: fila.intention,
      status: fila.status,
      propio: fila.fromCustomerId === customerId,
    })),
    mutuos: (await leerMazoMatch({ customerId })).mutuos,
  });
}

export async function POST(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;
  const datos = interesSchema.safeParse(await leerCuerpo(request));
  if (!datos.success) return errorApi(400, primeraIncidenciaMatch(datos.error), "VALIDACION");
  /* Las semillas de código no tienen clienta detrás: no se persiste interés. */
  if (datos.data.toProfileId.startsWith("semilla-")) {
    return okApi({
      ok: true,
      estado: datos.data.accion === "pasar" ? "DECLINED" : "DEMO",
      mensaje: "Este perfil es un Ejemplo / Semilla: no representa a una persona real y no guardamos intenciones sobre él.",
    }, 202);
  }
  const customerId = await sesionMatch();
  if (!customerId) return SIN_SESION();
  const resultado = await registrarMiInteres(customerId, datos.data);
  if (!resultado.ok) return errorApi(HTTP_ERROR[resultado.code] ?? 503, resultado.error, resultado.code);
  return okApi({
    ok: true,
    id: resultado.id,
    estado: resultado.estado,
    perfil: resultado.perfil,
    mensaje:
      resultado.estado === "MUTUAL"
        ? "Match consciente: ambas personas declararon la misma intención."
        : resultado.estado === "DECLINED"
          ? "Guardado como «Pasar»: no volverá a aparecer en tu mazo."
          : "Tu intención quedó guardada en privado. Solo se revela si es recíproca.",
  }, 201);
}
