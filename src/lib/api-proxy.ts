import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3333";

interface ProxyOptions {
  /** Cookie com o access token a ser enviado ao backend. */
  sessionCookie: string;
  /** Recursos do backend liberados — o proxy não é uma porta aberta para a API inteira. */
  allowedPrefixes: string[];
}

/**
 * Route Handler genérico que repassa `/api/.../<recurso>` para `/v1/<recurso>`
 * no backend, com o token do cookie httpOnly. Repassa SSE sem bufferizar.
 */
export function createApiProxy({ sessionCookie, allowedPrefixes }: ProxyOptions) {
  return async function forward(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
    const { path } = await ctx.params;
    const joined = path.join("/");

    if (!allowedPrefixes.some((prefix) => joined === prefix || joined.startsWith(`${prefix}/`))) {
      return NextResponse.json({ message: "Rota não encontrada." }, { status: 404 });
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(sessionCookie)?.value;
    if (!token) {
      return NextResponse.json({ message: "Sessão expirada. Entre novamente." }, { status: 401 });
    }

    const hasBody = !["GET", "HEAD", "DELETE"].includes(request.method);
    const body = hasBody ? await request.text() : undefined;

    let upstream: Response;
    try {
      upstream = await fetch(`${API_URL}/v1/${joined}${request.nextUrl.search}`, {
        method: request.method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
          Accept: request.headers.get("accept") ?? "application/json",
        },
        body: body || undefined,
        cache: "no-store",
        // Cliente fechou a aba/EventSource: encerra a conexão com o backend também.
        signal: request.signal,
      });
    } catch {
      return NextResponse.json({ message: "Não foi possível falar com o servidor." }, { status: 502 });
    }

    if (upstream.headers.get("content-type")?.includes("text/event-stream") && upstream.body) {
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
    }

    if (upstream.status === 204) return new NextResponse(null, { status: 204 });

    const data = await upstream.json().catch(() => null);
    const payload =
      upstream.ok || data?.message ? data : { message: data?.error ?? "Não foi possível completar a solicitação." };
    return NextResponse.json(payload ?? {}, { status: upstream.status });
  };
}
