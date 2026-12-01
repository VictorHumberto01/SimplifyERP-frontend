import { Boxes } from "lucide-react";
import { ErrorBanner } from "@/components/error-banner";
import { getCurrentAccount, getModules, getSessionToken } from "@/lib/server-session";

/** Área do módulo Estoque. */
export default async function InventoryLayout({ children }: { children: React.ReactNode }) {
  const token = await getSessionToken();
  const [account, modules] = await Promise.all([getCurrentAccount(token), getModules(token)]);
  const accessible = modules.some((m) => m.module === "INVENTORY" && m.accessible);

  if (!accessible) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Estoque</h1>
        <ErrorBanner
          message={
            account?.mustChangePassword
              ? "Você precisa trocar sua senha antes de continuar."
              : "O módulo Estoque não está disponível para esta conta."
          }
          actionHref={account?.mustChangePassword ? "/dashboard/conta" : "/dashboard"}
          actionLabel={account?.mustChangePassword ? "Ir para Minha conta" : "Voltar à visão geral"}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 pb-3 border-b border-white/10">
        <Boxes className="w-3.5 h-3.5" />
        Estoque
      </p>
      {children}
    </div>
  );
}
