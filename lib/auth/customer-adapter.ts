import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSessionToken, customerSessionCookie, customerSessionMaxAge } from "@/lib/customer-auth";
import { getAuthSecret } from "@/lib/auth-secret";
import { prisma } from "@/lib/prisma";

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
}

/**
 * Identidad Google → SIEMPRE tabla `Customer`. Nunca se crea ni abre sesión de
 * `User` (staff). Solo se enlaza automáticamente una cuenta previa por correo
 * cuando nació de Google (sin contraseña), para no secuestrar cuentas con
 * contraseña propia.
 */
export async function findOrCreateCustomer(profile: GoogleProfile): Promise<{ id: string; email: string; name: string } | null> {
  const email = profile.email.trim().toLowerCase();
  if (!email || !profile.sub) return null;

  const secret = getAuthSecret();
  if (!secret) return null;
  const googleSubHash = createHmac("sha256", secret).update(profile.sub).digest("hex");

  const bySub = await prisma.customer.findFirst({ where: { googleSubHash } });
  if (bySub) return bySub;

  const byEmail = await prisma.customer.findUnique({ where: { email } });
  if (byEmail) {
    // Si ya tiene contraseña, exigimos entrar con ella para enlazar.
    if (byEmail.passwordHash) return null;
    const linked = await prisma.customer.update({
      where: { id: byEmail.id },
      data: { googleSubHash, name: byEmail.name || profile.name },
    });
    return linked;
  }

  const created = await prisma.customer.create({
    data: {
      name: profile.name.trim().slice(0, 120) || email.split("@")[0],
      email,
      googleSubHash,
      passwordHash: `google:${randomBytes(24).toString("hex")}`,
    },
  });
  return created;
}

/** Emite exactamente la misma cookie firmada que el login con contraseña. */
export async function createCustomerSession(customer: { id: string; email: string; name: string }): Promise<void> {
  const jar = await cookies();
  const token = createSessionToken(customer);
  jar.set(customerSessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: customerSessionMaxAge,
  });
}

/** Igualdad en tiempo constante para el `state` del flujo OAuth. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function customerRedirect(baseUrl: string, query = ""): NextResponse {
  return NextResponse.redirect(new URL(`/mi-cuenta${query}`, baseUrl));
}
