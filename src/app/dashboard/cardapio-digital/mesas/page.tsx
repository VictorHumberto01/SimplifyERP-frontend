import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import type { DiningTable, Menu } from "@/lib/types";
import { TablesManager } from "./tables-manager";

export default async function MesasPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);

  let data: { tables: DiningTable[]; menu: Menu } | null = null;
  let error: ApiError | null = null;
  try {
    const [{ tables }, { menu }] = await Promise.all([
      apiFetch<{ tables: DiningTable[] }>("/v1/tables", { token }),
      apiFetch<{ menu: Menu }>("/v1/menu", { token }),
    ]);
    data = { tables, menu };
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar as mesas.", 500);
  }

  if (!data) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Mesas e QR Codes</h1>
        <ErrorBanner
          message={error?.message ?? "Não foi possível carregar as mesas."}
          actionHref={error?.code === "MUST_CHANGE_PASSWORD" ? "/dashboard/conta" : undefined}
          actionLabel={error?.code === "MUST_CHANGE_PASSWORD" ? "Ir para Minha conta" : undefined}
        />
      </div>
    );
  }

  return (
    <TablesManager initialTables={data.tables} canEdit={account?.role === "owner"} menuPublished={data.menu.published} />
  );
}
