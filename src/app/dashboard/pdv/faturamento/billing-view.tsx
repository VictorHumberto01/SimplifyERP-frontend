"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, CalendarCheck, ChevronLeft, ChevronRight, Lock, Printer, RotateCcw } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputBaseClass, inputClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { formatBRL, parseBRLToCents } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, type BillingReport, type CashSession, type DailyClosing, type PaymentMethod } from "@/lib/types";
import { CashResult } from "../cash-bar";

const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dateBR = (d: string) => d.split("-").reverse().join("/");
function shift(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "good" | "bad" }) {
  return (
    <Card className="p-5">
      <p className="text-xs uppercase tracking-wider text-stone-400 mb-2">{label}</p>
      <p className={`font-display text-2xl tabular-nums ${tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-red-300" : ""}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
    </Card>
  );
}

/** Fechamento, pelo dono, do caixa de um terminal que ficou aberto. */
function ForceClose({ session, onDone }: { session: CashSession; onDone: () => void }) {
  const [cash, setCash] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const cents = parseBRLToCents(cash);
        if (cents === null) return setError("Informe o dinheiro contado.");
        setBusy(true);
        setError(null);
        try {
          await appFetch(`pos/cash/sessions/${session.id}/close`, { method: "POST", body: { counted: { CASH: cents }, notes: "Fechado pelo administrador" } });
          onDone();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Não foi possível fechar.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input inputMode="decimal" required value={cash} onChange={(e) => setCash(e.target.value)} placeholder="Dinheiro contado" className={`${inputBaseClass} w-40 py-2`} />
      <Button type="submit" variant="secondary" loading={busy}>
        <Lock className="w-4 h-4" />
        Fechar este caixa
      </Button>
      <InlineError message={error} />
    </form>
  );
}

/**
 * Faturamento do dia: o que entrou, quanto custou (CMV pelo custo médio do
 * Estoque) e quanto sobrou. Fechar o dia congela o relatório no histórico.
 */
export function BillingView({ report, closings }: { report: BillingReport; closings: DailyClosing[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const isToday = report.businessDate === today;

  const methods = (Object.entries(report.byMethod) as [PaymentMethod, number][]).filter(([, c]) => c > 0);
  const openSessions = report.cashSessions.filter((s) => s.status === "OPEN");
  const maxHour = Math.max(1, ...report.byHour.map((h) => h.netCents));

  async function closeDay() {
    const again = report.closing ? " O fechamento anterior deste dia será substituído." : "";
    if (!window.confirm(`Fechar o dia ${dateBR(report.businessDate)}? O faturamento fica registrado no histórico.${again}`)) return;
    setBusy(true);
    setError(null);
    try {
      await appFetch("pos/billing/close", { method: "POST", body: { date: report.businessDate } });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível fechar o dia.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-6xl space-y-8">
      <PageHeader
        title="Faturamento"
        description={
          <>
            Vendas finalizadas em <strong className="text-paper">{dateBR(report.businessDate)}</strong>
            {isToday && " (hoje)"}.{" "}
            {report.closing ? (
              <span className="text-emerald-300">Dia fechado às {time(report.closing.closedAt)}.</span>
            ) : (
              <span>Dia ainda não fechado.</span>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-1 print:hidden">
            <Link href={`?data=${shift(report.businessDate, -1)}`} className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5" title="Dia anterior">
              <ChevronLeft className="w-4 h-4" />
            </Link>
            <input
              type="date"
              value={report.businessDate}
              max={today}
              onChange={(e) => e.target.value && router.push(`?data=${e.target.value}`)}
              className={`${inputBaseClass} w-40 py-2`}
              aria-label="Dia"
            />
            <Link
              href={`?data=${shift(report.businessDate, 1)}`}
              aria-disabled={isToday}
              className={`p-2 rounded-lg ${isToday ? "pointer-events-none text-stone-700" : "text-stone-400 hover:text-paper hover:bg-white/5"}`}
              title="Próximo dia"
            >
              <ChevronRight className="w-4 h-4" />
            </Link>
            <Button variant="ghost" onClick={() => window.print()} title="Imprimir">
              <Printer className="w-4 h-4" />
            </Button>
            <Button onClick={closeDay} loading={busy} variant={report.closing ? "secondary" : "primary"} className="whitespace-nowrap">
              {report.closing ? <RotateCcw className="w-4 h-4" /> : <CalendarCheck className="w-4 h-4" />}
              {report.closing ? "Refazer fechamento" : "Fechar o dia"}
            </Button>
          </div>
        }
      />
      <InlineError message={error} />

      {(openSessions.length > 0 || report.openCount > 0) && (
        <p className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100 print:hidden">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Para fechar o dia:
          {openSessions.length > 0 && ` feche ${openSessions.length} caixa(s) aberto(s)`}
          {openSessions.length > 0 && report.openCount > 0 && " e"}
          {report.openCount > 0 && ` finalize ou cancele ${report.openCount} venda(s) aberta(s)`}.
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Faturamento líquido" value={formatBRL(report.netCents)} hint={`bruto ${formatBRL(report.grossCents)} − descontos ${formatBRL(report.discountCents)}`} />
        <Stat
          label="CMV (custo das vendas)"
          value={report.costCents != null ? formatBRL(report.costCents) : "—"}
          hint={report.inventoryActive ? "custo médio do Estoque na hora da venda" : "ative o Estoque para calcular"}
        />
        <Stat
          label="Lucro bruto"
          value={report.grossProfitCents != null ? formatBRL(report.grossProfitCents) : "—"}
          hint={report.marginPercent != null ? `margem ${report.marginPercent.toLocaleString("pt-BR")}%` : undefined}
          tone={report.grossProfitCents == null ? undefined : report.grossProfitCents >= 0 ? "good" : "bad"}
        />
        <Stat
          label="Vendas"
          value={String(report.salesCount)}
          hint={`ticket médio ${formatBRL(report.averageTicketCents)}${report.canceledCount ? ` · ${report.canceledCount} cancelada(s)` : ""}`}
        />
      </div>

      {report.costCents != null && (report.untrackedRevenueCents > 0 || report.itemsWithoutCost > 0) && (
        <p className="text-xs text-stone-500">
          {report.untrackedRevenueCents > 0 &&
            `${formatBRL(report.untrackedRevenueCents)} vieram de itens sem custo cadastrado (avulsos ou do cardápio) e entram no lucro sem custo. `}
          {report.itemsWithoutCost > 0 && `${report.itemsWithoutCost} produto(s) vendido(s) sem custo médio — lance as compras para o CMV ficar exato.`}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6">
          <h2 className="font-semibold mb-4">Por forma de pagamento</h2>
          {methods.length === 0 ? (
            <p className="text-sm text-stone-500">Nenhum pagamento.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {methods.map(([m, cents]) => (
                <li key={m} className="flex justify-between">
                  <span className="text-stone-300">{PAYMENT_METHOD_LABELS[m]}</span>
                  <span className="font-mono tabular-nums">{formatBRL(cents)}</span>
                </li>
              ))}
              {report.changeCents > 0 && (
                <li className="flex justify-between pt-2 border-t border-white/5 text-xs text-stone-500">
                  <span>Troco devolvido</span>
                  <span className="font-mono tabular-nums">{formatBRL(report.changeCents)}</span>
                </li>
              )}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold mb-4">Por terminal</h2>
          {report.byWorkstation.length === 0 ? (
            <p className="text-sm text-stone-500">Nenhuma venda.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {report.byWorkstation.map((w) => (
                <li key={w.workstationId ?? "painel"} className="flex justify-between gap-4">
                  <span className="text-stone-300">
                    {w.name} <span className="text-stone-500">· {w.salesCount} venda(s)</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatBRL(w.netCents)}
                    {report.inventoryActive && <span className="ml-2 text-xs text-stone-500">CMV {formatBRL(w.costCents)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {report.byHour.length > 0 && (
        <Card className="p-6">
          <h2 className="font-semibold mb-4">Vendas por hora</h2>
          <div className="flex items-end gap-1.5 h-32">
            {Array.from({ length: 24 }, (_, hour) => report.byHour.find((h) => h.hour === hour)).map((h, hour) => (
              <div key={hour} className="flex-1 flex flex-col items-center justify-end h-full" title={h ? `${hour}h: ${formatBRL(h.netCents)} em ${h.salesCount} venda(s)` : `${hour}h`}>
                <div className="w-full rounded-t bg-amber-500/70" style={{ height: `${h ? Math.max(4, (h.netCents / maxHour) * 100) : 0}%` }} />
                <span className="mt-1 text-[10px] text-stone-600">{hour % 3 === 0 ? hour : ""}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {report.topItems.length > 0 && (
        <Card>
          <h2 className="font-semibold p-6 pb-3">Mais vendidos</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-white/5">
              {report.topItems.map((item, index) => (
                <tr key={item.key}>
                  <td className="pl-6 py-2 w-10 text-stone-500">{index + 1}</td>
                  <td className="py-2">{item.name}</td>
                  <td className="py-2 text-right tabular-nums text-stone-400">{item.quantity} un</td>
                  <td className="pr-6 py-2 text-right font-mono tabular-nums">{formatBRL(item.revenueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Caixas do dia</h2>
        {report.cashSessions.length === 0 ? (
          <Card className="p-6 text-sm text-stone-400">Nenhum caixa aberto neste dia.</Card>
        ) : (
          report.cashSessions.map((session) =>
            session.status === "CLOSED" ? (
              <CashResult key={session.id} session={session} />
            ) : (
              <Card key={session.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {session.workstationName} <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">aberto</span>
                    </p>
                    <p className="text-xs text-stone-500">
                      desde {dateBR(session.businessDate)} {time(session.openedAt)} · dinheiro esperado na gaveta{" "}
                      {formatBRL(session.expected?.CASH ?? 0)}
                    </p>
                  </div>
                  <ForceClose session={session} onDone={() => router.refresh()} />
                </div>
              </Card>
            ),
          )
        )}
      </section>

      <section className="space-y-3 print:hidden">
        <h2 className="text-lg font-semibold">Histórico de fechamentos</h2>
        {closings.length === 0 ? (
          <Card className="p-6 text-sm text-stone-400">Nenhum dia fechado ainda.</Card>
        ) : (
          <Card className="divide-y divide-white/5">
            {closings.map((c) => (
              <Link key={c.id} href={`?data=${c.businessDate}`} className="flex flex-wrap items-center gap-4 px-5 py-3 text-sm hover:bg-white/[0.02]">
                <span className="w-24 font-medium">{dateBR(c.businessDate)}</span>
                <span className="flex-1 text-stone-400">
                  {c.snapshot.salesCount} venda(s) · fechado em {new Date(c.closedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                </span>
                <span className="font-mono tabular-nums">{formatBRL(c.snapshot.netCents)}</span>
                <span className="w-32 text-right font-mono tabular-nums text-emerald-300">
                  {c.snapshot.grossProfitCents != null ? `lucro ${formatBRL(c.snapshot.grossProfitCents)}` : ""}
                </span>
              </Link>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
