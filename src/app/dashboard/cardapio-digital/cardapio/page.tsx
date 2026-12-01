import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import type { DiningTable, Menu } from "@/lib/types";
import { MenuEditor } from "./menu-editor";

export default async function CardapioPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);

  let menu: Menu | null = null;
  let tables: DiningTable[] = [];
  let error: ApiError | null = null;

  try {
    [{ menu }, { tables }] = await Promise.all([
      apiFetch<{ menu: Menu }>("/v1/menu", { token }),
      apiFetch<{ tables: DiningTable[] }>("/v1/tables", { token }),
    ]);
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar o cardápio.", 500);
  }

  if (error || !menu) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Cardápio</h1>
        <ErrorBanner
          message={error?.message ?? "Não foi possível carregar o cardápio."}
          actionHref={error?.code === "MUST_CHANGE_PASSWORD" ? "/dashboard/conta" : undefined}
          actionLabel={error?.code === "MUST_CHANGE_PASSWORD" ? "Ir para Minha conta" : undefined}
        />
      </div>
    );
  }

  return (
    <MenuEditor
      initialMenu={menu}
      canEdit={account?.role === "owner"}
      previewToken={tables[0]?.qrCodeToken ?? null}
    />
  );
}
