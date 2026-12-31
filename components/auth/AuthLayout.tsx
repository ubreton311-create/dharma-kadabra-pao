import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./auth.css";

/** Geometría sagrada propia: círculos concéntricos y triángulos invertidos. */
function SacredGeometry() {
  return (
    <svg
      className="dka-geometry"
      viewBox="0 0 600 600"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <g strokeDasharray="2 10">
        {[190, 260].map((r) => (
          <circle key={r} cx="300" cy="300" r={r} />
        ))}
      </g>
      <circle cx="300" cy="300" r="225" />
      {[210, 165, 120].map((r) => (
        <path key={r} d={`M${300 - r * 0.866} ${300 - r / 2}H${300 + r * 0.866}L300 ${300 + r}Z`} />
      ))}
    </svg>
  );
}

export function AuthLayout({
  audience,
  children,
}: {
  audience: "clienta" | "staff";
  children: ReactNode;
}) {
  const staff = audience === "staff";

  return (
    <div className="dka">
      <div className="dka-grid">
        <header className="dka-story">
          <SacredGeometry />
          <div className="dka-brand">
            <Image
              className="dka-logo"
              src="/images/dk/logo.webp"
              alt="Dharma Kadabra"
              width={52}
              height={42}
              priority
            />
            <p className="dka-brand-name">Dharma Kadabra</p>
          </div>
          <h1 className="dka-title">{staff ? "Acceso del equipo" : "Vuelve a tu centro"}</h1>
          <p className="dka-quote">
            {staff
              ? "Un espacio sereno para quienes acompañan."
              : "Tu espacio de calma te espera."}
          </p>
        </header>

        <section className="dka-card" aria-label={staff ? "Acceso staff" : "Mi cuenta"}>
          {children}
          <p className="dka-cross">
            {staff ? (
              <>
                ¿Eres clienta?{" "}
                <Link href="/mi-cuenta" className="dka-cross-link">
                  Entra a Mi Cuenta
                </Link>
              </>
            ) : (
              <>
                ¿Eres parte del equipo?{" "}
                <Link href="/login" className="dka-cross-link">
                  Acceso staff
                </Link>
              </>
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
