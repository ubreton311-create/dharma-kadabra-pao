"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
};

function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.6" />
      {visible ? <path d="M4 20 20 4" /> : null}
    </svg>
  );
}

export function Field({ id, label, error, hint, type = "text", ...rest }: Props) {
  const [visible, setVisible] = useState(false);
  const secret = type === "password";
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="dka-field">
      <label htmlFor={id}>{label}</label>
      <div className="dka-control">
        <input
          id={id}
          name={rest.name ?? id.split("-").pop()}
          type={secret && visible ? "text" : type}
          data-password={secret || undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...rest}
        />
        {secret ? (
          <button
            type="button"
            className="dka-eye"
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-controls={id}
            aria-pressed={visible}
          >
            <EyeIcon visible={visible} />
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="dka-error" aria-live="polite">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="dka-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
