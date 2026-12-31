/** Contrato de acciones de autenticación para la UI (independiente del endpoint). */
export type AuthResult =
  | { ok: true; redirectTo?: string; notice?: string }
  | { ok: false; code: "credentials" | "rate" | "server" };

export interface Credentials {
  email: string;
  password: string;
}

export interface Registration extends Credentials {
  name: string;
  phone?: string;
}

export type LoginAction = (v: Credentials) => Promise<AuthResult>;
export type RegisterAction = (v: Registration) => Promise<AuthResult>;
export type RecoverAction = (v: { email: string }) => Promise<AuthResult>;
