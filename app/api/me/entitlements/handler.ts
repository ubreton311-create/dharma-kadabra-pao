import { NextResponse } from "next/server";
import { listEntitlements } from "../../../../lib/entitlements";
import { getCustomerPrincipal } from "../../../../lib/rbac";

/**
 * `GET /api/me/entitlements` → `{ entitlements: EntitlementKey[] }`.
 *
 * Lo consume el frontend para pintar UI condicional (Comunidad/Academia).
 * Ver `lib/entitlements.ts`: sin membresía vigente responde `[]`.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await getCustomerPrincipal();
  if (!customer) {
    return NextResponse.json({ error: "Inicia sesión para ver tus accesos." }, { status: 401 });
  }
  return NextResponse.json({ entitlements: await listEntitlements(customer.id) });
}
