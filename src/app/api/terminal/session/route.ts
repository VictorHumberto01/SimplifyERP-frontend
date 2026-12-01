import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import {
  accessCookieOptions,
  DEVICE_COOKIE,
  refreshCookieOptions,
  TERMINAL_REFRESH_COOKIE,
  TERMINAL_SESSION_COOKIE,
} from "@/lib/session";

// Operador digitou o PIN: abre a sessão dele presa a esta estação.
export async function POST(request: NextRequest) {
  const { pin } = await request.json().catch(() => ({ pin: "" }));
  const cookieStore = await cookies();
  const deviceToken = cookieStore.get(DEVICE_COOKIE)?.value;
  if (!deviceToken) {
    return NextResponse.json({ message: "Este computador não está pareado." }, { status: 401 });
  }

  try {
    const result = await apiFetch<{ account: { name: string }; tokens: { accessToken: string; refreshToken: string } }>(
      "/v1/terminal/session",
      { method: "POST", body: { pin }, headers: { "x-device-token": deviceToken } },
    );
    cookieStore.set(TERMINAL_SESSION_COOKIE, result.tokens.accessToken, accessCookieOptions);
    cookieStore.set(TERMINAL_REFRESH_COOKIE, result.tokens.refreshToken, refreshCookieOptions);
    return NextResponse.json({ operator: { name: result.account.name } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500;
    const message = error instanceof ApiError ? error.message : "Não foi possível entrar.";
    return NextResponse.json({ message }, { status });
  }
}
