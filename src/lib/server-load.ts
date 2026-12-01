import { apiFetch, ApiError } from "@/lib/api";
import { getSessionToken } from "@/lib/server-session";

/**
 * Carrega várias rotas da API no servidor (com o token do painel). Devolve os
 * dados ou a mensagem de erro para a página mostrar um ErrorBanner.
 */
export async function loadAll<T extends unknown[]>(
  paths: { [K in keyof T]: string },
  fallback: string,
): Promise<{ data: T; error: null } | { data: null; error: string }> {
  const token = await getSessionToken();
  try {
    const data = (await Promise.all(paths.map((path) => apiFetch(path, { token })))) as T;
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err instanceof ApiError ? err.message : fallback };
  }
}
