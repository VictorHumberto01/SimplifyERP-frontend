import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { formatBRL } from "@/lib/format";
import { getSessionToken } from "@/lib/server-session";
import { PAYMENT_METHOD_LABELS, type PaymentMethod, type PosSummary } from "@/lib/types";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-stone-900/90 border border-white/10 p-5">
      <p className="text-xs uppercase tracking-wider text-stone-400 mb-2">{label}</p>
      <p className="font-display text-3xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
    </div>
  );
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";

/** Fechamento do caixa do dia: vendido, ticket médio e o que entrou em cada forma de pagamento. */
export default async function PosSummaryPage() {
  const token = await getSessionToken();

  let summary: PosSummary | null = null;
  let error: ApiError | null = null;
  try {
    ({ summary } = await apiFetch<{ summary: PosSummary }>("/v1/pos/summary", { token }));
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar o resumo.", 500);
  }

  if (!summary) return <ErrorBanner message={error?.message ?? "Não foi possível carregar o resumo."} />;

  const methods = (Object.entries(summary.byMethod) as [PaymentMethod, number][]).filter(([, cents]) => cents > 0);
  const [year, month, day] = summary.businessDate.split("-");

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <h1 className="font-display text-3xl mb-2">Resumo do dia</h1>
        <p className="text-sm text-stone-400">
          Vendas finalizadas em {day}/{month}/{year}. {summary.openCount > 0 && `${summary.openCount} venda(s) ainda aberta(s).`}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat label="Total vendido" value={formatBRL(summary.totalCents)} hint={`descontos: ${formatBRL(summary.discountCents)}`} />
        <Stat label="Vendas finalizadas" value={String(summary.closedCount)} hint={summary.canceledCount ? `${summary.canceledCount} cancelada(s)` : undefined} />
        <Stat label="Ticket médio" value={formatBRL(summary.averageTicketCents)} />
      </div>

      {summary.byWorkstation.length > 0 && (
        <section className="rounded-2xl bg-stone-900/90 border border-white/10 p-6">
          <h2 className="font-semibold mb-4">Por caixa</h2>
          <ul className="space-y-2">
            {summary.byWorkstation.map((entry) => (
              <li key={entry.workstationId ?? "painel"} className="flex justify-between text-sm">
                <span className="text-stone-300">
                  {entry.name} <span className="text-stone-500">· {entry.closedCount} venda(s)</span>
                </span>
                <span className="font-mono tabular-nums">{formatBRL(entry.totalCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl bg-stone-900/90 border border-white/10 p-6">
        <h2 className="font-semibold mb-4">Por forma de pagamento</h2>
        {methods.length === 0 ? (
          <p className="text-sm text-stone-500">Nenhum pagamento hoje.</p>
        ) : (
          <ul className="space-y-2">
            {methods.map(([method, cents]) => (
              <li key={method} className="flex justify-between text-sm">
                <span className="text-stone-300">{PAYMENT_METHOD_LABELS[method]}</span>
                <span className="font-mono tabular-nums">{formatBRL(cents)}</span>
              </li>
            ))}
            {summary.changeCents > 0 && (
              <li className="flex justify-between text-xs text-stone-500 pt-2 border-t border-white/5">
                <span>Troco devolvido em dinheiro</span>
                <span className="font-mono tabular-nums">{formatBRL(summary.changeCents)}</span>
              </li>
            )}
          </ul>
        )}
      </section>

      {summary.closedTabs.length > 0 && (
        <section className="rounded-2xl bg-stone-900/90 border border-white/10">
          <h2 className="font-semibold p-6 pb-3">Vendas finalizadas</h2>
          <ul className="divide-y divide-white/5">
            {[...summary.closedTabs].reverse().map((tab) => (
              <li key={tab.id} className="flex items-center gap-4 px-6 py-3 text-sm">
                <span className="w-12 text-stone-500">#{tab.number}</span>
                <span className="flex-1 truncate">{tab.label}</span>
                <span className="text-xs text-stone-500">
                  {tab.payments.map((p) => PAYMENT_METHOD_LABELS[p.method]).join(" + ")}
                </span>
                <span className="w-14 text-right text-xs text-stone-500">{time(tab.closedAt)}</span>
                <span className="w-24 text-right font-mono tabular-nums">{formatBRL(tab.totalCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
