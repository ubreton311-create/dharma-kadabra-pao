/**
 * POST /api/holistica/reservas · reserva manual SIN cobro (ni Stripe live).
 *
 * Pública: funciona como invitada y, si hay sesión de clienta, se guarda
 * `customerId`. El cupo se valida DENTRO de `$transaction` (`crearReserva`):
 * 409 cuando no quedan lugares, 404 si no existe, 400 si pidió copa y la
 * experiencia no la ofrece, 503 si la base no responde. Devuelve folio,
 * estado PENDING, cupo restante e importe informativo.
 */
import { crearReserva, primeraIncidenciaZod, reservaSchema } from "../../../../lib/holistica/ecosistema";
import { errorApi, gateHolistica, leerCuerpo, okApi } from "../../../../lib/holistica/http";
import { cargarDbEcosistema } from "../../../../lib/holistica/servidor";
import { getCustomerPrincipal } from "../../../../lib/rbac";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ESTADO_HTTP: Record<string, number> = {
  NO_ENCONTRADA: 404,
  NO_PUBLICADA: 409,
  CUPO_AGOTADO: 409,
  COPA_NO_OFRECIDA: 400,
  ERROR_BD: 503,
};

export async function POST(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;

  const cuerpo = await leerCuerpo(request);
  const datos = reservaSchema.safeParse(cuerpo);
  if (!datos.success) return errorApi(400, primeraIncidenciaZod(datos.error), "VALIDACION");
  if (datos.data.web.trim() !== "") return okApi({ ok: true, almacenamiento: "descartado" }, 202);

  const db = await cargarDbEcosistema();
  if (!db) return errorApi(503, "Las reservas reales aún no están disponibles. Puedes dejar tu intención en la lista de espera.", "SIN_BASE");

  let customerId: string | null = null;
  try {
    const principal = await getCustomerPrincipal();
    if (principal?.kind === "customer") customerId = principal.id;
  } catch {
    /* Invitada: el formulario público no exige sesión. */
  }

  const resultado = await crearReserva(db, datos.data, { customerId });
  if (!resultado.ok) {
    return errorApi(ESTADO_HTTP[resultado.code] ?? 503, resultado.error, resultado.code);
  }
  return okApi(
    {
      ok: true,
      folio: resultado.folio,
      estado: resultado.estado,
      cupoRestante: resultado.cupoRestante,
      lugares: resultado.lugares,
      quiereCopa: resultado.quiereCopa,
      importeEstimado: resultado.importeEstimado,
      esDemo: resultado.esDemo,
      mensaje: "Reserva manual recibida. No hay cargo ni pago: te confirmaremos por correo.",
    },
    201,
  );
}
