import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, ClipboardList, QrCode, UtensilsCrossed } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import type { DiningTable, KitchenOrder, Menu } from "@/lib/types";

const BASE = "/dashboard/cardapio-digital";

interface Overview {
  menu: Menu;
  tables: DiningTable[];
  orders: KitchenOrder[];
}

async function loadOverview(token: string | undefined): Promise<Overview | null> {
  try {
    const [{ menu }, { tables }, { orders }] = await Promise.all([
      apiFetch<{ menu: Menu }>("/v1/menu", { token }),
      apiFetch<{ tables: DiningTable[] }>("/v1/tables", { token }),
      apiFetch<{ orders: KitchenOrder[] }>("/v1/kitchen/board", { token }),
    ]);
    return { menu, tables, orders };
  } catch {
    return null;
  }
}

function Stat({ label, value, hint, href }: { label: string; value: string; hint: string; href: string }) {
  return (
    <Link
      href={href}
      className="group rounded-2xl bg-stone-900/90 border border-white/10 p-5 hover:border-amber-500/40 transition-colors"
    >
      <p className="text-xs uppercase tracking-wider text-stone-400 mb-2">{label}</p>
      <p className="font-display text-3xl mb-1">{value}</p>
      <p className="text-xs text-stone-500 group-hover:text-stone-300">{hint}</p>
    </Link>
  );
}

export default async function DigitalMenuOverviewPage() {
  const token = await getSessionToken();
  const [account, overview] = await Promise.all([getCurrentAccount(token), loadOverview(token)]);
  const isOwner = account?.role === "owner";

  if (!overview) {
    return <p className="text-sm text-stone-400">Não foi possível carregar o resumo do módulo.</p>;
  }

  const { menu, tables, orders } = overview;
  const count = (status: KitchenOrder["status"]) => orders.filter((o) => o.status === status).length;
  const available = menu.items.filter((i) => i.available).length;

  const steps = [
    { title: "Cadastre os itens do cardápio", href: `${BASE}/cardapio`, done: menu.items.length > 0, icon: UtensilsCrossed },
    { title: "Publique o cardápio", href: `${BASE}/cardapio`, done: menu.published, icon: CheckCircle2 },
    { title: "Crie as mesas e imprima os QR Codes", href: `${BASE}/mesas`, done: tables.length > 0, icon: QrCode },
  ];
  const pending = steps.filter((s) => !s.done).length;

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <h1 className="font-display text-3xl mb-2">Visão geral</h1>
        <p className="text-sm text-stone-400">
          Cardápio por QR Code: o cliente pede pelo celular e o pedido chega no painel de pedidos.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat
          label="Pedidos em andamento"
          value={String(orders.length)}
          hint={`${count("PENDING")} novos · ${count("PREPARING")} em preparo · ${count("READY")} prontos`}
          href={`${BASE}/pedidos`}
        />
        <Stat
          label="Cardápio"
          value={menu.published ? "Publicado" : "Rascunho"}
          hint={`${available} de ${menu.items.length} itens disponíveis`}
          href={`${BASE}/cardapio`}
        />
        <Stat
          label="Mesas"
          value={String(tables.length)}
          hint={tables.length === 1 ? "1 QR Code ativo" : `${tables.length} QR Codes ativos`}
          href={`${BASE}/mesas`}
        />
      </div>

      {isOwner && pending > 0 && (
        <section className="rounded-2xl bg-stone-900/90 border border-white/10 p-6">
          <h2 className="font-semibold mb-1">Primeiros passos</h2>
          <p className="text-sm text-stone-400 mb-5">
            Faltam {pending} {pending === 1 ? "passo" : "passos"} para seus clientes pedirem pelo celular.
          </p>
          <ol className="space-y-1">
            {steps.map((step) => (
              <li key={step.title}>
                <Link href={step.href} className="group flex items-center gap-3 rounded-xl p-3 -mx-3 hover:bg-white/5">
                  {step.done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-stone-600 shrink-0" />
                  )}
                  <span className={`flex-1 text-sm ${step.done ? "text-stone-500 line-through" : "text-paper"}`}>
                    {step.title}
                  </span>
                  <ArrowRight className="w-4 h-4 text-stone-600 group-hover:text-amber-400" />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {pending === 0 && (
        <Link
          href={`${BASE}/pedidos`}
          className="flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 text-sm text-emerald-200 hover:bg-emerald-500/10"
        >
          <ClipboardList className="w-5 h-5 text-emerald-400" />
          <span className="flex-1">Tudo pronto para receber pedidos. Abra o painel de pedidos para acompanhar em tempo real.</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
