"use client";

/** Chamadas do navegador para o backend autenticado, via proxy /api/app (cookie httpOnly). */
export async function appFetch<T>(
  path: string,
  init: { method?: string; body?: unknown; base?: string } = {},
): Promise<T> {
  // `base` troca o proxy: "/api/app" (painel) ou "/api/terminal/app" (computador da estação).
  const response = await fetch(`${init.base ?? "/api/app"}/${path}`, {
    method: init.method ?? "GET",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });

  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message ?? "Não foi possível completar a solicitação.");
  }
  return data as T;
}

const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3333";

/**
 * Rotas públicas do cardápio (cliente na mesa) vão direto do celular para a API:
 * assim o rate limit do backend enxerga o IP real de cada cliente, e não o IP
 * do servidor Next.
 */
export async function publicFetch<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${PUBLIC_API_URL}/v1/public/${path}`, {
      method: init.method ?? "GET",
      headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new PublicApiError("Sem conexão. Verifique a internet e tente novamente.", 0);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new PublicApiError(data?.message ?? "Algo deu errado. Tente novamente.", response.status);
  }
  return data as T;
}

export class PublicApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}
