/** Configuración de Google OAuth · solo servidor. */
export const googleConfig = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const appUrl = process.env.APP_URL || process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "true" || !clientId || !clientSecret || !appUrl) {
    return null;
  }
  let redirectUri: string;
  try {
    redirectUri = new URL("/api/auth/google/callback", appUrl).toString();
  } catch {
    return null;
  }
  return { clientId, clientSecret, appUrl, redirectUri };
};

/** Valor que llega al cliente para activar/desactivar el botón sin filtrar secretos. */
export const isGoogleAuthEnabled = () => googleConfig() !== null;
