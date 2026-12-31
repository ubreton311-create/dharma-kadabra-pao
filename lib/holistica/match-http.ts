/** Puertas de sesión para `/api/holistica/match/*` (PR 3). */
import { errorApi } from "./http";
import { getCustomerPrincipal } from "../rbac";

/** Solo clientas con sesión pueden crear perfil o declarar interés. */
export async function sesionMatch(): Promise<string | null> {
  try {
    const principal = await getCustomerPrincipal();
    return principal?.kind === "customer" ? principal.id : null;
  } catch {
    return null;
  }
}

export const SIN_SESION = () => errorApi(401, "Inicia sesión en /mi-cuenta para usar el match consciente.", "SESSION_REQUIRED");
