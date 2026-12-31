"use client";

import { useEffect, useState } from "react";
import { AuthLayout } from "./AuthLayout";
import { AuthPanel } from "./AuthPanel";
import { customerLogin, customerRecover, customerRegister } from "@/lib/auth/actions";

const NOTICES: Record<string, string> = {
  "google-no-disponible": "El acceso con Google aún no está disponible. Puedes entrar con tu correo.",
  "google-error": "No pudimos completar el acceso con Google. Inténtalo de nuevo o entra con tu correo.",
};

/** Punto de entrada de clientas en `/mi-cuenta`, conectado a las APIs reales. */
export function CustomerAuth({
  callbackUrl = "/mi-cuenta",
  googleEnabled = false,
  accessStatus,
}: {
  callbackUrl?: string;
  googleEnabled?: boolean;
  accessStatus?: string;
}) {
  // `callbackUrl` se conserva para el contrato de la página y se usa si el
  // destino cambia en el futuro; hoy la sesión de clienta vive en /mi-cuenta.
  void callbackUrl;
  const [notice, setNotice] = useState<string | undefined>(
    accessStatus ? NOTICES[accessStatus] : undefined,
  );

  useEffect(() => {
    if (!accessStatus) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("acceso");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, [accessStatus]);

  return (
    <AuthLayout audience="clienta">
      <AuthPanel
        googleEnabled={googleEnabled}
        notice={notice}
        login={customerLogin}
        register={customerRegister}
        recover={customerRecover}
      />
    </AuthLayout>
  );
}
