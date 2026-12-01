import { cookies } from "next/headers";
import { apiFetch, ApiError } from "@/lib/api";
import { DEVICE_COOKIE, readTokenClaim, TERMINAL_SESSION_COOKIE } from "@/lib/session";
import type { BoardResponse } from "../dashboard/cardapio-digital/pedidos/kitchen-board";
import type { PosBoardData } from "../dashboard/pdv/pos-board";
import type { CashSession, PosCatalog, PosTab, Product } from "@/lib/types";
import { PairScreen } from "./pair-screen";
import { PinScreen } from "./pin-screen";
import { TerminalShell, type TerminalStation } from "./terminal-shell";

/**
 * Computador da estação. Três estados, como nos PDVs (Square/Toast/Odoo):
 * 1. não pareado → digita o código gerado pelo admin;
 * 2. pareado, sem operador → tela de PIN;
 * 3. operador identificado → telas dos módulos da estação.
 */
export default async function TerminalPage() {
  const cookieStore = await cookies();
  const deviceToken = cookieStore.get(DEVICE_COOKIE)?.value;
  if (!deviceToken) return <PairScreen />;

  let station: TerminalStation;
  try {
    ({ workstation: station } = await apiFetch<{ workstation: TerminalStation }>("/v1/terminal/me", {
      headers: { "x-device-token": deviceToken },
    }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return <PairScreen disconnected />;
    return (
      <main className="min-h-screen flex items-center justify-center p-8 text-center text-stone-400">
        Não foi possível falar com o servidor. Verifique a internet; a tela tenta de novo ao recarregar.
      </main>
    );
  }

  // Sessão de operador só vale para a estação em que o PIN foi digitado.
  const sessionToken = cookieStore.get(TERMINAL_SESSION_COOKIE)?.value;
  let operator: { name: string } | null = null;
  if (sessionToken && readTokenClaim(sessionToken, "wsid") === station.id) {
    try {
      const { account } = await apiFetch<{ account: { name: string; role: string } }>("/v1/auth/me", { token: sessionToken });
      operator = account.role === "operator" ? account : null;
    } catch {
      operator = null;
    }
  }

  if (!operator) return <PinScreen station={station} />;

  let kitchenBoard: BoardResponse | null = null;
  if (station.modules.includes("DIGITAL_MENU")) {
    kitchenBoard = await apiFetch<BoardResponse>("/v1/kitchen/board", { token: sessionToken }).catch(() => null);
  }

  let posBoard: PosBoardData | null = null;
  if (station.modules.includes("POS")) {
    posBoard = await Promise.all([
      apiFetch<{ tabs: PosTab[]; workstations: Record<string, string> }>("/v1/pos/tabs", { token: sessionToken }),
      apiFetch<PosCatalog>("/v1/pos/catalog", { token: sessionToken }),
      apiFetch<{ session: CashSession | null }>("/v1/pos/cash", { token: sessionToken }),
    ])
      .then(([{ tabs, workstations }, catalog, { session }]) => ({ tabs, catalog, workstations, cash: session }))
      .catch(() => null);
  }

  let products: Product[] | null = null;
  if (station.modules.includes("INVENTORY")) {
    products = await apiFetch<{ products: Product[] }>("/v1/inventory/products", { token: sessionToken })
      .then((r) => r.products)
      .catch(() => null);
  }

  return (
    <TerminalShell
      station={station}
      operatorName={operator.name}
      kitchenBoard={kitchenBoard}
      posBoard={posBoard}
      products={products}
    />
  );
}
