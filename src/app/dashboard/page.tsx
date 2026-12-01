import Link from "next/link";
import { ArrowRight, Building2, Puzzle, UserPlus, UsersRound } from "lucide-react";
import { ModuleIcon } from "@/components/module-icon";
import { apiFetch } from "@/lib/api";
import { MODULE_HOME, MODULES, type ModuleKey, type ModuleStatus } from "@/lib/modules";
import { getCurrentAccount, getModules, getSessionToken, isStaff, type CurrentAccount } from "@/lib/server-session";
import type { BillingReport, KitchenOrder, Menu, Product, TenantSummary } from "@/lib/types";
import { formatBRL } from "@/lib/format";

/** Resumo curto de cada módulo para o card da visão geral. */
async function moduleSummary(module: ModuleKey, token: string | undefined): Promise<string | null> {
  try {
    if (module === "DIGITAL_MENU") {
      const [{ orders }, { menu }] = await Promise.all([
        apiFetch<{ orders: KitchenOrder[] }>("/v1/kitchen/board", { token }),
        apiFetch<{ menu: Menu }>("/v1/menu", { token }),
      ]);
      const inProgress = orders.length === 1 ? "1 pedido em andamento" : `${orders.length} pedidos em andamento`;
      return `${inProgress} · cardápio ${menu.published ? "publicado" : "em rascunho"}`;
    }
    if (module === "POS") {
      const { report } = await apiFetch<{ report: BillingReport }>("/v1/pos/billing", { token });
      const openCash = report.cashSessions.filter((c) => c.status === "OPEN").length;
      const profit = report.grossProfitCents != null ? ` · lucro ${formatBRL(report.grossProfitCents)}` : "";
      return `${formatBRL(report.netCents)} faturados hoje${profit} · ${openCash ? `${openCash} caixa(s) aberto(s)` : "caixas fechados"}`;
    }
    if (module === "INVENTORY") {
      const { products } = await apiFetch<{ products: Product[] }>("/v1/inventory/products", { token });
      const low = products.filter((p) => p.lowStock).length;
      const value = products.reduce((sum, p) => sum + (p.trackStock && p.stockQuantity > 0 && p.costCents != null ? p.stockQuantity * p.costCents : 0), 0);
      return `${products.length} ${products.length === 1 ? "produto" : "produtos"} · ${formatBRL(value)} a custo${low ? ` · ${low} abaixo do mínimo` : ""}`;
    }
  } catch {
    return null;
  }
  return null;
}

function ModuleCard({ status, summary }: { status: ModuleStatus; summary: string | null }) {
  const info = MODULES[status.module];
  const href = MODULE_HOME[status.module];

  const body = (
    <>
      <div className="flex items-start justify-between mb-6">
        <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-300 flex items-center justify-center">
          <ModuleIcon module={status.module} className="w-5 h-5" />
        </div>
        {href ? (
          <ArrowRight className="w-4 h-4 text-stone-600 group-hover:text-amber-400 transition-colors" />
        ) : (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 border border-white/10 rounded-full px-2 py-0.5">
            Em breve
          </span>
        )}
      </div>
      <h2 className="font-display text-xl mb-1">{info.name}</h2>
      <p className="text-sm text-stone-400">{info.description}</p>
      {summary && <p className="mt-4 pt-4 border-t border-white/5 text-xs text-stone-300">{summary}</p>}
    </>
  );

  const className = "group rounded-2xl bg-stone-900/90 border border-white/10 p-6 transition-colors";
  return href ? (
    <Link href={href} className={`${className} hover:border-amber-500/40`}>
      {body}
    </Link>
  ) : (
    <div className={`${className} opacity-70`}>{body}</div>
  );
}

function ShortcutCard({ href, icon, title, description }: { href: string; icon: React.ReactNode; title: string; description: string }) {
  return (
    <Link
      href={href}
      className="group rounded-2xl bg-stone-900/90 border border-white/10 p-6 hover:border-amber-500/40 transition-colors"
    >
      <div className="flex items-start justify-between mb-6">
        <div className="w-11 h-11 rounded-xl bg-white/5 text-amber-300 flex items-center justify-center">{icon}</div>
        <ArrowRight className="w-4 h-4 text-stone-600 group-hover:text-amber-400 transition-colors" />
      </div>
      <h2 className="font-display text-xl mb-1">{title}</h2>
      <p className="text-sm text-stone-400">{description}</p>
    </Link>
  );
}

async function StaffOverview({ account, token }: { account: CurrentAccount; token: string | undefined }) {
  let clients: number | null = null;
  try {
    clients = (await apiFetch<{ tenants: TenantSummary[] }>("/v1/admin/tenants", { token })).tenants.length;
  } catch {
    clients = null;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      <ShortcutCard
        href="/dashboard/clientes"
        icon={<Building2 className="w-5 h-5" />}
        title="Clientes"
        description={
          clients === null
            ? "Negócios atendidos e módulos liberados no plano de cada um."
            : `${clients} ${clients === 1 ? "cliente atendido" : "clientes atendidos"} · libere módulos do plano.`
        }
      />
      <ShortcutCard
        href="/dashboard/tenants/novo"
        icon={<UserPlus className="w-5 h-5" />}
        title="Novo cliente"
        description="Cadastre um negócio, o admin dele e os módulos do plano."
      />
      {account.role === "super_admin" && (
        <ShortcutCard
          href="/dashboard/consultores"
          icon={<UsersRound className="w-5 h-5" />}
          title="Consultores"
          description="Equipe da Simplify que atende os clientes."
        />
      )}
    </div>
  );
}

export default async function DashboardPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);
  const firstName = account?.name.split(" ")[0];

  if (account && isStaff(account)) {
    return (
      <div className="max-w-6xl">
        <h1 className="font-display text-3xl mb-2">Visão geral</h1>
        <p className="text-stone-400 text-sm mb-8">Olá, {firstName}. Atalhos da equipe Simplify.</p>
        <StaffOverview account={account} token={token} />
      </div>
    );
  }

  const modules = await getModules(token);
  const accessible = modules.filter((m) => m.accessible);
  const summaries = await Promise.all(accessible.map((m) => moduleSummary(m.module, token)));
  const turnedOff = modules.filter((m) => m.allowed && !m.enabled).length;
  const isOwner = account?.role === "owner";

  return (
    <div className="max-w-6xl">
      <h1 className="font-display text-3xl mb-2">Visão geral</h1>
      <p className="text-stone-400 text-sm mb-8">
        {firstName ? `Olá, ${firstName}. ` : ""}
        {accessible.length > 0 ? "Seus módulos ativos:" : ""}
      </p>

      {accessible.length === 0 ? (
        <div className="rounded-2xl bg-stone-900/90 border border-white/10 p-10 text-center text-sm text-stone-400">
          {account?.mustChangePassword ? (
            <>
              Troque sua senha em{" "}
              <Link href="/dashboard/conta" className="text-amber-400 font-semibold hover:text-amber-300">
                Minha conta
              </Link>{" "}
              para começar.
            </>
          ) : isOwner ? (
            <>
              Nenhum módulo ativo.{" "}
              <Link href="/dashboard/modulos" className="text-amber-400 font-semibold hover:text-amber-300">
                Ative um módulo
              </Link>{" "}
              para começar.
            </>
          ) : (
            "Nenhum módulo disponível para esta conta. Fale com o administrador do negócio."
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {accessible.map((status, index) => (
            <ModuleCard key={status.module} status={status} summary={summaries[index]} />
          ))}
          {isOwner && (
            <Link
              href="/dashboard/modulos"
              className="rounded-2xl border border-dashed border-white/15 p-6 flex flex-col items-center justify-center text-center gap-2 text-sm text-stone-400 hover:text-paper hover:border-white/30 transition-colors"
            >
              <Puzzle className="w-5 h-5" />
              Gerenciar módulos
              {turnedOff > 0 && (
                <span className="text-xs text-stone-500">
                  {turnedOff} {turnedOff === 1 ? "módulo liberado está desligado" : "módulos liberados estão desligados"}
                </span>
              )}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
