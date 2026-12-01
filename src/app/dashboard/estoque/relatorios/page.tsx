import Link from "next/link";
import { AlertTriangle, PackagePlus } from "lucide-react";
import { ErrorBanner } from "@/components/error-banner";
import { Card, PageHeader } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import { loadAll } from "@/lib/server-load";
import type { ReorderRow } from "../compras/purchases-manager";
import { PrintButton } from "./print-button";

interface Valuation {
  totalCostCents: number;
  totalPriceCents: number;
  productsWithoutCost: number;
  negativeStock: number;
  rows: { productId: string; name: string; category: string | null; quantity: number; unitCostCents: number | null; totalCostCents: number; totalPriceCents: number }[];
}
interface Abc {
  days: number;
  totalRevenueCents: number;
  rows: { productId: string; name: string; quantity: number; revenueCents: number; costCents: number | null; marginCents: number | null; sharePercent: number; abcClass: "A" | "B" | "C" }[];
}
interface Stale {
  days: number;
  rows: { productId: string; name: string; stockQuantity: number; tiedUpCents: number | null }[];
}

const PERIODS = [7, 30, 90, 180];
const ABC_STYLE = { A: "bg-emerald-500/15 text-emerald-300", B: "bg-amber-500/15 text-amber-300", C: "bg-white/10 text-stone-400" };

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "warn" }) {
  return (
    <Card className="p-5">
      <p className="text-xs uppercase tracking-wider text-stone-400 mb-2">{label}</p>
      <p className={`font-display text-2xl ${tone === "warn" ? "text-red-300" : ""}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
    </Card>
  );
}

function Section({ title, description, actions, children }: { title: string; description: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-stone-400">{description}</p>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Relatórios do Estoque: posição valorizada, curva ABC, reposição e produtos parados. */
export default async function InventoryReportsPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const { dias } = await searchParams;
  const days = PERIODS.includes(Number(dias)) ? Number(dias) : 30;
  const result = await loadAll<[Valuation, Abc, { rows: ReorderRow[]; estimatedTotalCents: number }, Stale]>(
    ["/v1/inventory/reports/valuation", `/v1/inventory/reports/abc?days=${days}`, "/v1/inventory/reports/reorder", `/v1/inventory/reports/stale?days=${days}`],
    "Não foi possível carregar os relatórios.",
  );
  if (!result.data) return <ErrorBanner message={result.error} />;
  const [valuation, abc, reorder, stale] = result.data;

  const bySupplier = new Map<string, { supplierId: string | null; name: string; rows: ReorderRow[]; total: number }>();
  for (const row of reorder.rows) {
    const key = row.supplierId ?? "";
    const group = bySupplier.get(key) ?? { supplierId: row.supplierId, name: row.supplierName ?? "Sem fornecedor definido", rows: [], total: 0 };
    group.rows.push(row);
    group.total += row.estimatedCostCents ?? 0;
    bySupplier.set(key, group);
  }
  const abcCount = { A: 0, B: 0, C: 0 };
  for (const row of abc.rows) abcCount[row.abcClass] += 1;
  const tiedUp = stale.rows.reduce((sum, r) => sum + (r.tiedUpCents ?? 0), 0);

  return (
    <div className="max-w-6xl space-y-10">
      <PageHeader
        title="Relatórios do estoque"
        description="Quanto vale o seu estoque, o que mais gira, o que precisa comprar e o que está parado."
        actions={
          <div className="flex items-center gap-2 print:hidden">
            <span className="text-xs text-stone-500">Período de vendas:</span>
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={`?dias=${p}`}
                className={`rounded-full px-3 py-1 text-xs border ${p === days ? "border-amber-400 text-amber-300" : "border-white/10 text-stone-400 hover:text-paper"}`}
              >
                {p} dias
              </Link>
            ))}
            <PrintButton />
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Estoque a custo" value={formatBRL(valuation.totalCostCents)} hint="saldo × custo médio" />
        <Stat label="Estoque a preço de venda" value={formatBRL(valuation.totalPriceCents)} hint={`margem potencial ${formatBRL(valuation.totalPriceCents - valuation.totalCostCents)}`} />
        <Stat label="Para repor" value={String(reorder.rows.length)} hint={`compra estimada ${formatBRL(reorder.estimatedTotalCents)}`} tone={reorder.rows.length ? "warn" : undefined} />
        <Stat label={`Parados há ${days} dias`} value={String(stale.rows.length)} hint={`${formatBRL(tiedUp)} empatados`} />
      </div>

      {(valuation.productsWithoutCost > 0 || valuation.negativeStock > 0) && (
        <p className="flex items-center gap-2 text-sm text-amber-200">
          <AlertTriangle className="w-4 h-4" />
          {valuation.productsWithoutCost > 0 && `${valuation.productsWithoutCost} produto(s) com saldo e sem custo (lance uma compra ou informe o custo). `}
          {valuation.negativeStock > 0 && `${valuation.negativeStock} produto(s) com saldo negativo (faça um inventário).`}
        </p>
      )}

      <Section
        title="Sugestão de compra"
        description="Produtos no estoque mínimo ou abaixo, completando até o estoque ideal (ou o dobro do mínimo)."
        actions={
          reorder.rows.length > 0 && (
            <Link href="/dashboard/estoque/compras?sugestao=todos" className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold px-4 py-2 text-sm print:hidden">
              <PackagePlus className="w-4 h-4" />
              Gerar compra com tudo
            </Link>
          )
        }
      >
        {reorder.rows.length === 0 ? (
          <Card className="p-6 text-sm text-stone-400">Nada abaixo do mínimo. 👌</Card>
        ) : (
          <div className="space-y-4">
            {[...bySupplier.values()].map((group) => (
              <Card key={group.supplierId ?? "none"}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
                  <p className="font-medium">{group.name}</p>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-stone-400">estimado {formatBRL(group.total)}</span>
                    {group.supplierId && (
                      <Link href={`/dashboard/estoque/compras?sugestao=${group.supplierId}`} className="text-amber-300 hover:text-amber-200 print:hidden">
                        Gerar compra →
                      </Link>
                    )}
                  </div>
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-white/5">
                    {group.rows.map((r) => (
                      <tr key={r.productId}>
                        <td className="px-4 py-2">{r.name}</td>
                        <td className="px-4 py-2 text-right text-red-300 tabular-nums">saldo {r.stockQuantity}</td>
                        <td className="px-4 py-2 text-right text-stone-500 tabular-nums">mín. {r.minStock}{r.maxStock != null && ` · ideal ${r.maxStock}`}</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">comprar {r.suggestedQuantity}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-400 w-28">{r.estimatedCostCents != null ? formatBRL(r.estimatedCostCents) : "sem custo"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Section
        title={`Curva ABC — últimos ${days} dias`}
        description={`Faturamento por produto: A soma ~80% das vendas (${abcCount.A}), B os próximos 15% (${abcCount.B}), C o restante (${abcCount.C}).`}
      >
        {abc.rows.length === 0 ? (
          <Card className="p-6 text-sm text-stone-400">Nenhuma venda de produto do estoque no período.</Card>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-stone-500 border-b border-white/10">
                  <th className="px-4 py-3 font-medium">Classe</th>
                  <th className="px-4 py-3 font-medium">Produto</th>
                  <th className="px-4 py-3 font-medium text-right">Qtd.</th>
                  <th className="px-4 py-3 font-medium text-right">Faturamento</th>
                  <th className="px-4 py-3 font-medium text-right">CMV</th>
                  <th className="px-4 py-3 font-medium text-right">Margem</th>
                  <th className="px-4 py-3 font-medium text-right">% vendas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {abc.rows.map((r) => (
                  <tr key={r.productId}>
                    <td className="px-4 py-2">
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${ABC_STYLE[r.abcClass]}`}>{r.abcClass}</span>
                    </td>
                    <td className="px-4 py-2">{r.name}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.quantity}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatBRL(r.revenueCents)}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-400">{r.costCents != null ? formatBRL(r.costCents) : "—"}</td>
                    <td className={`px-4 py-2 text-right font-mono tabular-nums ${r.marginCents != null && r.marginCents < 0 ? "text-red-300" : "text-emerald-300"}`}>
                      {r.marginCents != null ? formatBRL(r.marginCents) : "—"}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-stone-400">{r.sharePercent.toLocaleString("pt-BR")}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </Section>

      <Section title="Posição valorizada" description="Saldo atual de cada produto a custo médio e a preço de venda.">
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-stone-500 border-b border-white/10">
                <th className="px-4 py-3 font-medium">Produto</th>
                <th className="px-4 py-3 font-medium text-right">Saldo</th>
                <th className="px-4 py-3 font-medium text-right">Custo médio</th>
                <th className="px-4 py-3 font-medium text-right">Total a custo</th>
                <th className="px-4 py-3 font-medium text-right">Total a preço</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {valuation.rows.map((r) => (
                <tr key={r.productId}>
                  <td className="px-4 py-2">
                    {r.name} {r.category && <span className="text-xs text-stone-500">· {r.category}</span>}
                  </td>
                  <td className={`px-4 py-2 text-right tabular-nums ${r.quantity < 0 ? "text-red-300" : ""}`}>{r.quantity}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-400">{r.unitCostCents != null ? formatBRL(r.unitCostCents) : "—"}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{formatBRL(r.totalCostCents)}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-400">{formatBRL(r.totalPriceCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Section>

      <Section title={`Sem venda há ${days} dias`} description="Produtos com saldo que não venderam no período — dinheiro parado na prateleira.">
        {stale.rows.length === 0 ? (
          <Card className="p-6 text-sm text-stone-400">Todos os produtos com saldo venderam no período.</Card>
        ) : (
          <Card className="divide-y divide-white/5">
            {stale.rows.map((r) => (
              <div key={r.productId} className="flex items-center justify-between px-4 py-2 text-sm">
                <span>{r.name}</span>
                <span className="text-stone-400 tabular-nums">
                  {r.stockQuantity} un · {r.tiedUpCents != null ? formatBRL(r.tiedUpCents) : "sem custo"}
                </span>
              </div>
            ))}
          </Card>
        )}
      </Section>
    </div>
  );
}
