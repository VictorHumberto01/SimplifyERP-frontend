import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/session";

export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;

  // Revoga a sessão no backend; se falhar, ainda assim limpa os cookies locais.
  if (refreshToken) {
    await apiFetch("/v1/auth/logout", { method: "POST", body: { refreshToken } }).catch(() => undefined);
  }

  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete(REFRESH_COOKIE);
  return NextResponse.json({ message: "Sessão encerrada." }, { status: 200 });
}
