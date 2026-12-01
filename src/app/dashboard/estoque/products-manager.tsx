"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowDownToLine, History, MinusCircle, Pencil, Plus, Scale, Search, Trash2, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputBaseClass, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { centsToInput, formatBRL, parseBRLToCents } from "@/lib/format";
import { PRODUCT_UNITS, type Product, type Supplier } from "@/lib/types";

interface ProductDraft {
  name: string;
  price: string;
  category: string;
  barcode: string;
  sku: string;
  brand: string;
  supplierId: string;
  cost: string;
  unit: Product["unit"];
  minStock: string;
  maxStock: string;
  initialStock: string;
  trackStock: boolean;
}

const emptyDraft: ProductDraft = {
  name: "",
  price: "",
  category: "",
  barcode: "",
  sku: "",
  brand: "",
  supplierId: "",
  cost: "",
  unit: "UN",
  minStock: "0",
  maxStock: "",
  initialStock: "",
  trackStock: true,
};

function draftFrom(product: Product): ProductDraft {
  return {
    name: product.name,
    price: centsToInput(product.priceCents),
    category: product.category ?? "",
    barcode: product.barcode ?? "",
    sku: product.sku ?? "",
    brand: product.brand ?? "",
    supplierId: product.supplierId ?? "",
    cost: product.costCents != null ? centsToInput(product.costCents) : "",
    unit: product.unit,
    minStock: String(product.minStock),
    maxStock: product.maxStock != null ? String(product.maxStock) : "",
    initialStock: "",
    trackStock: product.trackStock,
  };
}

function toPayload(draft: ProductDraft, creating: boolean) {
  const priceCents = parseBRLToCents(draft.price);
  if (priceCents === null) throw new Error("Informe um preço válido, ex.: 12,90");
  const costCents = draft.cost.trim() ? parseBRLToCents(draft.cost) : null;
  if (draft.cost.trim() && costCents === null) throw new Error("Informe um custo válido, ex.: 8,50");
  return {
    name: draft.name.trim(),
    priceCents,
    category: draft.category.trim() || null,
    barcode: draft.barcode.trim() || null,
    sku: draft.sku.trim() || null,
    brand: draft.brand.trim() || null,
    supplierId: draft.supplierId || null,
    costCents,
    unit: draft.unit,
    minStock: Number(draft.minStock) || 0,
    maxStock: draft.maxStock.trim() ? Number(draft.maxStock) : null,
    trackStock: draft.trackStock,
    ...(creating && draft.trackStock && Number(draft.initialStock) > 0 ? { initialStock: Number(draft.initialStock) } : {}),
  };
}

function ProductFields({
  draft,
  onChange,
  categories,
  suppliers,
  creating,
}: {
  draft: ProductDraft;
  onChange: (draft: ProductDraft) => void;
  categories: string[];
  suppliers: Supplier[];
  creating: boolean;
}) {
  const set = (patch: Partial<ProductDraft>) => onChange({ ...draft, ...patch });
  return (
    <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
      <div className="col-span-2 md:col-span-3">
        <label className={labelClass}>Nome</label>
        <input required minLength={2} maxLength={80} value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Arroz tipo 1 — 5kg" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Preço (R$)</label>
        <input required inputMode="decimal" value={draft.price} onChange={(e) => set({ price: e.target.value })} placeholder="27,99" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Unidade</label>
        <select value={draft.unit} onChange={(e) => set({ unit: e.target.value as Product["unit"] })} className={inputClass}>
          {PRODUCT_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClass}>Categoria</label>
        <input list="product-categories" maxLength={40} value={draft.category} onChange={(e) => set({ category: e.target.value })} placeholder="Mercearia" className={inputClass} />
        <datalist id="product-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <div className="col-span-2 md:col-span-2">
        <label className={labelClass}>Código de barras</label>
        <input maxLength={32} value={draft.barcode} onChange={(e) => set({ barcode: e.target.value })} placeholder="7891000100103" className={`${inputClass} font-mono`} />
      </div>
      <div className="col-span-2 md:col-span-2">
        <label className={labelClass}>Código interno (SKU)</label>
        <input maxLength={40} value={draft.sku} onChange={(e) => set({ sku: e.target.value })} placeholder="ARZ-5KG" className={`${inputClass} font-mono`} />
      </div>
      <div className="col-span-2 md:col-span-2">
        <label className={labelClass}>Marca</label>
        <input maxLength={40} value={draft.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Tio João" className={inputClass} />
      </div>
      <div className="col-span-2 md:col-span-2">
        <label className={labelClass}>Fornecedor principal</label>
        <select value={draft.supplierId} onChange={(e) => set({ supplierId: e.target.value })} className={inputClass}>
          <option value="">—</option>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.name}
            </option>
          ))}
        </select>
      </div>
      <div className="col-span-2 md:col-span-2">
        <label className={labelClass} title="Custo médio ponderado. É recalculado a cada compra lançada.">
          Custo médio (R$)
        </label>
        <input inputMode="decimal" value={draft.cost} onChange={(e) => set({ cost: e.target.value })} placeholder="Atualizado pelas compras" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Estoque mínimo</label>
        <input type="number" min={0} value={draft.minStock} onChange={(e) => set({ minStock: e.target.value })} disabled={!draft.trackStock} className={inputClass} />
      </div>
      <div>
        <label className={labelClass} title="Quantidade até onde a sugestão de compra completa o estoque">
          Estoque ideal
        </label>
        <input type="number" min={0} value={draft.maxStock} onChange={(e) => set({ maxStock: e.target.value })} disabled={!draft.trackStock} placeholder="opcional" className={inputClass} />
      </div>
      {creating && (
        <div>
          <label className={labelClass}>Saldo inicial</label>
          <input type="number" min={0} value={draft.initialStock} onChange={(e) => set({ initialStock: e.target.value })} disabled={!draft.trackStock} placeholder="0" className={inputClass} />
        </div>
      )}
      <label className="col-span-2 md:col-span-6 flex items-center gap-2 text-sm text-stone-300">
        <input type="checkbox" checked={draft.trackStock} onChange={(e) => set({ trackStock: e.target.checked })} className="accent-amber-500" />
        Controlar estoque deste produto (desmarque para serviços ou itens sem contagem)
      </label>
    </div>
  );
}

type StockActionType = "IN" | "ADJUSTMENT" | "LOSS" | "INTERNAL_USE";
type StockAction = { productId: string; type: StockActionType; quantity: string; reason: string };

const STOCK_ACTION_HINTS: Record<StockActionType, { title: string; placeholder: string; reason: string }> = {
  IN: { title: "Entrada avulsa (para compras com nota, use Compras)", placeholder: "Quantidade", reason: "Origem (opcional)" },
  ADJUSTMENT: { title: "Acerto de saldo — use negativo para retirar", placeholder: "+5 ou -3", reason: "Motivo" },
  LOSS: { title: "Perda / avaria / vencimento", placeholder: "Quantidade perdida", reason: "Motivo (ex.: vencido)" },
  INTERNAL_USE: { title: "Consumo interno (uso da casa)", placeholder: "Quantidade usada", reason: "Motivo (ex.: limpeza)" },
};

/**
 * Produtos e saldo do estoque. Serve a qualquer negócio (mercado, loja,
 * restaurante...) e alimenta o catálogo do PDV quando o Estoque está ativo.
 */
export function ProductsManager({
  initialProducts,
  suppliers = [],
  canDelete,
  apiBase = "/api/app",
}: {
  initialProducts: Product[];
  suppliers?: Supplier[];
  canDelete: boolean;
  apiBase?: string;
}) {
  const [products, setProducts] = useState(initialProducts);
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ProductDraft>(emptyDraft);
  const [stockAction, setStockAction] = useState<StockAction | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const call = <T,>(path: string, init: { method?: string; body?: unknown } = {}) =>
    appFetch<T>(`inventory/${path}`, { ...init, base: apiBase });

  const categories = useMemo(
    () => [...new Set(products.map((p) => p.category).filter((c): c is string => Boolean(c)))].sort(),
    [products],
  );
  const lowCount = products.filter((p) => p.lowStock).length;
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!lowOnly || p.lowStock) &&
        (!term ||
          p.name.toLowerCase().includes(term) ||
          p.category?.toLowerCase().includes(term) ||
          p.barcode?.includes(term) ||
          p.sku?.toLowerCase().includes(term)),
    );
  }, [products, search, lowOnly]);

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

  const upsert = (product: Product) =>
    setProducts((current) =>
      current.some((p) => p.id === product.id) ? current.map((p) => (p.id === product.id ? product : p)) : [product, ...current],
    );

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    run("create", async () => {
      const { product } = await call<{ product: Product }>("products", { method: "POST", body: toPayload(draft, true) });
      upsert(product);
      // Mantém categoria e unidade para cadastrar vários produtos parecidos em sequência.
      setDraft({ ...emptyDraft, category: draft.category, unit: draft.unit });
    });
  }

  function handleSave(productId: string) {
    run(`edit-${productId}`, async () => {
      const { product } = await call<{ product: Product }>(`products/${productId}`, {
        method: "PATCH",
        body: toPayload(editDraft, false),
      });
      upsert(product);
      setEditingId(null);
    });
  }

  function handleDelete(product: Product) {
    if (!window.confirm(`Excluir "${product.name}"? Ele sai do catálogo do PDV.`)) return;
    run(`delete-${product.id}`, async () => {
      await call(`products/${product.id}`, { method: "DELETE" });
      setProducts((current) => current.filter((p) => p.id !== product.id));
    });
  }

  function submitStock(e: React.FormEvent) {
    e.preventDefault();
    if (!stockAction) return;
    const quantity = Number(stockAction.quantity);
    run(`stock-${stockAction.productId}`, async () => {
      const { product } = await call<{ product: Product }>(`products/${stockAction.productId}/stock`, {
        method: "POST",
        body: { type: stockAction.type, quantity, reason: stockAction.reason.trim() || null },
      });
      upsert(product);
      setStockAction(null);
    });
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Produtos"
        description="Cadastre o que você vende ou controla. Com o PDV ativo, os produtos aparecem no caixa (busca ou leitor de código de barras), cada venda baixa o estoque e o custo médio vira o CMV do faturamento."
        actions={
          <Button onClick={() => setCreating((v) => !v)} variant={creating ? "secondary" : "primary"}>
            {creating ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {creating ? "Fechar" : "Novo produto"}
          </Button>
        }
      />

      <div className="mb-4">
        <InlineError message={error} />
      </div>

      {creating && (
        <Card className="p-5 mb-6">
          <form onSubmit={handleCreate} className="space-y-4">
            <ProductFields draft={draft} onChange={setDraft} categories={categories} suppliers={suppliers} creating />
            <div className="flex justify-end">
              <Button type="submit" loading={busy === "create"}>
                <Plus className="w-4 h-4" />
                Cadastrar produto
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-56 max-w-md">
          <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, categoria ou código" className={`${inputClass} pl-9`} />
        </div>
        <button
          onClick={() => setLowOnly((v) => !v)}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors ${
            lowOnly ? "border-red-500/50 bg-red-500/10 text-red-200" : "border-white/10 text-stone-300 hover:border-white/25"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Abaixo do mínimo ({lowCount})
        </button>
        <span className="text-xs text-stone-500">{products.length} produtos</span>
      </div>

      {visible.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400">
          {products.length === 0 ? "Nenhum produto cadastrado ainda." : "Nenhum produto encontrado."}
        </Card>
      ) : (
        <Card className="divide-y divide-white/5">
          {visible.map((product) =>
            editingId === product.id ? (
              <form
                key={product.id}
                className="p-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSave(product.id);
                }}
              >
                <ProductFields draft={editDraft} onChange={setEditDraft} categories={categories} suppliers={suppliers} creating={false} />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" loading={busy === `edit-${product.id}`}>
                    Salvar
                  </Button>
                </div>
              </form>
            ) : (
              <div key={product.id} className="p-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex-1 min-w-48">
                    <p className="font-medium">{product.name}</p>
                    <p className="text-xs text-stone-500">
                      {[product.category, product.brand, product.barcode, product.sku].filter(Boolean).join(" · ") || "Sem categoria"}
                    </p>
                  </div>
                  <span className="w-28 text-right text-xs text-stone-400" title="Custo médio · margem sobre o preço">
                    {product.costCents != null ? (
                      <>
                        custo {formatBRL(product.costCents)}
                        <br />
                        <span className={product.marginPercent != null && product.marginPercent < 0 ? "text-red-400" : "text-emerald-400"}>
                          margem {product.marginPercent?.toLocaleString("pt-BR")}%
                        </span>
                      </>
                    ) : (
                      <span className="text-stone-600">sem custo</span>
                    )}
                  </span>
                  <span className="w-24 text-right font-mono text-sm text-amber-300">{formatBRL(product.priceCents)}</span>
                  <span
                    className={`w-28 text-right text-sm tabular-nums ${
                      !product.trackStock ? "text-stone-600" : product.lowStock ? "text-red-400 font-semibold" : "text-paper"
                    }`}
                    title={product.trackStock ? `Mínimo: ${product.minStock}` : "Sem controle de estoque"}
                  >
                    {product.trackStock ? `${product.stockQuantity} ${product.unit.toLowerCase()}` : "—"}
                  </span>
                  <div className="flex items-center gap-1">
                    {product.trackStock && (
                      <>
                        <button
                          onClick={() => setStockAction({ productId: product.id, type: "IN", quantity: "", reason: "" })}
                          className="p-2 rounded-lg text-stone-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                          title="Entrada de estoque"
                        >
                          <ArrowDownToLine className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setStockAction({ productId: product.id, type: "ADJUSTMENT", quantity: "", reason: "" })}
                          className="p-2 rounded-lg text-stone-400 hover:text-amber-300 hover:bg-amber-500/10"
                          title="Acerto de estoque"
                        >
                          <Scale className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setStockAction({ productId: product.id, type: "LOSS", quantity: "", reason: "" })}
                          className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                          title="Perda ou consumo interno"
                        >
                          <MinusCircle className="w-4 h-4" />
                        </button>
                        {apiBase === "/api/app" && (
                          <Link
                            href={`/dashboard/estoque/movimentacoes?productId=${product.id}`}
                            className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5"
                            title="Movimentações (kardex)"
                          >
                            <History className="w-4 h-4" />
                          </Link>
                        )}
                      </>
                    )}
                    <button
                      onClick={() => {
                        setEditingId(product.id);
                        setEditDraft(draftFrom(product));
                      }}
                      className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5"
                      title="Editar"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {canDelete && (
                      <button
                        onClick={() => handleDelete(product)}
                        disabled={busy === `delete-${product.id}`}
                        className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {stockAction?.productId === product.id && (
                  <form onSubmit={submitStock} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-white/10 bg-stone-950/60 p-3">
                    <p className="w-full text-xs font-semibold uppercase tracking-wider text-stone-400">
                      {STOCK_ACTION_HINTS[stockAction.type].title}
                    </p>
                    {(stockAction.type === "LOSS" || stockAction.type === "INTERNAL_USE") && (
                      <select
                        value={stockAction.type}
                        onChange={(e) => setStockAction({ ...stockAction, type: e.target.value as StockActionType })}
                        className={`${inputBaseClass} w-44`}
                      >
                        <option value="LOSS">Perda / avaria</option>
                        <option value="INTERNAL_USE">Consumo interno</option>
                      </select>
                    )}
                    <input
                      autoFocus
                      required
                      type="number"
                      min={stockAction.type === "ADJUSTMENT" ? undefined : 1}
                      value={stockAction.quantity}
                      onChange={(e) => setStockAction({ ...stockAction, quantity: e.target.value })}
                      placeholder={STOCK_ACTION_HINTS[stockAction.type].placeholder}
                      className={`${inputBaseClass} w-36`}
                    />
                    <input
                      required={stockAction.type !== "IN"}
                      maxLength={140}
                      value={stockAction.reason}
                      onChange={(e) => setStockAction({ ...stockAction, reason: e.target.value })}
                      placeholder={STOCK_ACTION_HINTS[stockAction.type].reason}
                      className={`${inputBaseClass} flex-1 min-w-48`}
                    />
                    <Button type="submit" loading={busy === `stock-${product.id}`}>
                      Lançar
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setStockAction(null)}>
                      Cancelar
                    </Button>
                  </form>
                )}
              </div>
            ),
          )}
        </Card>
      )}
    </div>
  );
}
