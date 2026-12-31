"use client";

import { getSession } from "next-auth/react";
import { AuthLayout } from "./AuthLayout";
import { StaffAuthForm } from "./AuthPanel";
import { staffLogin } from "@/lib/auth/actions";
import { DASHBOARD_HOME_BY_ROLE, parseRole } from "@/lib/rbac-config";

/** Punto de entrada del equipo en `/login` (NextAuth, sin tabs ni Google). */
export function StaffAuth({
  callbackUrl,
  hasError,
  hasExpired,
}: {
  callbackUrl: string | null;
  hasError: boolean;
  hasExpired: boolean;
}) {
  const notice = hasExpired
    ? "Tu sesión expiró. Vuelve a entrar para continuar."
    : hasError
      ? "No fue posible iniciar sesión. Revisa tus datos e inténtalo de nuevo."
      : undefined;

  const goToRoleDashboard = async () => {
    const session = await getSession().catch(() => null);
    const role = parseRole(session?.user?.role);
    return role ? DASHBOARD_HOME_BY_ROLE[role] : "/dashboard";
  };

  return (
    <AuthLayout audience="staff">
      <StaffAuthForm
        login={staffLogin}
        notice={notice}
        callbackUrl={callbackUrl}
        goToRoleDashboard={goToRoleDashboard}
      />
    </AuthLayout>
  );
}
