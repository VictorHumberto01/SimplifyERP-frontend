"use client";

import { useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Lock, LockOpen, Wallet, X } from "lucide-react";
import { Button, InlineError, inputBaseClass, inputClass, labelClass } from "@/components/ui";
import { formatBRL, parseBRLToCents } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, type CashSession, type PaymentMethod } from "@/lib/types";

const METHODS: PaymentMethod[] = ["CASH", "CREDIT_CARD", "DEBIT_CARD", "PIX", "VOUCHER", "OTHER"];
const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

type Call = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
type Form =
  | { kind: "SUPPLY" | "WITHDRAWAL"; amount: string; reason: string; pin: string }
  | { kind: "CLOSE"; counted: Partial<Record<PaymentMethod, string>>; others: boolean; notes: string };

/** Resultado da conferência: esperado x contado por forma de pagamento. */
export function CashResult({ session, onDismiss }: { session: CashSession; onDismiss?: () => void }) {
  const methods = METHODS.filter((m) => (session.expected?.[m] ?? 0) !== 0 || (session.counted?.[m] ?? 0) !== 0);
  const diff = session.differenceCents ?? 0;
  return (
    <div className="rounded-2xl border border-white/10 bg-stone-900/90 p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <p className="font-semibold">Caixa fechado — {session.workstationName}</p>
          <p className="text-xs text-stone-500">
            {time(session.openedAt)} às {session.closedAt ? time(session.closedAt) : "—"} · fundo de troco {formatBRL(session.openingFloatCents)} · suprimentos{" "}
            {formatBRL(session.suppliesCents)} · sangrias {formatBRL(session.withdrawalsCents)}
          </p>
        </div>
        {onDismiss && (
          <button onClick={onDismiss} className="p-1.5 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5" title="Fechar">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wider text-stone-500">
            <th className="text-left font-medium py-1">Forma</th>
            <th className="text-right font-medium py-1">Esperado</th>
            <th className="text-right font-medium py-1">Contado</th>
            <th className="text-right font-medium py-1">Diferença</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {methods.map((m) => {
            const d = (session.counted?.[m] ?? 0) - (session.expected?.[m] ?? 0);
            return (
              <tr key={m}>
                <td className="py-1.5">{PAYMENT_METHOD_LABELS[m]}</td>
                <td className="py-1.5 text-right font-mono tabular-nums">{formatBRL(session.expected?.[m] ?? 0)}</td>
                <td className="py-1.5 text-right font-mono tabular-nums">{formatBRL(session.counted?.[m] ?? 0)}</td>
                <td className={`py-1.5 text-right font-mono tabular-nums ${d === 0 ? "text-stone-500" : d > 0 ? "text-sky-300" : "text-red-300"}`}>
                  {d > 0 ? "+" : ""}
                  {formatBRL(d)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={`mt-3 text-sm font-semibold ${diff === 0 ? "text-emerald-300" : diff > 0 ? "text-sky-300" : "text-red-300"}`}>
        {diff === 0 ? "Caixa batendo certinho." : diff > 0 ? `Sobra de ${formatBRL(diff)}.` : `Falta de ${formatBRL(-diff)}.`}
        {session.closingNotes && <span className="ml-2 font-normal text-stone-400">“{session.closingNotes}”</span>}
      </p>
    </div>
  );
}

/**
 * Caixa (turno) do terminal: abertura com fundo de troco, suprimento, sangria
 * (com PIN do administrador fora do painel) e fechamento às cegas — o operador
 * conta a gaveta sem ver o esperado, e o resultado aparece depois.
 */
export function CashBar({
  call,
  session,
  onSession,
  isAdmin,
}: {
  call: Call;
  session: CashSession | null;
  onSession: (session: CashSession | null) => void;
  isAdmin: boolean;
}) {
  const [float, setFloat] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [result, setResult] = useState<CashSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível completar.");
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (form.kind === "CLOSE") {
      const counted: Partial<Record<PaymentMethod, number>> = {};
      for (const [method, raw] of Object.entries(form.counted) as [PaymentMethod, string][]) {
        if (method !== "CASH" && !form.others) continue;
        if (!raw?.trim()) continue;
        const cents = parseBRLToCents(raw);
        if (cents === null) return setError(`Valor inválido em ${PAYMENT_METHOD_LABELS[method]}.`);
        counted[method] = cents;
      }
      if (counted.CASH == null) return setError("Informe quanto dinheiro tem na gaveta (pode ser 0).");
      if (!window.confirm("Fechar o caixa? Depois de fechado não é possível receber neste turno.")) return;
      return run(async () => {
        const { session: closed } = await call<{ session: CashSession }>("cash/close", {
          method: "POST",
          body: { counted, notes: form.notes.trim() || null },
        });
        setResult(closed);
        setForm(null);
        onSession(null);
      });
    }
    const amountCents = parseBRLToCents(form.amount);
    if (!amountCents) return setError("Informe o valor.");
    run(async () => {
      const { session: updated } = await call<{ session: CashSession }>(form.kind === "SUPPLY" ? "cash/supply" : "cash/withdrawal", {
        method: "POST",
        body: {
          amountCents,
          reason: form.reason.trim() || null,
          ...(form.kind === "WITHDRAWAL" && !isAdmin ? { adminPin: form.pin } : {}),
        },
      });
      onSession(updated);
      setForm(null);
    });
  }

  if (!session) {
    return (
      <div className="space-y-3">
        {result && <CashResult session={result} onDismiss={() => setResult(null)} />}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cents = float.trim() ? parseBRLToCents(float) : 0;
            if (cents === null) return setError("Fundo de troco inválido.");
            run(async () => {
              const { session: opened } = await call<{ session: CashSession }>("cash/open", { method: "POST", body: { openingFloatCents: cents } });
              onSession(opened);
              setResult(null);
              setFloat("");
            });
          }}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-5 py-3"
        >
          <Lock className="w-5 h-5 text-amber-300" />
          <div className="mr-auto">
            <p className="font-semibold text-amber-100">Caixa fechado</p>
            <p className="text-xs text-amber-200/70">Dá para lançar itens, mas para receber pagamentos abra o caixa com o fundo de troco.</p>
          </div>
          <input
            inputMode="decimal"
            value={float}
            onChange={(e) => setFloat(e.target.value)}
            placeholder="Fundo de troco (R$)"
            aria-label="Fundo de troco"
            className={`${inputBaseClass} w-44 py-2`}
          />
          <Button type="submit" loading={busy}>
            <LockOpen className="w-4 h-4" />
            Abrir caixa
          </Button>
          <div className="w-full">
            <InlineError message={error} />
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-stone-900/90 px-5 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Wallet className="w-5 h-5 text-emerald-300" />
        <div className="mr-auto">
          <p className="text-sm font-semibold">
            Caixa aberto <span className="font-normal text-stone-400">desde {time(session.openedAt)}</span>
          </p>
          <p className="text-xs text-stone-500">
            fundo {formatBRL(session.openingFloatCents)}
            {session.suppliesCents > 0 && ` · suprimentos ${formatBRL(session.suppliesCents)}`}
            {session.withdrawalsCents > 0 && ` · sangrias ${formatBRL(session.withdrawalsCents)}`}
            {session.expected?.CASH != null && ` · dinheiro na gaveta ${formatBRL(session.expected.CASH)}`}
          </p>
        </div>
        <Button variant="ghost" onClick={() => setForm({ kind: "SUPPLY", amount: "", reason: "", pin: "" })}>
          <ArrowDownCircle className="w-4 h-4 text-emerald-300" />
          Suprimento
        </Button>
        <Button variant="ghost" onClick={() => setForm({ kind: "WITHDRAWAL", amount: "", reason: "", pin: "" })}>
          <ArrowUpCircle className="w-4 h-4 text-amber-300" />
          Sangria
        </Button>
        <Button variant="secondary" onClick={() => setForm({ kind: "CLOSE", counted: {}, others: false, notes: "" })}>
          <Lock className="w-4 h-4" />
          Fechar caixa
        </Button>
      </div>

      {form && (
        <form onSubmit={submit} className="mt-3 rounded-xl border border-white/10 bg-stone-950/60 p-4 space-y-3">
          {form.kind === "CLOSE" ? (
            <>
              <p className="text-sm text-stone-300">
                <strong>Fechamento às cegas:</strong> conte a gaveta e informe os valores. O sistema mostra o esperado depois.
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {METHODS.filter((m) => m === "CASH" || form.others).map((m) => (
                  <div key={m}>
                    <label className={labelClass}>{m === "CASH" ? "Dinheiro na gaveta" : PAYMENT_METHOD_LABELS[m]}</label>
                    <input
                      inputMode="decimal"
                      autoFocus={m === "CASH"}
                      required={m === "CASH"}
                      value={form.counted[m] ?? ""}
                      onChange={(e) => setForm({ ...form, counted: { ...form.counted, [m]: e.target.value } })}
                      placeholder={m === "CASH" ? "0,00" : "deixe vazio = sistema"}
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-stone-300">
                <input type="checkbox" checked={form.others} onChange={(e) => setForm({ ...form, others: e.target.checked })} className="accent-amber-500" />
                Conferir também cartões, Pix e outros (pelo relatório da maquininha)
              </label>
              <input value={form.notes} maxLength={300} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Observação (opcional)" className={inputClass} />
            </>
          ) : (
            <>
              <p className="text-sm text-stone-300">
                {form.kind === "SUPPLY"
                  ? "Suprimento: dinheiro colocado na gaveta (ex.: mais troco)."
                  : "Sangria: dinheiro retirado da gaveta (ex.: levar ao cofre)."}
                {form.kind === "WITHDRAWAL" && !isAdmin && " Precisa do PIN do administrador."}
              </p>
              <div className="flex flex-wrap gap-3">
                <input autoFocus required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Valor (R$)" className={`${inputBaseClass} w-40`} />
                <input value={form.reason} maxLength={200} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Motivo (opcional)" className={`${inputBaseClass} flex-1 min-w-48`} />
                {form.kind === "WITHDRAWAL" && !isAdmin && (
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    value={form.pin}
                    onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, "") })}
                    placeholder="PIN do admin"
                    className={`${inputBaseClass} w-36`}
                  />
                )}
              </div>
            </>
          )}
          <InlineError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={busy}>
              {form.kind === "CLOSE" ? "Fechar caixa" : form.kind === "SUPPLY" ? "Lançar suprimento" : "Lançar sangria"}
            </Button>
          </div>
        </form>
      )}
      {!form && <InlineError message={error} />}
    </div>
  );
}
