"use client";

import { useMemo, useState } from "react";
import { Ban, CheckCircle2, FileText, PackagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { centsToInput, formatBRL, parseBRLToCents } from "@/lib/format";
import type { Product, PurchaseEntry, PurchaseStatus, Supplier } from "@/lib/types";

export interface ReorderRow {
  productId: string;
  name: string;
  supplierId: string | null;
  supplierName: string | null;
  stockQuantity: number;
  minStock: number;
  maxStock: number | null;
  suggestedQuantity: number;
  unitCostCents: number | null;
  estimatedCostCents: number | null;
}

interface Line {
  key: string;
  productId: string;
  quantity: string;
  cost: string;
}

interface Draft {
  id: string | null;
  supplierId: string;
  documentNumber: string;
  issuedAt: string;
  notes: string;
  lines: Line[];
}

const STATUS: Record<PurchaseStatus, { label: string; className: string }> = {
  DRAFT: { label: "Rascunho", className: "bg-amber-500/15 text-amber-300" },
  POSTED: { label: "Lançada", className: "bg-emerald-500/15 text-emerald-300" },
  CANCELED: { label: "Cancelada", className: "bg-white/10 text-stone-400" },
};

let lineSeq = 0;
const newLine = (productId = "", quantity = "", cost = ""): Line => ({ key: `l${++lineSeq}`, productId, quantity, cost });
const today = () => new Date().toLocaleDateString("en-CA");
const dateBR = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "—");

function fromEntry(e: PurchaseEntry): Draft {
  return {
    id: e.id,
    supplierId: e.supplierId ?? "",
    documentNumber: e.documentNumber ?? "",
    issuedAt: e.issuedAt ? e.issuedAt.slice(0, 10) : "",
    notes: e.notes ?? "",
    lines: e.items.map((i) => newLine(i.productId, String(i.quantity), centsToInput(i.unitCostCents))),
  };
}

/**
 * Entradas de mercadoria (compras). O rascunho pode ser conferido com calma;
 * ao lançar, o estoque entra e o custo médio de cada produto é recalculado.
 */
export function PurchasesManager({
  initialPurchases,
  products,
  suppliers,
  suggestion,
}: {
  initialPurchases: PurchaseEntry[];
  products: Product[];
  suppliers: Supplier[];
  suggestion: { supplierId: string | null; rows: ReorderRow[] } | null;
}) {
  const [purchases, setPurchases] = useState(initialPurchases);
  const [draft, setDraft] = useState<Draft | null>(() =>
    suggestion
      ? {
          id: null,
          supplierId: suggestion.supplierId ?? "",
          documentNumber: "",
          issuedAt: today(),
          notes: "Gerada pela sugestão de reposição",
          lines: suggestion.rows.map((r) =>
            newLine(r.productId, String(r.suggestedQuantity), r.unitCostCents != null ? centsToInput(r.unitCostCents) : ""),
          ),
        }
      : null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PurchaseStatus | "ALL">("ALL");

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const supplierName = (id: string | null) => (id ? (suppliers.find((s) => s.id === id)?.name ?? "Fornecedor removido") : "Sem fornecedor");
  const stockProducts = products.filter((p) => p.trackStock && p.active);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setBusy(null);
    }
  }

  const upsert = (p: PurchaseEntry) =>
    setPurchases((list) => (list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [p, ...list]));

  function payload(d: Draft) {
    const items = d.lines
      .filter((l) => l.productId)
      .map((l) => {
        const quantity = Number(l.quantity);
        const unitCostCents = parseBRLToCents(l.cost);
        const name = productById.get(l.productId)?.name ?? "produto";
        if (!Number.isInteger(quantity) || quantity < 1) throw new Error(`Quantidade inválida em "${name}".`);
        if (unitCostCents === null) throw new Error(`Informe o custo unitário de "${name}".`);
        return { productId: l.productId, quantity, unitCostCents };
      });
    return {
      supplierId: d.supplierId || null,
      documentNumber: d.documentNumber.trim() || null,
      issuedAt: d.issuedAt || null,
      notes: d.notes.trim() || null,
      items,
    };
  }

  async function save(d: Draft) {
    const body = payload(d);
    const { purchase } = d.id
      ? await appFetch<{ purchase: PurchaseEntry }>(`inventory/purchases/${d.id}`, { method: "PATCH", body })
      : await appFetch<{ purchase: PurchaseEntry }>("inventory/purchases", { method: "POST", body });
    upsert(purchase);
    return purchase;
  }

  function post(id: string) {
    run(`post-${id}`, async () => {
      const { purchase } = await appFetch<{ purchase: PurchaseEntry }>(`inventory/purchases/${id}/post`, { method: "POST" });
      upsert(purchase);
    });
  }

  const draftTotal = draft
    ? draft.lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (parseBRLToCents(l.cost) ?? 0), 0)
    : 0;
  const setLine = (key: string, patch: Partial<Line>) =>
    setDraft((d) => d && { ...d, lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) });
  const visible = purchases.filter((p) => filter === "ALL" || p.status === filter);

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Compras"
        description="Entrada de mercadorias com nota. Confira o rascunho e lance: o saldo entra no estoque e o custo médio ponderado de cada produto é recalculado."
        actions={
          !draft && (
            <Button onClick={() => setDraft({ id: null, supplierId: "", documentNumber: "", issuedAt: today(), notes: "", lines: [newLine()] })}>
              <Plus className="w-4 h-4" />
              Nova compra
            </Button>
          )
        }
      />
      <div className="mb-4">
        <InlineError message={error} />
      </div>

      {draft && (
        <Card className="p-5 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold flex items-center gap-2">
              <PackagePlus className="w-4 h-4 text-amber-400" />
              {draft.id ? "Editar rascunho" : "Nova entrada de mercadoria"}
            </h2>
            <button onClick={() => setDraft(null)} className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5" title="Fechar">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
            <div>
              <label className={labelClass}>Fornecedor</label>
              <select value={draft.supplierId} onChange={(e) => setDraft({ ...draft, supplierId: e.target.value })} className={inputClass}>
                <option value="">Sem fornecedor</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Nº da nota</label>
              <input value={draft.documentNumber} maxLength={60} onChange={(e) => setDraft({ ...draft, documentNumber: e.target.value })} placeholder="NF 12345" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Emissão</label>
              <input type="date" value={draft.issuedAt} onChange={(e) => setDraft({ ...draft, issuedAt: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Observações</label>
              <input value={draft.notes} maxLength={300} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} className={inputClass} />
            </div>
          </div>

          <div className="rounded-xl border border-white/10 overflow-hidden">
            <div className="grid grid-cols-12 gap-2 px-3 py-2 text-xs uppercase tracking-wider text-stone-500 bg-stone-950/60">
              <span className="col-span-5">Produto</span>
              <span className="col-span-2 text-right">Qtd.</span>
              <span className="col-span-2 text-right">Custo unit. (R$)</span>
              <span className="col-span-2 text-right">Total</span>
              <span />
            </div>
            {draft.lines.map((line) => {
              const product = productById.get(line.productId);
              const lineTotal = (Number(line.quantity) || 0) * (parseBRLToCents(line.cost) ?? 0);
              return (
                <div key={line.key} className="grid grid-cols-12 gap-2 px-3 py-2 items-center border-t border-white/5">
                  <div className="col-span-5">
                    <select
                      value={line.productId}
                      onChange={(e) => {
                        const p = productById.get(e.target.value);
                        const cost = p?.lastPurchaseCostCents ?? p?.costCents;
                        setLine(line.key, { productId: e.target.value, cost: line.cost || (cost != null ? centsToInput(cost) : "") });
                      }}
                      className={inputClass}
                    >
                      <option value="">Selecione...</option>
                      {stockProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.barcode ? ` · ${p.barcode}` : ""}
                        </option>
                      ))}
                    </select>
                    {product && (
                      <p className="mt-1 text-xs text-stone-500">
                        saldo {product.stockQuantity} {product.unit.toLowerCase()} · custo médio{" "}
                        {product.costCents != null ? formatBRL(product.costCents) : "—"}
                        {product.lastPurchaseCostCents != null && ` · última compra ${formatBRL(product.lastPurchaseCostCents)}`}
                      </p>
                    )}
                  </div>
                  <input type="number" min={1} value={line.quantity} onChange={(e) => setLine(line.key, { quantity: e.target.value })} className={`${inputClass} col-span-2 text-right`} />
                  <input inputMode="decimal" value={line.cost} onChange={(e) => setLine(line.key, { cost: e.target.value })} placeholder="0,00" className={`${inputClass} col-span-2 text-right`} />
                  <span className="col-span-2 text-right font-mono text-sm tabular-nums">{formatBRL(lineTotal)}</span>
                  <button
                    onClick={() => setDraft({ ...draft, lines: draft.lines.filter((l) => l.key !== line.key) })}
                    className="justify-self-end p-2 rounded-lg text-stone-500 hover:text-red-300 hover:bg-red-500/10"
                    title="Remover linha"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
            <div className="flex items-center justify-between px-3 py-3 border-t border-white/10">
              <Button variant="ghost" onClick={() => setDraft({ ...draft, lines: [...draft.lines, newLine()] })}>
                <Plus className="w-4 h-4" />
                Adicionar produto
              </Button>
              <span className="text-sm">
                Total da nota <strong className="ml-2 font-mono text-lg text-amber-300">{formatBRL(draftTotal)}</strong>
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              loading={busy === "save"}
              onClick={() =>
                run("save", async () => {
                  await save(draft);
                  setDraft(null);
                })
              }
            >
              Salvar rascunho
            </Button>
            <Button
              loading={busy === "save-post"}
              onClick={() =>
                run("save-post", async () => {
                  if (!window.confirm("Lançar a compra? O estoque entra e o custo médio é recalculado. Não dá para editar depois.")) return;
                  const saved = await save(draft);
                  const { purchase } = await appFetch<{ purchase: PurchaseEntry }>(`inventory/purchases/${saved.id}/post`, { method: "POST" });
                  upsert(purchase);
                  setDraft(null);
                })
              }
            >
              <CheckCircle2 className="w-4 h-4" />
              Lançar no estoque
            </Button>
          </div>
        </Card>
      )}

      <div className="flex gap-2 mb-4">
        {(["ALL", "DRAFT", "POSTED", "CANCELED"] as const).map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`rounded-full px-3 py-1 text-xs border ${filter === status ? "border-amber-400 text-amber-300" : "border-white/10 text-stone-400 hover:text-paper"}`}
          >
            {status === "ALL" ? "Todas" : STATUS[status].label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400">
          <FileText className="w-8 h-8 mx-auto mb-3 text-stone-600" />
          Nenhuma compra {filter === "ALL" ? "registrada" : "neste filtro"}.
        </Card>
      ) : (
        <Card className="divide-y divide-white/5">
          {visible.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-4 p-4">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[p.status].className}`}>{STATUS[p.status].label}</span>
              <div className="flex-1 min-w-48">
                <p className="font-medium">
                  {supplierName(p.supplierId)} {p.documentNumber && <span className="text-stone-400 font-normal">· {p.documentNumber}</span>}
                </p>
                <p className="text-xs text-stone-500">
                  emissão {dateBR(p.issuedAt)} · {p.items.length} produto(s)
                  {p.postedAt && ` · lançada em ${new Date(p.postedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`}
                </p>
              </div>
              <span className="font-mono tabular-nums">{formatBRL(p.totalCents)}</span>
              {p.status === "DRAFT" && (
                <div className="flex gap-1">
                  <button onClick={() => setDraft(fromEntry(p))} className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5" title="Editar">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <Button variant="secondary" loading={busy === `post-${p.id}`} onClick={() => post(p.id)} disabled={p.items.length === 0}>
                    Lançar
                  </Button>
                  <button
                    onClick={() =>
                      window.confirm("Cancelar este rascunho?") &&
                      run(`cancel-${p.id}`, async () => {
                        const { purchase } = await appFetch<{ purchase: PurchaseEntry }>(`inventory/purchases/${p.id}/cancel`, { method: "POST" });
                        upsert(purchase);
                      })
                    }
                    className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                    title="Cancelar rascunho"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
