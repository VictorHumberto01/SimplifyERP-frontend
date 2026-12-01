import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api";
import { DEVICE_COOKIE, deviceCookieOptions, TERMINAL_REFRESH_COOKIE, TERMINAL_SESSION_COOKIE } from "@/lib/session";

// Pareia este computador com uma estação: troca o código gerado no painel pelo token do dispositivo.
export async function POST(request: NextRequest) {
  const { code } = await request.json().catch(() => ({ code: "" }));
  try {
    const result = await apiFetch<{ deviceToken: string; workstation: unknown }>("/v1/terminal/pair", {
      method: "POST",
      body: { code },
    });
    const cookieStore = await cookies();
    cookieStore.set(DEVICE_COOKIE, result.deviceToken, deviceCookieOptions);
    cookieStore.delete(TERMINAL_SESSION_COOKIE);
    cookieStore.delete(TERMINAL_REFRESH_COOKIE);
    return NextResponse.json({ workstation: result.workstation }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500;
    const message = error instanceof ApiError ? error.message : "Não foi possível parear este computador.";
    return NextResponse.json({ message }, { status });
  }
}
