"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, Truck, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import type { Supplier } from "@/lib/types";

type Draft = Omit<Supplier, "id" | "active">;
const empty: Draft = { name: "", document: "", contactName: "", email: "", phone: "", notes: "" };

const toDraft = (s: Supplier): Draft => ({
  name: s.name,
  document: s.document ?? "",
  contactName: s.contactName ?? "",
  email: s.email ?? "",
  phone: s.phone ?? "",
  notes: s.notes ?? "",
});

const toPayload = (d: Draft) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v]));

function Fields({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const field = (key: keyof Draft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={labelClass}>{label}</label>
      <input {...props} value={draft[key] ?? ""} onChange={(e) => onChange({ ...draft, [key]: e.target.value })} className={inputClass} />
    </div>
  );
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {field("name", "Razão social / nome", { required: true, minLength: 2, maxLength: 80, placeholder: "Distribuidora Boa Compra" })}
      {field("document", "CNPJ / CPF", { maxLength: 20, placeholder: "00.000.000/0001-00" })}
      {field("contactName", "Contato", { maxLength: 80, placeholder: "Nome do vendedor" })}
      {field("phone", "Telefone / WhatsApp", { maxLength: 30 })}
      {field("email", "E-mail", { maxLength: 120, type: "email" })}
      {field("notes", "Observações", { maxLength: 300, placeholder: "Prazo de entrega, dia de visita..." })}
    </div>
  );
}

/** Cadastro de fornecedores: usados nas compras e na sugestão de reposição. */
export function SuppliersManager({ initialSuppliers, canDelete }: { initialSuppliers: Supplier[]; canDelete: boolean }) {
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(empty);
  const [editing, setEditing] = useState<{ id: string; draft: Draft } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const upsert = (s: Supplier) =>
    setSuppliers((list) => (list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s].sort((a, b) => a.name.localeCompare(b.name))));

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Fornecedores"
        description="Quem vende para você. O fornecedor aparece nas entradas de compra e agrupa a sugestão de reposição."
        actions={
          <Button onClick={() => setCreating((v) => !v)} variant={creating ? "secondary" : "primary"}>
            {creating ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {creating ? "Fechar" : "Novo fornecedor"}
          </Button>
        }
      />
      <div className="mb-4">
        <InlineError message={error} />
      </div>

      {creating && (
        <Card className="p-5 mb-6">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run("create", async () => {
                const { supplier } = await appFetch<{ supplier: Supplier }>("inventory/suppliers", { method: "POST", body: toPayload(draft) });
                upsert(supplier);
                setDraft(empty);
                setCreating(false);
              });
            }}
          >
            <Fields draft={draft} onChange={setDraft} />
            <div className="flex justify-end">
              <Button type="submit" loading={busy === "create"}>
                Cadastrar
              </Button>
            </div>
          </form>
        </Card>
      )}

      {suppliers.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400">
          <Truck className="w-8 h-8 mx-auto mb-3 text-stone-600" />
          Nenhum fornecedor cadastrado.
        </Card>
      ) : (
        <Card className="divide-y divide-white/5">
          {suppliers.map((s) =>
            editing?.id === s.id ? (
              <form
                key={s.id}
                className="p-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(`edit-${s.id}`, async () => {
                    const { supplier } = await appFetch<{ supplier: Supplier }>(`inventory/suppliers/${s.id}`, {
                      method: "PATCH",
                      body: toPayload(editing.draft),
                    });
                    upsert(supplier);
                    setEditing(null);
                  });
                }}
              >
                <Fields draft={editing.draft} onChange={(d) => setEditing({ id: s.id, draft: d })} />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" loading={busy === `edit-${s.id}`}>
                    Salvar
                  </Button>
                </div>
              </form>
            ) : (
              <div key={s.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="flex-1 min-w-48">
                  <p className="font-medium">
                    {s.name} {!s.active && <span className="text-xs text-stone-500">(inativo)</span>}
                  </p>
                  <p className="text-xs text-stone-500">
                    {[s.document, s.contactName, s.phone, s.email].filter(Boolean).join(" · ") || "Sem contato"}
                  </p>
                </div>
                <button onClick={() => setEditing({ id: s.id, draft: toDraft(s) })} className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5" title="Editar">
                  <Pencil className="w-4 h-4" />
                </button>
                {canDelete && (
                  <button
                    onClick={() => {
                      if (!window.confirm(`Excluir o fornecedor "${s.name}"?`)) return;
                      run(`delete-${s.id}`, async () => {
                        await appFetch(`inventory/suppliers/${s.id}`, { method: "DELETE" });
                        setSuppliers((list) => list.filter((x) => x.id !== s.id));
                      });
                    }}
                    className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ),
          )}
        </Card>
      )}
    </div>
  );
}
