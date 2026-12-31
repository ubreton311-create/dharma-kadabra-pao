/**
 * POST /api/holistica/salas/[slug]/entrar · entrar a una sala · PR 6.
 *
 * Valida la visibilidad (pública, o privada con pertenencia: participante del
 * círculo / ciudad del perfil) y devuelve la vista pública de la sala. Sin
 * membresía de sala en el modelo: entrar no crea filas ni avisos.
 */
import { communityGate } from "../../../../../lib/community/access";
import { errorApi, gateHolistica, okApi } from "../../../../../lib/holistica/http";
import { cargarDbSalas, contextoDeSala } from "../../../../../lib/holistica/salas-servidor";
import { entrarASala } from "../../../../../lib/holistica/salas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HTTP_ERROR: Record<string, number> = {
  SIN_ACCESO: 403,
  ARCHIVADA: 409,
  NO_ENCONTRADA: 404,
  ERROR_BD: 503,
};

export async function POST(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const gate = gateHolistica();
  if (gate) return gate;
  const acceso = await communityGate();
  if (!acceso.ok) return errorApi(acceso.status, acceso.error, acceso.code);

  const { slug } = await context.params;
  const db = await cargarDbSalas();
  if (!db) return errorApi(503, "Las salas aún no están disponibles.", "SIN_BASE");
  const ctx = await contextoDeSala(db, acceso.customerId);
  const res = await entrarASala(db, ctx, slug);
  if (!res.ok) return errorApi(HTTP_ERROR[res.code] ?? 503, res.error, res.code);
  return okApi({ ok: true, sala: res.sala });
}
