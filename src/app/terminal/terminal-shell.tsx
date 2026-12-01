"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, UserRound } from "lucide-react";
import { ModuleIcon } from "@/components/module-icon";
import { MODULES, type ModuleKey } from "@/lib/modules";
import { KitchenBoard, type BoardResponse } from "../dashboard/cardapio-digital/pedidos/kitchen-board";
import { PosBoard, type PosBoardData } from "../dashboard/pdv/pos-board";
import { ProductsManager } from "../dashboard/estoque/products-manager";
import type { Product } from "@/lib/types";
import { useClock } from "./use-clock";

export interface TerminalStation {
  id: string;
  name: string;
  establishmentName: string;
  modules: ModuleKey[];
}

/**
 * Tela da estação com o operador identificado: só os módulos que ela carrega,
 * quem está operando e "Bloquear" (volta para o PIN). Sem menu do painel e sem
 * configurações de conta — como um caixa de supermercado.
 */
export function TerminalShell({
  station,
  operatorName,
  kitchenBoard,
  posBoard,
  products,
}: {
  station: TerminalStation;
  operatorName: string;
  kitchenBoard: BoardResponse | null;
  posBoard: PosBoardData | null;
  products: Product[] | null;
}) {
  const router = useRouter();
  const clock = useClock();
  const [active, setActive] = useState<ModuleKey | null>(station.modules[0] ?? null);
  const [locking, setLocking] = useState(false);

  async function lock() {
    setLocking(true);
    await fetch("/api/terminal/lock", { method: "POST" });
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-white/10 px-6 py-3">
        <div className="mr-auto">
          <p className="font-display text-xl leading-tight">{station.name}</p>
          <p className="text-xs text-stone-500">{station.establishmentName}</p>
        </div>

        {station.modules.length > 1 && (
          <nav className="flex gap-1 rounded-xl bg-white/5 p-1">
            {station.modules.map((module) => (
              <button
                key={module}
                onClick={() => setActive(module)}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors ${
                  active === module ? "bg-white/10 text-paper font-semibold" : "text-stone-400 hover:text-paper"
                }`}
              >
                <ModuleIcon module={module} className="w-4 h-4" />
                {MODULES[module]?.name ?? module}
              </button>
            ))}
          </nav>
        )}

        <span className="font-mono text-sm tabular-nums text-stone-400">{clock}</span>
        <span className="flex items-center gap-2 text-sm text-stone-300">
          <UserRound className="w-4 h-4 text-amber-300" />
          {operatorName}
        </span>
        <button
          onClick={lock}
          disabled={locking}
          className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          <Lock className="w-4 h-4" />
          Bloquear
        </button>
      </header>

      <main className="flex-1 min-h-0 p-6">
        {!active ? (
          <p className="pt-20 text-center text-stone-400">
            Nenhum módulo ativo nesta estação. Fale com o administrador do negócio.
          </p>
        ) : active === "DIGITAL_MENU" && kitchenBoard ? (
          <KitchenBoard initialBoard={kitchenBoard} canConfigure={false} apiBase="/api/terminal/app" />
        ) : active === "POS" && posBoard ? (
          <PosBoard initialData={posBoard} apiBase="/api/terminal/app" />
        ) : active === "INVENTORY" && products ? (
          <ProductsManager initialProducts={products} canDelete={false} apiBase="/api/terminal/app" />
        ) : (
          <div className="pt-20 text-center">
            <ModuleIcon module={active} className="w-10 h-10 mx-auto mb-4 text-stone-600" />
            <p className="font-display text-2xl mb-2">{MODULES[active]?.name ?? active}</p>
            <p className="text-sm text-stone-400">A tela deste módulo na estação chega em breve.</p>
          </div>
        )}
      </main>
    </div>
  );
}
