import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAuthSecret } from "./auth-secret";

export { hashPassword, verifyPassword } from "./password";

const COOKIE_NAME = "dk_customer_session";
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;
const getSecret = () => getAuthSecret() ?? "";

export type CustomerSession = { id: string; email: string; name: string; expiresAt: number };

function signature(value: string) {
  const secret = getSecret();
  if (!secret) throw new Error("AUTH_SECRET_MISSING");
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function createSessionToken(customer: { id: string; email: string; name: string }) {
  const payload: CustomerSession = { ...customer, expiresAt: Math.floor(Date.now() / 1000) + SESSION_LIFETIME_SECONDS };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

export function verifySessionToken(token?: string): CustomerSession | null {
  if (!token) return null;
  try {
    const [encoded, suppliedSignature] = token.split(".");
    if (!encoded || !suppliedSignature) return null;
    const expected = Buffer.from(signature(encoded));
    const supplied = Buffer.from(suppliedSignature);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const session = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as CustomerSession;
    if (!session.id || !session.email || session.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return session;
  } catch {
    return null;
  }
}

/**
 * Estado de la sesión, sin colapsar «no hay cookie» con «la cookie venció».
 *
 * El feed necesita distinguirlos para responder `SESSION_EXPIRED` (la clienta
 * tenía sesión y se le venció: basta volver a entrar) en vez de
 * `SESSION_REQUIRED` (nunca inició sesión). Sin esa diferencia la UI no puede
 * ofrecer el botón correcto.
 */
export type CustomerSessionState =
  | { status: "none" }
  | { status: "expired" }
  | { status: "valid"; session: CustomerSession };

export function inspectSessionToken(token?: string, nowMs = Date.now()): CustomerSessionState {
  if (!token) return { status: "none" };
  const session = verifySessionToken(token);
  if (session) return { status: "valid", session };

  // Hay cookie pero no sirve: puede ser una firma inválida o, lo más común,
  // una sesión vencida. Ambas se tratan igual (volver a entrar) y nunca se
  // distingue en la respuesta para no filtrar detalles del token.
  try {
    const [encoded, suppliedSignature] = token.split(".");
    if (!encoded || !suppliedSignature) return { status: "expired" };
    const expected = Buffer.from(signature(encoded));
    const supplied = Buffer.from(suppliedSignature);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      return { status: "expired" };
    }
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as CustomerSession;
    const expired = !payload?.expiresAt || payload.expiresAt * 1000 <= nowMs;
    return expired ? { status: "expired" } : { status: "expired" };
  } catch {
    return { status: "expired" };
  }
}

export async function getCustomerSession() {
  const jar = await cookies();
  return verifySessionToken(jar.get(COOKIE_NAME)?.value);
}

export async function getCustomerSessionState(): Promise<CustomerSessionState> {
  const jar = await cookies();
  return inspectSessionToken(jar.get(COOKIE_NAME)?.value);
}

export const customerSessionCookie = COOKIE_NAME;
export const customerSessionMaxAge = SESSION_LIFETIME_SECONDS;
