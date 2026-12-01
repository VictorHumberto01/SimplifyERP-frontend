import { UtensilsCrossed } from "lucide-react";
import { ErrorBanner } from "@/components/error-banner";
import { getCurrentAccount, getModules, getSessionToken } from "@/lib/server-session";
import { ModuleTabs } from "@/components/module-tabs";

const BASE = "/dashboard/cardapio-digital";
const TABS = [
  { href: BASE, label: "Visão geral", exact: true },
  { href: `${BASE}/pedidos`, label: "Pedidos" },
  { href: `${BASE}/cardapio`, label: "Cardápio" },
  { href: `${BASE}/mesas`, label: "Mesas e QR Codes" },
];

/** Área do módulo Cardápio Digital: cabeçalho do módulo + abas das suas telas. */
export default async function DigitalMenuLayout({ children }: { children: React.ReactNode }) {
  const token = await getSessionToken();
  const [account, modules] = await Promise.all([getCurrentAccount(token), getModules(token)]);
  const accessible = modules.some((m) => m.module === "DIGITAL_MENU" && m.accessible);

  if (!accessible) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Cardápio Digital</h1>
        <ErrorBanner
          message={
            account?.mustChangePassword
              ? "Você precisa trocar sua senha antes de continuar."
              : "O módulo Cardápio Digital não está disponível para esta conta."
          }
          actionHref={account?.mustChangePassword ? "/dashboard/conta" : "/dashboard"}
          actionLabel={account?.mustChangePassword ? "Ir para Minha conta" : "Voltar à visão geral"}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 mb-3">
          <UtensilsCrossed className="w-3.5 h-3.5" />
          Cardápio Digital
        </p>
        <ModuleTabs tabs={TABS} ariaLabel="Seções do Cardápio Digital" />
      </div>
      {children}
    </div>
  );
}
