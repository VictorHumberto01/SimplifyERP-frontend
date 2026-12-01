import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  accessCookieOptions,
  isTokenExpiring,
  REFRESH_COOKIE,
  refreshCookieOptions,
  SESSION_COOKIE,
  TERMINAL_REFRESH_COOKIE,
  TERMINAL_SESSION_COOKIE,
} from "@/lib/session";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3333";

interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

// O backend responde `{ tokens: { access, refresh } }` no refresh (o login usa
// `accessToken`/`refreshToken`) — aceitamos os dois formatos.
interface RefreshResponse {
  tokens?: { access?: string; refresh?: string; accessToken?: string; refreshToken?: string };
}

async function requestRefresh(refreshToken: string): Promise<SessionTokens | null> {
  try {
    const response = await fetch(`${API_URL}/v1/auth/refresh-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const { tokens } = (await response.json()) as RefreshResponse;
    const accessToken = tokens?.accessToken ?? tokens?.access;
    const nextRefreshToken = tokens?.refreshToken ?? tokens?.refresh;
    return accessToken && nextRefreshToken ? { accessToken, refreshToken: nextRefreshToken } : null;
  } catch {
    return null;
  }
}

/**
 * O backend rotaciona o refresh token e trata reuso como roubo (derruba todas as
 * sessões). Como várias requests chegam juntas com o mesmo cookie vencido (ex.
 * SSE + polling da cozinha, prefetch de páginas), compartilhamos uma única
 * renovação por refresh token, e o resultado fica guardado por um minuto para
 * requests que já estavam a caminho com o cookie antigo.
 *
 * Vale por instância do servidor Next — com várias instâncias, cada uma pode
 * renovar uma vez (ver nota no AGENTS.md).
 */
const RECENT_REFRESH_TTL_MS = 60_000;
const refreshes = new Map<string, { promise: Promise<SessionTokens | null>; expiresAt: number }>();

function refreshSession(refreshToken: string): Promise<SessionTokens | null> {
  const now = Date.now();
  for (const [key, entry] of refreshes) {
    if (entry.expiresAt < now) refreshes.delete(key);
  }

  const cached = refreshes.get(refreshToken);
  if (cached) return cached.promise;

  const promise = requestRefresh(refreshToken);
  refreshes.set(refreshToken, { promise, expiresAt: now + RECENT_REFRESH_TTL_MS });
  return promise;
}

/**
 * Protege o painel e renova sessões. O access token dura poucos minutos, mas
 * telas como o painel de pedidos ficam abertas o dia todo: quando ele está para
 * expirar e existe refresh token, renovamos aqui — antes de qualquer Server
 * Component ou Route Handler usar o cookie. Painel e terminal (computador da
 * estação) têm pares de cookies separados. A validação do JWT continua sendo do
 * backend em cada request.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isTerminal = pathname.startsWith("/terminal") || pathname.startsWith("/api/terminal");
  const sessionCookie = isTerminal ? TERMINAL_SESSION_COOKIE : SESSION_COOKIE;
  const refreshCookie = isTerminal ? TERMINAL_REFRESH_COOKIE : REFRESH_COOKIE;

  const accessToken = request.cookies.get(sessionCookie)?.value;
  const refreshToken = request.cookies.get(refreshCookie)?.value;
  const isDashboard = pathname.startsWith("/dashboard");

  if (isTokenExpiring(accessToken) && refreshToken) {
    const tokens = await refreshSession(refreshToken);

    if (tokens) {
      // Atualiza o cookie da própria request para quem roda depois do proxy...
      request.cookies.set(sessionCookie, tokens.accessToken);
      request.cookies.set(refreshCookie, tokens.refreshToken);
      const response =
        pathname === "/login"
          ? NextResponse.redirect(new URL("/dashboard", request.url))
          : NextResponse.next({ request: { headers: request.headers } });
      // ...e devolve os novos cookies ao navegador.
      response.cookies.set(sessionCookie, tokens.accessToken, accessCookieOptions);
      response.cookies.set(refreshCookie, tokens.refreshToken, refreshCookieOptions);
      return response;
    }

    // Refresh recusado (expirado/revogado): sessão acabou de verdade. No terminal
    // isso só bloqueia a estação (volta para o PIN); o pareamento continua.
    request.cookies.delete(sessionCookie);
    request.cookies.delete(refreshCookie);
    const response = isDashboard
      ? NextResponse.redirect(new URL("/login", request.url))
      : NextResponse.next({ request: { headers: request.headers } });
    response.cookies.delete(sessionCookie);
    response.cookies.delete(refreshCookie);
    return response;
  }

  const hasSession = Boolean(accessToken);

  if (isDashboard && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname === "/login" && hasSession) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/login",
    "/terminal",
    "/terminal/:path*",
    "/api/app/:path*",
    "/api/terminal/:path*",
    "/api/establishment/:path*",
    "/api/auth/:path*",
  ],
};
