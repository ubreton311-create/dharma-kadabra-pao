"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { AuthResult, LoginAction, RecoverAction, RegisterAction } from "@/lib/auth/types";
import { AUTH_MESSAGES } from "@/lib/auth/actions";
import { Field } from "./fields";
import { SocialAuthButtons } from "./SocialAuthButtons";

type Mode = "entrar" | "crear" | "recuperar";
const TABS: [Mode, string][] = [
  ["entrar", "Entrar"],
  ["crear", "Crear cuenta"],
  ["recuperar", "Recuperar"],
];

/** Igual que la validación del servidor en `app/api/customer-auth/handler.ts`. */
export const MIN_PASSWORD = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(mode: Mode, values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (mode === "crear" && !values.name?.trim()) errors.name = "Escribe tu nombre para continuar.";
  if (!values.email?.trim()) errors.email = "Escribe tu correo para continuar.";
  else if (!EMAIL_RE.test(values.email.trim())) errors.email = "Revisa tu correo: parece incompleto.";
  if (mode !== "recuperar") {
    if (!values.password) errors.password = "Escribe tu contraseña.";
    else if (mode === "crear" && values.password.length < MIN_PASSWORD) {
      errors.password = `Tu contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
    }
  }
  if (mode === "crear" && values.password !== values.confirm) {
    errors.confirm = "La contraseña no coincide.";
  }
  return errors;
}

interface FormProps {
  mode: Mode;
  staff?: boolean;
  email: string;
  setEmail: (value: string) => void;
  go: (mode: Mode) => void;
  submit: (values: Record<string, string>) => Promise<AuthResult>;
}

function AuthForm({ mode, staff, email, setEmail, go, submit }: FormProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false); // bloquea el doble envío antes del re-render

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const found = validate(mode, values);
    setErrors(found);
    setStatus(null);
    const first = Object.keys(found)[0];
    if (first) {
      (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }

    lock.current = true;
    setBusy(true);
    let keepLocked = false;
    try {
      const result = await submit({ ...values, email: values.email.trim() });
      if (!result.ok) {
        setStatus({ text: AUTH_MESSAGES[result.code], error: true });
      } else if (result.redirectTo) {
        keepLocked = true;
        window.location.assign(result.redirectTo);
      } else {
        setStatus({
          text: result.notice ?? "Si hay una cuenta con ese correo, te enviaremos las instrucciones.",
          error: false,
        });
      }
    } catch {
      setStatus({ text: AUTH_MESSAGES.server, error: true });
    } finally {
      if (!keepLocked) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  const label = {
    entrar: staff ? "Entrar al panel" : "Entrar a mi cuenta",
    crear: "Crear mi cuenta",
    recuperar: "Enviarme el enlace",
  }[mode];

  return (
    <form className="dka-form" noValidate onSubmit={onSubmit} aria-busy={busy}>
      {mode === "crear" ? (
        <Field
          id={`${mode}-name`}
          name="name"
          label="Nombre completo"
          autoComplete="name"
          error={errors.name}
          maxLength={120}
        />
      ) : null}

      <Field
        id={`${mode}-email`}
        name="email"
        label="Correo electrónico"
        type="email"
        autoComplete={staff ? "username" : "email"}
        inputMode="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
        maxLength={180}
      />

      {mode === "crear" ? (
        <Field
          id={`${mode}-phone`}
          name="phone"
          label="Teléfono (opcional)"
          type="tel"
          autoComplete="tel"
          maxLength={40}
        />
      ) : null}

      {mode !== "recuperar" ? (
        <Field
          id={`${mode}-password`}
          name="password"
          label="Contraseña"
          type="password"
          autoComplete={mode === "crear" ? "new-password" : "current-password"}
          error={errors.password}
          hint={mode === "crear" ? `Mínimo ${MIN_PASSWORD} caracteres` : undefined}
          maxLength={128}
        />
      ) : null}

      {mode === "crear" ? (
        <Field
          id={`${mode}-confirm`}
          name="confirm"
          label="Confirma tu contraseña"
          type="password"
          autoComplete="new-password"
          error={errors.confirm}
          maxLength={128}
        />
      ) : null}

      <p
        className={`dka-status${status?.error ? " dka-status--error" : ""}`}
        role={status?.error ? "alert" : "status"}
        aria-live={status?.error ? "assertive" : "polite"}
      >
        {status?.text ?? ""}
      </p>

      <button type="submit" className="dka-btn dka-btn--primary" aria-disabled={busy} disabled={busy}>
        {busy ? "Un momento…" : label}
      </button>

      {mode === "entrar" && !staff ? (
        <div className="dka-row">
          <button type="button" className="dka-link" onClick={() => go("recuperar")}>
            ¿Olvidaste tu contraseña?
          </button>
          <button type="button" className="dka-link" onClick={() => go("crear")}>
            Crear cuenta
          </button>
        </div>
      ) : null}
      {mode === "recuperar" ? (
        <button type="button" className="dka-link" onClick={() => go("entrar")}>
          Volver a entrar
        </button>
      ) : null}
    </form>
  );
}

const Legal = () => (
  <p className="dka-legal">
    Al continuar aceptas el{" "}
    <Link href="/aviso-de-privacidad">aviso de privacidad</Link> y los{" "}
    <Link href="/terminos-y-condiciones">términos</Link>.
  </p>
);

export function AuthPanel({
  googleEnabled,
  notice,
  login,
  register,
  recover,
}: {
  googleEnabled: boolean;
  notice?: string;
  login: LoginAction;
  register: RegisterAction;
  recover: RecoverAction;
}) {
  const [mode, setMode] = useState<Mode>("entrar");
  const [email, setEmail] = useState("");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next =
      event.key === "ArrowRight"
        ? index + 1
        : event.key === "ArrowLeft"
          ? index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? TABS.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    const target = (next + TABS.length) % TABS.length;
    setMode(TABS[target][0]);
    tabs.current[target]?.focus();
  }

  const submit = (values: Record<string, string>) =>
    mode === "entrar"
      ? login({ email: values.email, password: values.password })
      : mode === "crear"
        ? register({ name: values.name.trim(), email: values.email, password: values.password, phone: values.phone })
        : recover({ email: values.email });

  return (
    <>
      <div className="dka-tabs" role="tablist" aria-label="Opciones de acceso">
        {TABS.map(([id, text], index) => (
          <button
            key={id}
            ref={(element) => {
              tabs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`tab-${id}`}
            className="dka-tab"
            aria-selected={mode === id}
            aria-controls="auth-panel"
            tabIndex={mode === id ? 0 : -1}
            onClick={() => setMode(id)}
            onKeyDown={(event) => onTabKey(event, index)}
          >
            {text}
          </button>
        ))}
      </div>

      {notice ? (
        <p className="dka-status dka-status--notice" role="status">
          {notice}
        </p>
      ) : null}

      <div id="auth-panel" role="tabpanel" aria-labelledby={`tab-${mode}`}>
        {mode !== "recuperar" ? <SocialAuthButtons googleEnabled={googleEnabled} /> : null}
        <AuthForm key={mode} mode={mode} email={email} setEmail={setEmail} go={setMode} submit={submit} />
      </div>

      <Legal />
    </>
  );
}

/** Solo equipo: sin tabs, sin registro, sin recuperación y sin Google. */
export function StaffAuthForm({
  login,
  notice,
  callbackUrl,
  goToRoleDashboard,
}: {
  login: LoginAction;
  notice?: string;
  callbackUrl: string | null;
  goToRoleDashboard: () => Promise<string>;
}) {
  const [email, setEmail] = useState("");
  const lock = useRef(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const found = validate("entrar", values);
    setErrors(found);
    setStatus(null);
    const first = Object.keys(found)[0];
    if (first) {
      (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }

    lock.current = true;
    setBusy(true);
    let keepLocked = false;
    try {
      const result = await login({ email: values.email.trim(), password: values.password });
      if (!result.ok) {
        setStatus({ text: AUTH_MESSAGES[result.code], error: true });
      } else {
        keepLocked = true;
        window.location.assign(result.redirectTo ?? callbackUrl ?? (await goToRoleDashboard()));
      }
    } catch {
      setStatus({ text: AUTH_MESSAGES.server, error: true });
    } finally {
      if (!keepLocked) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <form className="dka-form" noValidate onSubmit={onSubmit} aria-busy={busy}>
      {notice ? (
        <p className="dka-status dka-status--notice" role="status">
          {notice}
        </p>
      ) : null}
      <Field
        id="staff-email"
        name="email"
        label="Correo electrónico"
        type="email"
        autoComplete="username"
        inputMode="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
        maxLength={180}
      />
      <Field
        id="staff-password"
        name="password"
        label="Contraseña"
        type="password"
        autoComplete="current-password"
        error={errors.password}
        maxLength={128}
      />
      <p
        className={`dka-status${status?.error ? " dka-status--error" : ""}`}
        role={status?.error ? "alert" : "status"}
        aria-live={status?.error ? "assertive" : "polite"}
      >
        {status?.text ?? ""}
      </p>
      <button type="submit" className="dka-btn dka-btn--primary" aria-disabled={busy} disabled={busy}>
        {busy ? "Verificando…" : "Entrar al panel"}
      </button>
    </form>
  );
}
