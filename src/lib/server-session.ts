import { cookies } from "next/headers";
import { apiFetch } from "./api";
import { SESSION_COOKIE } from "./session";

export interface CurrentAccount {
  id: string;
  name: string;
  email: string;
  role: "super_admin" | "consultant" | "owner" | "operator" | "user";
  tenantId: string | null;
  mustChangePassword: boolean;
  /** Tem PIN (operador: entra no terminal; admin: autoriza cancelamentos). */
  hasPin?: boolean;
}

export async function getSessionToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE)?.value;
}

export async function getCurrentAccount(token?: string): Promise<CurrentAccount | null> {
  const sessionToken = token ?? (await getSessionToken());
  if (!sessionToken) return null;
  try {
    const { account } = await apiFetch<{ account: CurrentAccount }>("/v1/auth/me", { token: sessionToken });
    return account;
  } catch {
    return null;
  }
}

export const isStaff = (account: CurrentAccount | null) =>
  account?.role === "super_admin" || account?.role === "consultant";

export async function getModules(token?: string): Promise<import("./modules").ModuleStatus[]> {
  const sessionToken = token ?? (await getSessionToken());
  if (!sessionToken) return [];
  try {
    const { modules } = await apiFetch<{ modules: import("./modules").ModuleStatus[] }>("/v1/establishment/modules", {
      token: sessionToken,
    });
    return modules;
  } catch {
    return [];
  }
}
