import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import { KitchenBoard, type BoardResponse } from "./kitchen-board";

export default async function PedidosPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);

  let board: BoardResponse | null = null;
  let error: ApiError | null = null;
  try {
    board = await apiFetch<BoardResponse>("/v1/kitchen/board", { token });
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar os pedidos.", 500);
  }

  if (!board) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Pedidos</h1>
        <ErrorBanner
          message={error?.message ?? "Não foi possível carregar os pedidos."}
          actionHref={error?.code === "MUST_CHANGE_PASSWORD" ? "/dashboard/conta" : undefined}
          actionLabel={error?.code === "MUST_CHANGE_PASSWORD" ? "Ir para Minha conta" : undefined}
        />
      </div>
    );
  }

  return <KitchenBoard initialBoard={board} canConfigure={account?.role === "owner"} />;
}
