import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import type { CashSession, PosCatalog, PosTab } from "@/lib/types";
import { PosBoard, type PosBoardData } from "./pos-board";

export default async function PosPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);

  let data: PosBoardData | null = null;
  let error: ApiError | null = null;
  try {
    const [{ tabs, workstations }, catalog, { session }] = await Promise.all([
      apiFetch<{ tabs: PosTab[]; workstations: Record<string, string> }>("/v1/pos/tabs", { token }),
      apiFetch<PosCatalog>("/v1/pos/catalog", { token }),
      apiFetch<{ session: CashSession | null }>("/v1/pos/cash", { token }),
    ]);
    data = { tabs, catalog, workstations, cash: session };
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar o caixa.", 500);
  }

  if (!data) return <ErrorBanner message={error?.message ?? "Não foi possível carregar o caixa."} />;
  // Painel = visão do admin: todas as vendas, com o caixa de cada uma.
  return <PosBoard initialData={data} isAdmin={account?.role === "owner"} showTerminal />;
}
