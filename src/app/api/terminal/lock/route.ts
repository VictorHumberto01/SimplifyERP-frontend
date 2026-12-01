import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { TERMINAL_REFRESH_COOKIE, TERMINAL_SESSION_COOKIE } from "@/lib/session";

// "Bloquear": encerra a sessão do operador; o computador continua pareado (volta para o PIN).
export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(TERMINAL_REFRESH_COOKIE)?.value;
  if (refreshToken) {
    await apiFetch("/v1/auth/logout", { method: "POST", body: { refreshToken } }).catch(() => undefined);
  }
  cookieStore.delete(TERMINAL_SESSION_COOKIE);
  cookieStore.delete(TERMINAL_REFRESH_COOKIE);
  return NextResponse.json({ ok: true });
}
