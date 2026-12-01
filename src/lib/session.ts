export const SESSION_COOKIE = "simplifyerp_session";
export const REFRESH_COOKIE = "simplifyerp_refresh";

// Modo terminal (computador da estação): o computador fica pareado por um token
// de dispositivo; o operador que digitou o PIN tem uma sessão própria, separada
// da sessão do painel — assim o mesmo navegador nunca mistura as duas.
export const DEVICE_COOKIE = "simplifyerp_device";
export const TERMINAL_SESSION_COOKIE = "simplifyerp_terminal_session";
export const TERMINAL_REFRESH_COOKIE = "simplifyerp_terminal_refresh";

const REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // igual a JWT_REFRESH_EXPIRATION_DAYS do backend

const baseCookie = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export const accessCookieOptions = baseCookie;
export const refreshCookieOptions = { ...baseCookie, maxAge: REFRESH_MAX_AGE_SECONDS };
export const deviceCookieOptions = { ...baseCookie, maxAge: 365 * 24 * 60 * 60 };

/** Lê um claim do JWT sem validar assinatura (só para decisões de UI; quem valida é o backend). */
export function readTokenClaim(token: string | undefined, claim: string): unknown {
  if (!token) return undefined;
  try {
    const [, payload] = token.split(".");
    return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")))[claim];
  } catch {
    return undefined;
  }
}

/**
 * Lê o `exp` do JWT sem validar assinatura (quem valida é o backend). Serve só
 * para decidir se vale a pena renovar a sessão antes de chamar a API.
 */
export function isTokenExpiring(token: string | undefined, marginSeconds = 60): boolean {
  if (!token) return true;
  try {
    const [, payload] = token.split(".");
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof json.exp !== "number" || json.exp * 1000 - Date.now() < marginSeconds * 1000;
  } catch {
    return true;
  }
}
