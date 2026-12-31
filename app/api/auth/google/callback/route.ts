import { createPublicKey, verify } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createCustomerSession, findOrCreateCustomer, safeEqual } from "@/lib/auth/customer-adapter";
import { googleConfig } from "@/lib/auth/google";

const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const OAUTH_COOKIE = "dk_oauth";

type Jwk = { kid: string; kty: string; n?: string; e?: string };

function base64urlToBuffer(value: string): Buffer {
  return Buffer.from(value, "base64url");
}

/** Convierte un JWK RSA público a clave SPKI DER (RFC 7517 §4.6). */
function jwkToPublicKey(jwk: Jwk): string {
  if (jwk.kty !== "RSA" || !jwk.n || !jwk.e) throw new Error("JWK no RSA");
  // Los enteros DER son signed: un bit alto a 1 exige un 0x00 de prefijo.
  const integer = (raw: string) => {
    const bytes = base64urlToBuffer(raw);
    return bytes[0] & 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes;
  };
  const length = (value: Buffer) => {
    if (value.length < 128) return Buffer.from([value.length]);
    const bytes: number[] = [];
    let remaining = value.length;
    while (remaining > 0) {
      bytes.unshift(remaining & 0xff);
      remaining >>= 8;
    }
    return Buffer.from([0x80 | bytes.length, ...bytes]);
  };
  const tlv = (tag: number, value: Buffer) =>
    Buffer.concat([Buffer.from([tag]), length(value), value]);
  const rsaKey = tlv(0x30, Buffer.concat([tlv(0x02, integer(jwk.n)), tlv(0x02, integer(jwk.e))]));
  const bitString = tlv(0x03, Buffer.concat([Buffer.from([0x00]), rsaKey]));
  const algorithm = Buffer.from("300d06092a864886f70d0101010500", "hex");
  const spki = tlv(0x30, Buffer.concat([algorithm, bitString]));
  return createPublicKey({ key: spki, format: "der", type: "spki" })
    .export({ type: "spki", format: "pem" })
    .toString();
}

/** Verifica firma RS256, emisor, audiencia, expiración y nonce del id_token. */
async function verifyGoogleIdToken(idToken: string, audience: string, expectedNonce: string): Promise<{
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
} | null> {
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64urlToBuffer(headerB64).toString("utf8")) as { alg?: string; kid?: string };
  const payload = JSON.parse(base64urlToBuffer(payloadB64).toString("utf8")) as {
    iss?: string;
    aud?: string | string[];
    exp?: number;
    nonce?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (header.alg !== "RS256" || !header.kid) return null;
  if (!payload.iss || !ISSUERS.includes(payload.iss)) return null;
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(audience)) return null;
  if (!payload.exp || payload.exp * 1000 <= Date.now()) return null;
  if (!safeEqual(payload.nonce ?? "", expectedNonce)) return null;

  const jwksResponse = await fetch(JWKS_URL, { cache: "no-store" });
  if (!jwksResponse.ok) return null;
  const jwks = (await jwksResponse.json()) as { keys: Jwk[] };
  const jwk = jwks.keys.find((key) => key.kid === header.kid);
  if (!jwk) return null;

  const valid = verify(
    "RSA-SHA256",
    Buffer.from(`${headerB64}.${payloadB64}`),
    jwkToPublicKey(jwk),
    base64urlToBuffer(signatureB64),
  );
  if (!valid) return null;

  if (!payload.sub || typeof payload.email !== "string" || payload.email_verified !== true) return null;
  return { sub: payload.sub, email: payload.email, email_verified: true, name: payload.name };
}

export async function GET(request: Request) {
  const cfg = googleConfig();
  const origin = cfg?.appUrl ?? new URL(request.url).origin;
  const fail = (reason: "google-error" | "google-no-disponible" = "google-error") => {
    const response = NextResponse.redirect(new URL(`/mi-cuenta?acceso=${reason}`, origin));
    response.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
    return response;
  };

  if (!cfg) return fail("google-no-disponible");

  const params = new URL(request.url).searchParams;
  const raw = (await cookies()).get(OAUTH_COOKIE)?.value;
  const [state, nonce, verifier] = raw?.split(".") ?? [];
  const code = params.get("code");
  if (!code || !state || !nonce || !verifier || !safeEqual(params.get("state") ?? "", state)) return fail();

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    });
    if (!tokenResponse.ok) return fail();
    const { id_token } = (await tokenResponse.json()) as { id_token?: string };
    if (!id_token) return fail();

    const profile = await verifyGoogleIdToken(id_token, cfg.clientId, nonce);
    if (!profile) return fail();

    const customer = await findOrCreateCustomer({
      sub: profile.sub,
      email: profile.email.toLowerCase(),
      name: profile.name ?? "",
    });
    if (!customer) return fail();

    // Solo sesión de clienta: nunca se toca NextAuth ni la tabla User.
    await createCustomerSession(customer);

    const response = NextResponse.redirect(new URL("/mi-cuenta", origin));
    response.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
    return response;
  } catch (error) {
    console.error("google-oauth", error instanceof Error ? error.message : "error");
    return fail();
  }
}
