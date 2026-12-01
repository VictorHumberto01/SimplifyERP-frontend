"use client";

import { useState } from "react";
import { CheckCircle2, UserPlus } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import type { TeamMember } from "@/lib/types";

export function ConsultantsManager({ initialConsultants }: { initialConsultants: TeamMember[] }) {
  const [consultants, setConsultants] = useState(initialConsultants);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { consultant } = await appFetch<{ consultant: TeamMember }>("admin/consultants", {
        method: "POST",
        body: { name, email, password },
      });
      setConsultants((current) => [...current, consultant]);
      setCreated({ email: consultant.email ?? email, password });
      setName("");
      setEmail("");
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar o consultor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Consultores"
        description="Equipe da Simplify que atende os restaurantes: cria clientes e libera módulos do plano de cada um."
      />

      <Card className="p-5 mb-8">
        <form onSubmit={handleSubmit} className="space-y-4">
          <h2 className="font-semibold">Novo consultor</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Nome</label>
              <input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>E-mail</label>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Senha provisória</label>
              <input
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mín. 8, 1 maiúscula e 1 número"
                className={inputClass}
              />
            </div>
          </div>
          <InlineError message={error} />
          <div className="flex justify-end">
            <Button type="submit" loading={loading}>
              <UserPlus className="w-4 h-4" />
              Criar consultor
            </Button>
          </div>
        </form>
        {created && (
          <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-emerald-200">
              Acesso criado para <strong>{created.email}</strong> com a senha provisória{" "}
              <code className="font-mono text-paper">{created.password}</code>. No primeiro login a senha precisa ser trocada.
            </p>
          </div>
        )}
      </Card>

      <Card className="divide-y divide-white/5">
        {consultants.length === 0 ? (
          <p className="p-6 text-sm text-stone-400 text-center">Nenhum consultor cadastrado.</p>
        ) : (
          consultants.map((consultant) => (
            <div key={consultant.id} className="p-4 flex items-center gap-4">
              <div className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-sm font-semibold text-stone-300">
                {consultant.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{consultant.name}</p>
                <p className="text-xs text-stone-400 truncate">{consultant.email}</p>
              </div>
              {consultant.mustChangePassword && <span className="text-[11px] text-amber-300/80">aguardando 1º acesso</span>}
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
