import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { googleConfig } from "@/lib/auth/google";

/** Inicio OAuth: PKCE S256 + state/nonce en cookie HttpOnly de corta vida. */
export function GET(request: Request) {
  const cfg = googleConfig();
  if (!cfg) {
    return NextResponse.redirect(new URL("/mi-cuenta?acceso=google-no-disponible", request.url));
  }

  const random = () => randomBytes(32).toString("base64url");
  const state = random();
  const nonce = random();
  const verifier = random();

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    prompt: "select_account",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();

  const response = NextResponse.redirect(url);
  response.cookies.set("dk_oauth", `${state}.${nonce}.${verifier}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 600,
  });
  return response;
}
