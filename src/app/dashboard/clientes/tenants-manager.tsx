"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, UserPlus } from "lucide-react";
import { Card, InlineError, PageHeader } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { MODULE_KEYS, MODULES, type ModuleKey } from "@/lib/modules";
import type { TenantSummary } from "@/lib/types";

type ModuleRow = TenantSummary["modules"][number];

export function TenantsManager({ initialTenants }: { initialTenants: TenantSummary[] }) {
  const [tenants, setTenants] = useState(initialTenants);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return tenants;
    return tenants.filter(
      (t) => t.name.toLowerCase().includes(term) || t.owner.email.toLowerCase().includes(term) || t.owner.name.toLowerCase().includes(term),
    );
  }, [tenants, search]);

  async function toggleAllowed(tenant: TenantSummary, module: ModuleKey, allowed: boolean) {
    const key = `${tenant.id}:${module}`;
    setBusy(key);
    setError(null);
    try {
      const { modules } = await appFetch<{ modules: ModuleRow[] }>(`admin/tenants/${tenant.id}/modules/${module}`, {
        method: "PUT",
        body: { allowed },
      });
      setTenants((current) => current.map((t) => (t.id === tenant.id ? { ...t, modules } : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível alterar o módulo.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Clientes"
        description="Libere ou retire módulos do plano de cada restaurante. O admin do restaurante liga e desliga entre os liberados."
        actions={
          <Link
            href="/dashboard/tenants/novo"
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-stone-950"
          >
            <UserPlus className="w-4 h-4" />
            Novo cliente
          </Link>
        }
      />

      <div className="relative mb-4 max-w-sm">
        <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por restaurante ou dono"
          className="w-full rounded-xl bg-stone-950 border border-white/10 pl-9 pr-3 py-2.5 text-sm text-white placeholder-stone-500 focus:outline-none focus:border-amber-500"
        />
      </div>

      <div className="mb-4">
        <InlineError message={error} />
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400">
          {tenants.length === 0 ? "Nenhum cliente cadastrado ainda." : "Nenhum cliente encontrado."}
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((tenant) => {
            const byModule = new Map(tenant.modules.map((m) => [m.module, m]));
            return (
              <Card key={tenant.id} className="p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-display text-xl">{tenant.name}</h2>
                    <p className="text-xs text-stone-400">
                      {tenant.owner.name} · {tenant.owner.email}
                    </p>
                  </div>
                  <span className="text-xs text-stone-500">
                    cliente desde {new Date(tenant.createdAt).toLocaleDateString("pt-BR")}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {MODULE_KEYS.map((module) => {
                    const row = byModule.get(module);
                    const allowed = row?.allowed ?? false;
                    const key = `${tenant.id}:${module}`;
                    return (
                      <button
                        key={module}
                        disabled={busy === key}
                        onClick={() => toggleAllowed(tenant, module, !allowed)}
                        title={allowed ? "Liberado — clique para retirar do plano" : "Clique para liberar no plano"}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors disabled:opacity-50 ${
                          allowed
                            ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-200"
                            : "border-white/10 text-stone-400 hover:border-white/25 hover:text-paper"
                        }`}
                      >
                        <span className="font-semibold block">{MODULES[module].name}</span>
                        <span className="text-[11px] opacity-80">
                          {!allowed ? "Não liberado" : row?.enabled ? "Liberado · ligado" : "Liberado · desligado pelo cliente"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
