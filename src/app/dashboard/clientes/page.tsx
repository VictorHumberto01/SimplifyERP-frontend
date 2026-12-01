import { redirect } from "next/navigation";
import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { getCurrentAccount, getSessionToken, isStaff } from "@/lib/server-session";
import type { TenantSummary } from "@/lib/types";
import { TenantsManager } from "./tenants-manager";

export default async function ClientesPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);
  if (!isStaff(account)) redirect("/dashboard");

  let tenants: TenantSummary[] | null = null;
  let error: ApiError | null = null;
  try {
    ({ tenants } = await apiFetch<{ tenants: TenantSummary[] }>("/v1/admin/tenants", { token }));
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar os clientes.", 500);
  }

  if (!tenants) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Clientes</h1>
        <ErrorBanner
          message={error?.message ?? "Não foi possível carregar os clientes."}
          actionHref={error?.code === "MUST_CHANGE_PASSWORD" ? "/dashboard/conta" : undefined}
          actionLabel={error?.code === "MUST_CHANGE_PASSWORD" ? "Ir para Minha conta" : undefined}
        />
      </div>
    );
  }

  return <TenantsManager initialTenants={tenants} />;
}
