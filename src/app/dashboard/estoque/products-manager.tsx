"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ArrowDownToLine, Pencil, Plus, Scale, Search, Trash2, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { centsToInput, formatBRL, parseBRLToCents } from "@/lib/format";
import { PRODUCT_UNITS, type Product } from "@/lib/types";

interface ProductDraft {
  name: string;
  price: string;
  category: string;
  barcode: string;
  sku: string;
  unit: Product["unit"];
  minStock: string;
  initialStock: string;
  trackStock: boolean;
}

const emptyDraft: ProductDraft = {
  name: "",
  price: "",
  category: "",
  barcode: "",
  sku: "",
  unit: "UN",
  minStock: "0",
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
    unit: product.unit,
    minStock: String(product.minStock),
    initialStock: "",
    trackStock: product.trackStock,
  };
}

function toPayload(draft: ProductDraft, creating: boolean) {
  const priceCents = parseBRLToCents(draft.price);
  if (priceCents === null) throw new Error("Informe um preço válido, ex.: 12,90");
  return {
    name: draft.name.trim(),
    priceCents,
    category: draft.category.trim() || null,
    barcode: draft.barcode.trim() || null,
    sku: draft.sku.trim() || null,
    unit: draft.unit,
    minStock: Number(draft.minStock) || 0,
    trackStock: draft.trackStock,
    ...(creating && draft.trackStock && Number(draft.initialStock) > 0 ? { initialStock: Number(draft.initialStock) } : {}),
  };
}

function ProductFields({
  draft,
  onChange,
  categories,
  creating,
}: {
  draft: ProductDraft;
  onChange: (draft: ProductDraft) => void;
  categories: string[];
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
      <div>
        <label className={labelClass}>Estoque mínimo</label>
        <input type="number" min={0} value={draft.minStock} onChange={(e) => set({ minStock: e.target.value })} disabled={!draft.trackStock} className={inputClass} />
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

type StockAction = { productId: string; type: "IN" | "ADJUSTMENT"; quantity: string; reason: string };

/**
 * Produtos e saldo do estoque. Serve a qualquer negócio (mercado, loja,
 * restaurante...) e alimenta o catálogo do PDV quando o Estoque está ativo.
 */
export function ProductsManager({
  initialProducts,
  canDelete,
  apiBase = "/api/app",
}: {
  initialProducts: Product[];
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
        description="Cadastre o que você vende ou controla. Com o PDV ativo, os produtos aparecem no caixa (busca ou leitor de código de barras) e cada venda finalizada baixa o estoque automaticamente."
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
            <ProductFields draft={draft} onChange={setDraft} categories={categories} creating />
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
                <ProductFields draft={editDraft} onChange={setEditDraft} categories={categories} creating={false} />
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
                      {[product.category, product.barcode, product.sku].filter(Boolean).join(" · ") || "Sem categoria"}
                    </p>
                  </div>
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
                      {stockAction.type === "IN" ? "Entrada (compra, recebimento)" : "Acerto (contagem, perda, avaria) — use negativo para retirar"}
                    </p>
                    <input
                      autoFocus
                      required
                      type="number"
                      min={stockAction.type === "IN" ? 1 : undefined}
                      value={stockAction.quantity}
                      onChange={(e) => setStockAction({ ...stockAction, quantity: e.target.value })}
                      placeholder={stockAction.type === "IN" ? "Quantidade" : "+5 ou -3"}
                      className={`${inputClass} w-36`}
                    />
                    <input
                      required={stockAction.type === "ADJUSTMENT"}
                      maxLength={140}
                      value={stockAction.reason}
                      onChange={(e) => setStockAction({ ...stockAction, reason: e.target.value })}
                      placeholder={stockAction.type === "IN" ? "Nota fiscal / fornecedor (opcional)" : "Motivo"}
                      className={`${inputClass} flex-1 min-w-48`}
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
