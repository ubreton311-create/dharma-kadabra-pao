"use client";

/**
 * Icono oficial «G» de Google servido como SVG estático (sin base64, sin
 * redibujo): https://developers.google.com/identity/branding-guidelines
 */
export function SocialAuthButtons({ googleEnabled }: { googleEnabled: boolean }) {
  const inner = (
    <>
      <img className="dka-btn-icon" src="/auth/google-g.svg" alt="" width={20} height={20} />
      Continuar con Google
    </>
  );

  return (
    <div>
      {googleEnabled ? (
        <a className="dka-btn dka-btn--google" href="/api/auth/google">
          {inner}
        </a>
      ) : (
        <>
          <button
            type="button"
            className="dka-btn dka-btn--google"
            aria-disabled="true"
            aria-describedby="google-soon"
          >
            {inner}
          </button>
          <p id="google-soon" className="dka-note">
            Acceso con Google próximamente.
          </p>
        </>
      )}
      <p className="dka-sep">o continúa con tu correo</p>
    </div>
  );
}
