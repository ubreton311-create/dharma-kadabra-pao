import type { AuthResult, Credentials, RecoverAction, Registration } from "./types";

const GENERIC_CREDENTIALS = "No pudimos entrar con esos datos. Revisa tu correo y contraseña.";
const GENERIC_SERVER = "Algo no salió como esperábamos. Inténtalo de nuevo en un momento.";

function classify(status: number, message?: string): AuthResult {
  if (status === 429 || status === 503) return { ok: false, code: "rate" };
  if (status === 401) return { ok: false, code: "credentials" };
  // 409 en registro: el correo ya existe, pero no distinguimos cuentas en la UI.
  if (status === 409) return { ok: false, code: "credentials" };
  if (status >= 400 && status < 500) {
    // Mensajes genéricos: nunca revelar si un correo está registrado.
    if (message && /contraseña debe tener|nombre/i.test(message)) return { ok: false, code: "server" };
    return { ok: false, code: "credentials" };
  }
  return { ok: false, code: "server" };
}

export const customerLogin: (v: Credentials) => Promise<AuthResult> = async ({ email, password }) => {
  try {
    const response = await fetch("/api/customer-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ mode: "login", email, password }),
    });
    if (response.ok) return { ok: true, redirectTo: "/mi-cuenta" };
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    return classify(response.status, data?.error);
  } catch {
    return { ok: false, code: "server" };
  }
};

export const customerRegister: (v: Registration) => Promise<AuthResult> = async ({ name, email, password, phone }) => {
  try {
    const response = await fetch("/api/customer-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ mode: "register", name, email, password, phone }),
    });
    if (response.ok) return { ok: true, redirectTo: "/mi-cuenta" };
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    return classify(response.status, data?.error);
  } catch {
    return { ok: false, code: "server" };
  }
};

export const customerRecover: RecoverAction = async ({ email }) => {
  try {
    const response = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ email }),
    });
    if (response.ok) {
      return {
        ok: true,
        notice: "Si hay una cuenta con ese correo, te enviamos las instrucciones para restablecer tu contraseña.",
      };
    }
    return { ok: false, code: "server" };
  } catch {
    return { ok: false, code: "server" };
  }
};

export const staffLogin: (v: Credentials) => Promise<AuthResult> = async ({ email, password }) => {
  try {
    const response = await fetch("/api/auth/callback/staff", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      credentials: "same-origin",
      body: new URLSearchParams({ email, password, json: "true" }),
    });
    if (response.ok) return { ok: true };
    return { ok: false, code: "credentials" };
  } catch {
    return { ok: false, code: "server" };
  }
};

export const AUTH_MESSAGES = {
  credentials: GENERIC_CREDENTIALS,
  rate: "Hubo varios intentos seguidos. Espera unos minutos y vuelve a probar.",
  server: GENERIC_SERVER,
} as const;
