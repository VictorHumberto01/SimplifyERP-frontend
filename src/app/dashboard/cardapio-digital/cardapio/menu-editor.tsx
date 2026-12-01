"use client";

import { useMemo, useState } from "react";
import { Check, ExternalLink, Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { centsToInput, formatBRL, parseBRLToCents } from "@/lib/format";
import { groupByCategory, type Menu, type MenuItem } from "@/lib/types";

interface ItemDraft {
  name: string;
  price: string;
  category: string;
  description: string;
}

const emptyDraft: ItemDraft = { name: "", price: "", category: "", description: "" };

function draftFromItem(item: MenuItem): ItemDraft {
  return {
    name: item.name,
    price: centsToInput(item.priceCents),
    category: item.category ?? "",
    description: item.description ?? "",
  };
}

function draftToPayload(draft: ItemDraft) {
  const priceCents = parseBRLToCents(draft.price);
  if (priceCents === null) throw new Error("Informe um preço válido, ex.: 32,90");
  return {
    name: draft.name.trim(),
    priceCents,
    category: draft.category.trim() || null,
    description: draft.description.trim() || null,
  };
}

function ItemFields({
  draft,
  onChange,
  categories,
  autoFocus,
}: {
  draft: ItemDraft;
  onChange: (draft: ItemDraft) => void;
  categories: string[];
  autoFocus?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
      <div className="sm:col-span-3">
        <label className={labelClass}>Nome</label>
        <input
          required
          autoFocus={autoFocus}
          maxLength={80}
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
          placeholder="X-Burger da casa"
          className={inputClass}
        />
      </div>
      <div className="sm:col-span-1">
        <label className={labelClass}>Preço (R$)</label>
        <input
          required
          inputMode="decimal"
          value={draft.price}
          onChange={(e) => onChange({ ...draft, price: e.target.value })}
          placeholder="32,90"
          className={inputClass}
        />
      </div>
      <div className="sm:col-span-2">
        <label className={labelClass}>Categoria</label>
        <input
          list="menu-categories"
          maxLength={40}
          value={draft.category}
          onChange={(e) => onChange({ ...draft, category: e.target.value })}
          placeholder="Lanches, Bebidas…"
          className={inputClass}
        />
        <datalist id="menu-categories">
          {categories.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
      </div>
      <div className="sm:col-span-6">
        <label className={labelClass}>Descrição (opcional)</label>
        <input
          maxLength={300}
          value={draft.description}
          onChange={(e) => onChange({ ...draft, description: e.target.value })}
          placeholder="Pão brioche, blend 180g, cheddar e molho da casa"
          className={inputClass}
        />
      </div>
    </div>
  );
}

export function MenuEditor({
  initialMenu,
  canEdit,
  previewToken,
}: {
  initialMenu: Menu;
  canEdit: boolean;
  previewToken: string | null;
}) {
  const [menu, setMenu] = useState(initialMenu);
  const [draft, setDraft] = useState<ItemDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ItemDraft>(emptyDraft);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(
    () => [...new Set(menu.items.map((item) => item.category).filter((c): c is string => Boolean(c)))],
    [menu.items],
  );
  const groups = useMemo(() => groupByCategory(menu.items, "Sem categoria"), [menu.items]);
  const availableCount = menu.items.filter((item) => item.available).length;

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

  const replaceItem = (item: MenuItem) =>
    setMenu((current) => ({ ...current, items: current.items.map((i) => (i.id === item.id ? item : i)) }));

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    run("add", async () => {
      const { item } = await appFetch<{ item: MenuItem }>("menu/items", { method: "POST", body: draftToPayload(draft) });
      setMenu((current) => ({ ...current, items: [...current.items, item] }));
      // Mantém a categoria para cadastrar vários itens seguidos da mesma seção.
      setDraft({ ...emptyDraft, category: draft.category });
    });
  }

  function handleSaveEdit(itemId: string) {
    run(`edit-${itemId}`, async () => {
      const { item } = await appFetch<{ item: MenuItem }>(`menu/items/${itemId}`, {
        method: "PATCH",
        body: draftToPayload(editDraft),
      });
      replaceItem(item);
      setEditingId(null);
    });
  }

  function handleToggleAvailable(item: MenuItem) {
    run(`toggle-${item.id}`, async () => {
      const { item: updated } = await appFetch<{ item: MenuItem }>(`menu/items/${item.id}`, {
        method: "PATCH",
        body: { available: !item.available },
      });
      replaceItem(updated);
    });
  }

  function handleDelete(item: MenuItem) {
    if (!window.confirm(`Remover "${item.name}" do cardápio?`)) return;
    run(`delete-${item.id}`, async () => {
      await appFetch(`menu/items/${item.id}`, { method: "DELETE" });
      setMenu((current) => ({ ...current, items: current.items.filter((i) => i.id !== item.id) }));
    });
  }

  function handlePublish(published: boolean) {
    run("publish", async () => {
      const { menu: updated } = await appFetch<{ menu: Menu }>("menu", { method: "PATCH", body: { published } });
      setMenu(updated);
    });
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Cardápio"
        description={
          canEdit
            ? "Cadastre os itens e publique. O cliente vê o cardápio publicado ao escanear o QR Code da mesa."
            : "Visualização do cardápio. Só o dono do estabelecimento pode editar."
        }
        actions={
          <>
            {previewToken && (
              <a
                href={`/m/${previewToken}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm text-stone-300 hover:text-paper hover:bg-white/5"
              >
                <ExternalLink className="w-4 h-4" />
                Ver como cliente
              </a>
            )}
            {canEdit &&
              (menu.published ? (
                <Button variant="secondary" loading={busy === "publish"} onClick={() => handlePublish(false)}>
                  <EyeOff className="w-4 h-4" />
                  Despublicar
                </Button>
              ) : (
                <Button loading={busy === "publish"} onClick={() => handlePublish(true)} disabled={availableCount === 0}>
                  <Eye className="w-4 h-4" />
                  Publicar cardápio
                </Button>
              ))}
          </>
        }
      />

      <div
        className={`mb-6 rounded-xl border px-4 py-3 text-sm flex items-center gap-3 ${
          menu.published
            ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
            : "border-amber-500/20 bg-amber-500/5 text-amber-200"
        }`}
      >
        <span className={`w-2 h-2 rounded-full ${menu.published ? "bg-emerald-400" : "bg-amber-400"}`} />
        {menu.published
          ? `Publicado — ${availableCount} ${availableCount === 1 ? "item disponível" : "itens disponíveis"} para pedidos.`
          : "Rascunho — os clientes ainda não conseguem ver nem pedir."}
      </div>

      <div className="mb-6">
        <InlineError message={error} />
      </div>

      {canEdit && (
        <Card className="p-5 mb-8">
          <form onSubmit={handleAdd} className="space-y-4">
            <h2 className="font-semibold">Novo item</h2>
            <ItemFields draft={draft} onChange={setDraft} categories={categories} />
            <div className="flex justify-end">
              <Button type="submit" loading={busy === "add"}>
                <Plus className="w-4 h-4" />
                Adicionar ao cardápio
              </Button>
            </div>
          </form>
        </Card>
      )}

      {menu.items.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400">
          Nenhum item cadastrado ainda.{canEdit && " Comece pelo formulário acima — leva menos de um minuto por item."}
        </Card>
      ) : (
        <div className="space-y-8">
          {groups.map(({ category, items }) => (
            <section key={category}>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-3">
                {category} <span className="text-stone-600">· {items.length}</span>
              </h2>
              <Card className="divide-y divide-white/5">
                {items.map((item) =>
                  editingId === item.id ? (
                    <form
                      key={item.id}
                      className="p-4 space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSaveEdit(item.id);
                      }}
                    >
                      <ItemFields draft={editDraft} onChange={setEditDraft} categories={categories} autoFocus />
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
                          <X className="w-4 h-4" />
                          Cancelar
                        </Button>
                        <Button type="submit" loading={busy === `edit-${item.id}`}>
                          <Check className="w-4 h-4" />
                          Salvar
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div key={item.id} className={`p-4 flex items-start gap-4 ${item.available ? "" : "opacity-50"}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-medium text-paper">{item.name}</span>
                          {!item.available && (
                            <span className="text-[10px] uppercase tracking-wider text-stone-400 border border-white/10 rounded px-1.5 py-0.5">
                              Esgotado
                            </span>
                          )}
                        </div>
                        {item.description && <p className="text-xs text-stone-400 mt-1">{item.description}</p>}
                      </div>
                      <span className="font-mono text-sm text-amber-300 whitespace-nowrap">{formatBRL(item.priceCents)}</span>
                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggleAvailable(item)}
                            disabled={busy === `toggle-${item.id}`}
                            title={item.available ? "Marcar como esgotado" : "Marcar como disponível"}
                            className={`relative w-10 h-6 rounded-full transition-colors ${
                              item.available ? "bg-emerald-500/80" : "bg-white/10"
                            }`}
                          >
                            <span
                              className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                                item.available ? "left-5" : "left-1"
                              }`}
                            />
                          </button>
                          <button
                            onClick={() => {
                              setEditingId(item.id);
                              setEditDraft(draftFromItem(item));
                            }}
                            title="Editar"
                            className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(item)}
                            disabled={busy === `delete-${item.id}`}
                            title="Remover"
                            className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ),
                )}
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
