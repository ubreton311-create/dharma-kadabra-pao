/**
 * Autorización de escritura en un círculo · Fase lógica PR B.
 *
 * Escriben sesiones y consignas: la facilitadora del círculo (rol
 * `FACILITATOR` en `CircleParticipant`) o una ADMIN del staff. Nadie más:
 * ni una participante común (403) ni una persona sin sesión (401). Un
 * círculo privado ajeno sigue siendo 404, también al escribir.
 */
import { NextResponse } from "next/server";
import { prisma } from "../prisma";
import { getCustomerPrincipal, getStaffPrincipal } from "../rbac";
import { circlesFeatureEnabled } from "./access";
import { circuloPorSlug, type CirclesDb } from "./service";

export type AutoriaCirculo =
  | { ok: true; circleId: string; actorId: string }
  | { ok: false; response: NextResponse };

function respuesta(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ error, code }, { status });
}

export async function resolveAutoriaCirculo(
  slug: string,
  db: CirclesDb = prisma as unknown as CirclesDb,
): Promise<AutoriaCirculo> {
  if (!circlesFeatureEnabled()) {
    return { ok: false, response: respuesta(403, "Los círculos están desactivados por ahora.", "FEATURE_DISABLED") };
  }

  const staff = await getStaffPrincipal().catch(() => null);
  const esStaffAdmin = staff?.role === "ADMIN";
  const customer = await getCustomerPrincipal().catch(() => null);

  if (!esStaffAdmin && !customer?.id) {
    return { ok: false, response: respuesta(401, "Inicia sesión para continuar.", "SESSION_REQUIRED") };
  }

  const resultado = await circuloPorSlug(db, slug, customer?.id ?? null, esStaffAdmin);
  if (!resultado.ok) {
    return {
      ok: false,
      response: respuesta(resultado.status, resultado.error, resultado.code ?? "NOT_FOUND"),
    };
  }

  if (esStaffAdmin) {
    return { ok: true, circleId: resultado.data.id, actorId: staff!.id };
  }
  if (resultado.data.miRol === "FACILITATOR") {
    return { ok: true, circleId: resultado.data.id, actorId: customer!.id };
  }
  return {
    ok: false,
    response: respuesta(
      403,
      "Solo la facilitadora del círculo (o la administradora) puede hacer esto.",
      "FORBIDDEN",
    ),
  };
}
