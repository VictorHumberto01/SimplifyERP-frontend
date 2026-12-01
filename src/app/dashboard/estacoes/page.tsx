import { redirect } from "next/navigation";
import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import type { ModuleStatus } from "@/lib/modules";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import type { Operator, Workstation } from "@/lib/types";
import { WorkstationsManager } from "./workstations-manager";

export default async function EstacoesPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);
  if (account?.role !== "owner") redirect("/dashboard");

  let data: { workstations: Workstation[]; operators: Operator[]; modules: ModuleStatus[] } | null = null;
  let error: ApiError | null = null;
  try {
    const [{ workstations, operators }, { modules }] = await Promise.all([
      apiFetch<{ workstations: Workstation[]; operators: Operator[] }>("/v1/establishment/workstations", { token }),
      apiFetch<{ modules: ModuleStatus[] }>("/v1/establishment/modules", { token }),
    ]);
    data = { workstations, operators, modules };
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar as estações.", 500);
  }

  if (!data) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Estações e operadores</h1>
        <ErrorBanner
          message={error?.message ?? "Não foi possível carregar as estações."}
          actionHref={error?.code === "MUST_CHANGE_PASSWORD" ? "/dashboard/conta" : undefined}
          actionLabel={error?.code === "MUST_CHANGE_PASSWORD" ? "Ir para Minha conta" : undefined}
        />
      </div>
    );
  }

  return (
    <WorkstationsManager
      initialWorkstations={data.workstations}
      initialOperators={data.operators}
      allowedModules={data.modules.filter((m) => m.allowed)}
      adminHasPin={Boolean(account?.hasPin)}
    />
  );
}
