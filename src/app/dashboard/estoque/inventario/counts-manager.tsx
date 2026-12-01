"use client";

import { useMemo, useState } from "react";
import { ClipboardCheck, ClipboardList, Printer, Search, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputBaseClass, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import type { CountStatus, InventoryCount, Product } from "@/lib/types";

const STATUS: Record<CountStatus, { label: string; className: string }> = {
  OPEN: { label: "Em contagem", className: "bg-amber-500/15 text-amber-300" },
  FINISHED: { label: "Finalizado", className: "bg-emerald-500/15 text-emerald-300" },
  CANCELED: { label: "Cancelado", className: "bg-white/10 text-stone-400" },
};

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

/**
 * Inventário (contagem física). Abre uma contagem (tudo ou uma categoria), o
 * time conta e digita as quantidades — dá para salvar e continuar depois — e o
 * dono finaliza: a diferença para o sistema vira acerto no kardex.
 */
export function CountsManager({ initialCounts, products, isOwner }: { initialCounts: InventoryCount[]; products: Product[]; isOwner: boolean }) {
  const [counts, setCounts] = useState(initialCounts);
  const [active, setActive] = useState<InventoryCount | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [category, setCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const categories = [...new Set(products.filter((p) => p.trackStock).map((p) => p.category).filter((c): c is string => Boolean(c)))].sort();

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

  const upsert = (c: InventoryCount) => setCounts((list) => (list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [c, ...list]));

  function open(count: InventoryCount) {
    setActive(count);
    setValues(Object.fromEntries(count.items.map((i) => [i.productId, i.countedQuantity != null ? String(i.countedQuantity) : ""])));
  }

  async function saveCounts(count: InventoryCount) {
    const items = count.items.map((i) => {
      const raw = values[i.productId]?.trim() ?? "";
      return { productId: i.productId, countedQuantity: raw === "" ? null : Number(raw) };
    });
    const { count: saved } = await appFetch<{ count: InventoryCount }>(`inventory/counts/${count.id}/items`, { method: "PUT", body: { items } });
    upsert(saved);
    return saved;
  }

  if (active) {
    const editable = active.status === "OPEN";
    const term = filter.trim().toLowerCase();
    const rows = active.items
      .map((item) => ({ item, product: productById.get(item.productId) }))
      .filter(({ product }) => !term || product?.name.toLowerCase().includes(term) || product?.barcode?.includes(term))
      .sort((a, b) => (a.product?.name ?? "").localeCompare(b.product?.name ?? ""));
    const filled = active.items.filter((i) => (values[i.productId] ?? "").trim() !== "").length;

    return (
      <div className="max-w-5xl">
        <PageHeader
          title={editable ? "Contagem em andamento" : "Inventário"}
          description={
            editable
              ? "Digite a quantidade contada de cada produto. Deixe em branco o que não foi contado (não gera acerto). Salve para continuar depois."
              : `Finalizado em ${active.finishedAt ? when(active.finishedAt) : "—"}. ${active.differences} produto(s) com diferença viraram acerto no kardex.`
          }
          actions={
            <>
              <Button variant="ghost" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Imprimir folha
              </Button>
              <Button variant="secondary" onClick={() => setActive(null)}>
                <X className="w-4 h-4" />
                Voltar
              </Button>
            </>
          }
        />
        <div className="mb-4">
          <InlineError message={error} />
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-4 print:hidden">
          <div className="relative flex-1 min-w-56 max-w-md">
            <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar produto ou código" className={`${inputClass} pl-9`} />
          </div>
          <span className="text-sm text-stone-400">
            {filled} de {active.items.length} contados
          </span>
        </div>

        <Card className="divide-y divide-white/5 mb-6">
          {rows.map(({ item, product }) => {
            const raw = values[item.productId] ?? "";
            const reference = editable ? product?.stockQuantity : item.expectedQuantity;
            const diff = raw.trim() !== "" && reference != null ? Number(raw) - reference : null;
            return (
              <div key={item.id} className="flex items-center gap-4 px-4 py-2.5">
                <div className="flex-1 min-w-0">
                  <p className="truncate">{product?.name ?? "Produto removido"}</p>
                  <p className="text-xs text-stone-500">{[product?.category, product?.barcode].filter(Boolean).join(" · ")}</p>
                </div>
                {/* O saldo do sistema fica escondido na contagem (contagem às cegas) e aparece depois. */}
                {!editable && <span className="w-24 text-right text-xs text-stone-500">sistema {item.expectedQuantity ?? "—"}</span>}
                <input
                  type="number"
                  min={0}
                  disabled={!editable}
                  value={raw}
                  onChange={(e) => setValues((v) => ({ ...v, [item.productId]: e.target.value }))}
                  placeholder="—"
                  className={`${inputBaseClass} w-28 text-right`}
                  aria-label={`Quantidade contada de ${product?.name ?? "produto"}`}
                />
                <span className={`w-16 text-right text-sm font-mono ${diff == null || editable ? "text-stone-600" : diff === 0 ? "text-stone-400" : diff > 0 ? "text-emerald-300" : "text-red-300"}`}>
                  {!editable && diff != null ? (diff > 0 ? `+${diff}` : diff) : ""}
                </span>
              </div>
            );
          })}
        </Card>

        {editable && (
          <div className="flex flex-wrap justify-end gap-2 print:hidden">
            {isOwner && (
              <Button
                variant="danger"
                loading={busy === "cancel"}
                onClick={() =>
                  window.confirm("Cancelar esta contagem? Nada será alterado no estoque.") &&
                  run("cancel", async () => {
                    const { count } = await appFetch<{ count: InventoryCount }>(`inventory/counts/${active.id}/cancel`, { method: "POST" });
                    upsert(count);
                    setActive(null);
                  })
                }
              >
                Cancelar contagem
              </Button>
            )}
            <Button variant="secondary" loading={busy === "save"} onClick={() => run("save", async () => setActive(await saveCounts(active)))}>
              Salvar e continuar depois
            </Button>
            {isOwner && (
              <Button
                loading={busy === "finish"}
                onClick={() =>
                  run("finish", async () => {
                    if (!window.confirm(`Finalizar com ${filled} produto(s) contado(s)? As diferenças viram acerto de estoque.`)) return;
                    await saveCounts(active);
                    const { count } = await appFetch<{ count: InventoryCount }>(`inventory/counts/${active.id}/finish`, { method: "POST" });
                    upsert(count);
                    open(count);
                  })
                }
              >
                <ClipboardCheck className="w-4 h-4" />
                Finalizar e ajustar estoque
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Inventário"
        description="Contagem física do estoque. A contagem é às cegas (o saldo do sistema não aparece) e, ao finalizar, as diferenças viram acerto com o custo médio."
      />
      <div className="mb-4">
        <InlineError message={error} />
      </div>

      <Card className="p-5 mb-6">
        <form
          className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            run("start", async () => {
              const { count } = await appFetch<{ count: InventoryCount }>("inventory/counts", {
                method: "POST",
                body: { category: category || null, notes: notes.trim() || null },
              });
              upsert(count);
              open(count);
            });
          }}
        >
          <div>
            <label className={labelClass}>O que contar</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
              <option value="">Estoque inteiro</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  Categoria: {c}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Observação</label>
            <input value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} placeholder="Inventário mensal, balanço..." className={inputClass} />
          </div>
          <Button type="submit" loading={busy === "start"}>
            <ClipboardList className="w-4 h-4" />
            Iniciar contagem
          </Button>
        </form>
      </Card>

      {counts.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400">Nenhum inventário feito ainda.</Card>
      ) : (
        <Card className="divide-y divide-white/5">
          {counts.map((c) => (
            <button key={c.id} onClick={() => open(c)} className="w-full flex flex-wrap items-center gap-4 p-4 text-left hover:bg-white/[0.02]">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[c.status].className}`}>{STATUS[c.status].label}</span>
              <div className="flex-1 min-w-48">
                <p className="font-medium">{c.notes || "Inventário"}</p>
                <p className="text-xs text-stone-500">
                  aberto em {when(c.createdAt)} · {c.countedItems}/{c.totalItems} contados
                  {c.status === "FINISHED" && ` · ${c.differences} com diferença`}
                </p>
              </div>
              <span className="text-sm text-amber-300">{c.status === "OPEN" ? "Continuar" : "Ver"}</span>
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}
