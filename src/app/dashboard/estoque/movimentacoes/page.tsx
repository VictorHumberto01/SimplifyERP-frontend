import { ErrorBanner } from "@/components/error-banner";
import { Card, PageHeader, inputClass, labelClass } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import { loadAll } from "@/lib/server-load";
import { MOVEMENT_LABELS, type ProductNames, type StockMovement, type StockMovementType } from "@/lib/types";

type Search = { productId?: string; type?: string; from?: string; to?: string };

const IN_TYPES: StockMovementType[] = ["IN", "PURCHASE", "SALE_REVERSAL"];

/** Kardex: toda entrada e saída, com saldo após cada movimento, custo e preço. */
export default async function MovementsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const query = new URLSearchParams(
    Object.entries(search).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""),
  ).toString();
  const result = await loadAll<[{ movements: StockMovement[]; products: ProductNames }]>(
    [`/v1/inventory/movements${query ? `?${query}` : ""}`],
    "Não foi possível carregar as movimentações.",
  );
  if (!result.data) return <ErrorBanner message={result.error} />;
  const [{ movements, products }] = result.data;
  const productList = Object.entries(products).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const selected = search.productId ? products[search.productId] : null;

  const totals = movements.reduce(
    (acc, m) => {
      if (m.quantity > 0) acc.in += m.quantity;
      else acc.out += -m.quantity;
      return acc;
    },
    { in: 0, out: 0 },
  );

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Movimentações"
        description="O kardex do estoque: cada entrada, venda, perda, acerto e inventário, com o saldo depois do movimento e o custo usado."
      />

      <Card className="p-4 mb-6">
        <form className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
          <div className="col-span-2">
            <label className={labelClass}>Produto</label>
            <select name="productId" defaultValue={search.productId ?? ""} className={inputClass}>
              <option value="">Todos</option>
              {productList.map(([id, p]) => (
                <option key={id} value={id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Tipo</label>
            <select name="type" defaultValue={search.type ?? ""} className={inputClass}>
              <option value="">Todos</option>
              {(Object.keys(MOVEMENT_LABELS) as StockMovementType[]).map((type) => (
                <option key={type} value={type}>
                  {MOVEMENT_LABELS[type]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>De</label>
            <input type="date" name="from" defaultValue={search.from ?? ""} className={inputClass} />
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className={labelClass}>Até</label>
              <input type="date" name="to" defaultValue={search.to ?? ""} className={inputClass} />
            </div>
            <button type="submit" className="rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold px-4 py-2.5 text-sm">
              Filtrar
            </button>
          </div>
        </form>
      </Card>

      <div className="flex flex-wrap gap-6 mb-4 text-sm text-stone-400">
        <span>{movements.length} movimento(s){movements.length === 500 && " (mostrando os 500 mais recentes)"}</span>
        <span className="text-emerald-300">entradas +{totals.in}</span>
        <span className="text-red-300">saídas −{totals.out}</span>
        {selected && (
          <span className="text-paper">
            saldo atual de {selected.name}: <strong>{selected.stockQuantity} {selected.unit.toLowerCase()}</strong>
          </span>
        )}
      </div>

      {movements.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400">Nenhuma movimentação encontrada.</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-stone-500 border-b border-white/10">
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-4 py-3 font-medium">Produto</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium text-right">Qtd.</th>
                <th className="px-4 py-3 font-medium text-right">Saldo</th>
                <th className="px-4 py-3 font-medium text-right">Custo unit.</th>
                <th className="px-4 py-3 font-medium text-right">Preço unit.</th>
                <th className="px-4 py-3 font-medium">Motivo / documento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {movements.map((m) => (
                <tr key={m.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5 whitespace-nowrap text-stone-400">
                    {new Date(m.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </td>
                  <td className="px-4 py-2.5">{(m.productId && products[m.productId]?.name) ?? "Produto removido"}</td>
                  <td className="px-4 py-2.5">
                    <span className={IN_TYPES.includes(m.type) ? "text-emerald-300" : m.type === "SALE" ? "text-amber-300" : "text-stone-300"}>
                      {MOVEMENT_LABELS[m.type]}
                    </span>
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums ${m.quantity > 0 ? "text-emerald-300" : "text-red-300"}`}>
                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{m.balanceAfter}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-stone-400">
                    {m.unitCostCents != null ? formatBRL(m.unitCostCents) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-stone-400">
                    {m.unitPriceCents != null ? formatBRL(m.unitPriceCents) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-stone-400 max-w-64 truncate" title={m.reason ?? undefined}>
                    {m.reason ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
