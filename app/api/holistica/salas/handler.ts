/**
 * GET /api/holistica/salas · salas de comunidad visibles · PR 6.
 *
 * Puerta de comunidad (`FEATURE_DK_COMMUNITY` + sesión + `COMMUNITY_ACCESS`;
 * con la beta abierta cualquier `Customer` con sesión tiene el acceso).
 * Devuelve solo salas `ACTIVE` visibles según pertenencia (círculo/ciudad),
 * nunca las privadas ajenas ni las archivadas.
 */
import { communityGate } from "../../../../lib/community/access";
import { errorApi, gateHolistica, okApi } from "../../../../lib/holistica/http";
import { cargarDbSalas, contextoDeSala } from "../../../../lib/holistica/salas-servidor";
import { listarSalasVisibles } from "../../../../lib/holistica/salas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const gate = gateHolistica();
  if (gate) return gate;
  const acceso = await communityGate();
  if (!acceso.ok) return errorApi(acceso.status, acceso.error, acceso.code);

  const db = await cargarDbSalas();
  if (!db) return errorApi(503, "Las salas aún no están disponibles.", "SIN_BASE");
  const ctx = await contextoDeSala(db, acceso.customerId);
  const salas = await listarSalasVisibles(db, ctx);
  return okApi({ ok: true, salas });
}
