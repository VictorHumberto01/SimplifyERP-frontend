"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Minus,
  Percent,
  Plus,
  Receipt,
  Search,
  Trash2,
  Undo2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { Button, inputBaseClass, inputClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { centsToInput, formatBRL, parseBRLToCents } from "@/lib/format";
import { CashBar } from "./cash-bar";
import {
  type CashSession,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
  type PosCatalog,
  type PosCatalogItem,
  type PosTab,
} from "@/lib/types";

export interface PosBoardData {
  tabs: PosTab[];
  catalog: PosCatalog;
  /** Nomes dos terminais (id → nome), para identificar de qual caixa é cada venda. */
  workstations: Record<string, string>;
  /** Caixa (turno) aberto deste terminal — ou do painel. */
  cash: CashSession | null;
}

const POLL_MS = 30_000;
const METHODS: PaymentMethod[] = ["CASH", "CREDIT_CARD", "DEBIT_CARD", "PIX", "VOUCHER", "OTHER"];

const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function Row({ label, value, strong, accent }: { label: string; value: string; strong?: boolean; accent?: string }) {
  return (
    <div className={`flex justify-between ${strong ? "text-base font-semibold text-paper" : "text-sm text-stone-400"}`}>
      <span>{label}</span>
      <span className={`tabular-nums ${accent ?? ""}`}>{value}</span>
    </div>
  );
}

/**
 * Frente de caixa: vendas abertas, itens, desconto, pagamentos e finalização.
 * Usada no painel (`/api/app`) e no computador da estação (`/api/terminal/app`).
 */
export function PosBoard({
  initialData,
  apiBase = "/api/app",
  isAdmin = false,
  showTerminal = false,
}: {
  initialData: PosBoardData;
  apiBase?: string;
  /** Admin logado (painel) cancela direto; os demais precisam do PIN do admin. */
  isAdmin?: boolean;
  /** Painel: mostra de qual terminal é cada venda (vários caixas). */
  showTerminal?: boolean;
}) {
  const [tabs, setTabs] = useState(initialData.tabs);
  const [catalog, setCatalog] = useState(initialData.catalog.items);
  const [sources, setSources] = useState(initialData.catalog.sources);
  const [selectedId, setSelectedId] = useState<string | null>(initialData.tabs[0]?.id ?? null);
  const [panel, setPanel] = useState<"items" | "payment">("items");
  const [search, setSearch] = useState("");
  const [looseName, setLooseName] = useState("");
  const [loosePrice, setLoosePrice] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENT" | "AMOUNT">("PERCENT");
  const [discountValue, setDiscountValue] = useState("");
  const [showDiscount, setShowDiscount] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [amount, setAmount] = useState("");
  const [received, setReceived] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [workstations, setWorkstations] = useState(initialData.workstations);
  const [cancelForm, setCancelForm] = useState<{ reason: string; pin: string } | null>(null);
  const [refundForm, setRefundForm] = useState<{ paymentId: string; pin: string } | null>(null);
  const [cashSession, setCashSession] = useState<CashSession | null>(initialData.cash);

  const call = useCallback(
    <T,>(path: string, init: { method?: string; body?: unknown } = {}) => appFetch<T>(`pos/${path}`, { ...init, base: apiBase }),
    [apiBase],
  );

  // Modo caixa (uma venda por vez): a única venda aberta já é a selecionada.
  const selected = tabs.find((t) => t.id === selectedId) ?? (tabs.length === 1 ? tabs[0] : null);
  const selectedKey = selected?.id ?? null;
  /**
   * Layout adaptativo: com uma venda por vez o PDV é um caixa de supermercado
   * (cupom grande, bipar e finalizar); com várias vendas abertas ao mesmo tempo
   * (mesas, balcão) vira caixa de restaurante, com a lista de vendas.
   */
  const multi = tabs.length > 1;

  const filteredCatalog = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term
      ? catalog.filter(
          (p) =>
            p.name.toLowerCase().includes(term) ||
            p.category?.toLowerCase().includes(term) ||
            p.barcode?.toLowerCase().includes(term) ||
            p.sku?.toLowerCase().includes(term),
        )
      : catalog;
  }, [catalog, search]);


  const replaceTab = useCallback((tab: PosTab) => {
    setTabs((current) => {
      if (tab.status !== "OPEN") return current.filter((t) => t.id !== tab.id);
      return current.some((t) => t.id === tab.id) ? current.map((t) => (t.id === tab.id ? tab : t)) : [...current, tab];
    });
  }, []);

  const reload = useCallback(async () => {
    try {
      const [{ tabs: open, workstations: names }, nextCatalog] = await Promise.all([
        call<{ tabs: PosTab[]; workstations: Record<string, string> }>("tabs"),
        call<PosCatalog>("catalog"),
      ]);
      setTabs(open);
      setWorkstations(names ?? {});
      setCatalog(nextCatalog.items);
      setSources(nextCatalog.sources);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao atualizar o caixa.");
    }
  }, [call]);

  // Tempo real: vendas abertas em outro caixa (ou pedidos da mesa) aparecem sem recarregar.
  const reloadTimer = useRef<number | null>(null);
  useEffect(() => {
    const source = new EventSource(`${apiBase}/pos/stream`);
    const schedule = () => {
      if (reloadTimer.current) window.clearTimeout(reloadTimer.current);
      reloadTimer.current = window.setTimeout(reload, 150);
    };
    source.addEventListener("ready", () => {
      setLive(true);
      schedule();
    });
    source.addEventListener("pos", schedule);
    source.onerror = () => setLive(false);
    const poll = window.setInterval(reload, POLL_MS);
    return () => {
      source.close();
      window.clearInterval(poll);
    };
  }, [apiBase, reload]);

  // Ao trocar de venda ou mudar o restante, sugere receber o valor restante.
  const remaining = selected?.remainingCents ?? 0;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAmount(remaining > 0 ? centsToInput(remaining) : "");
      setReceived("");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedKey, remaining]);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível concluir.");
    } finally {
      setBusy(null);
    }
  }

  const tabAction = (key: string, path: string, init: { method?: string; body?: unknown }) =>
    run(key, async () => {
      const { tab } = await call<{ tab: PosTab }>(path, init);
      replaceTab(tab);
    });

  function openTab(e: React.FormEvent) {
    e.preventDefault();
    run("open", async () => {
      const { tab } = await call<{ tab: PosTab }>("tabs", { method: "POST", body: { label: newLabel.trim() || null } });
      replaceTab(tab);
      setSelectedId(tab.id);
      setNewLabel("");
      setPanel("items");
    });
  }

  /**
   * Modo caixa: lançar o primeiro item já abre a venda (não precisa clicar em
   * "Nova venda"). Bipes rápidos em sequência compartilham a mesma abertura.
   */
  const pendingSale = useRef<Promise<string> | null>(null);
  function ensureSale(): Promise<string> {
    if (selected) return Promise.resolve(selected.id);
    if (multi) return Promise.reject(new Error("Selecione uma venda na lista."));
    pendingSale.current ??= call<{ tab: PosTab }>("tabs", { method: "POST", body: {} })
      .then(({ tab }) => {
        replaceTab(tab);
        setSelectedId(tab.id);
        return tab.id;
      })
      .finally(() => {
        pendingSale.current = null;
      });
    return pendingSale.current;
  }

  function addProduct(product: PosCatalogItem) {
    run(`add-${product.id}`, async () => {
      const tabId = await ensureSale();
      const { tab } = await call<{ tab: PosTab }>(`tabs/${tabId}/items`, {
        method: "POST",
        body: product.source === "INVENTORY" ? { productId: product.id, quantity: 1 } : { menuItemId: product.id, quantity: 1 },
      });
      replaceTab(tab);
    });
  }

  /** Abre outra venda sem fechar a atual — o PDV passa para o modo restaurante. */
  function openParallelSale() {
    run("open", async () => {
      const { tab } = await call<{ tab: PosTab }>("tabs", { method: "POST", body: {} });
      replaceTab(tab);
      setSelectedId(tab.id);
      setPanel("items");
    });
  }

  /** Leitor de código de barras "digita" o código e manda Enter: casa exato com código de barras ou SKU. */
  function handleSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const code = search.trim().toLowerCase();
    if (!code) return;
    const exact =
      catalog.find((p) => p.barcode?.toLowerCase() === code || p.sku?.toLowerCase() === code) ??
      (filteredCatalog.length === 1 ? filteredCatalog[0] : undefined);
    if (exact) {
      addProduct(exact);
      setSearch("");
    } else {
      setError(`Nenhum produto com o código "${search.trim()}".`);
    }
  }

  function addLoose(e: React.FormEvent) {
    e.preventDefault();
    const priceCents = parseBRLToCents(loosePrice);
    if (priceCents === null) {
      setError("Informe um preço válido, ex.: 12,50");
      return;
    }
    run("loose", async () => {
      const tabId = await ensureSale();
      const { tab } = await call<{ tab: PosTab }>(`tabs/${tabId}/items`, {
        method: "POST",
        body: { name: looseName, unitPriceCents: priceCents, quantity: 1 },
      });
      replaceTab(tab);
      setLooseName("");
      setLoosePrice("");
    });
  }

  function applyDiscount(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const value =
      discountType === "PERCENT"
        ? Math.round(Number(discountValue.replace(",", ".")) * 100)
        : parseBRLToCents(discountValue);
    if (!value || value <= 0 || Number.isNaN(value)) {
      setError("Informe um desconto válido.");
      return;
    }
    tabAction("discount", `tabs/${selected.id}/discount`, { method: "PUT", body: { type: discountType, value } });
    setShowDiscount(false);
    setDiscountValue("");
  }

  function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const amountCents = parseBRLToCents(amount);
    const receivedCents = method === "CASH" && received ? parseBRLToCents(received) : null;
    if (!amountCents) {
      setError("Informe o valor do pagamento.");
      return;
    }
    run("pay", async () => {
      const { tab, changeCents } = await call<{ tab: PosTab; changeCents: number }>(`tabs/${selected.id}/payments`, {
        method: "POST",
        body: { method, amountCents, receivedCents },
      });
      replaceTab(tab);
      if (changeCents > 0) setNotice(`Troco: ${formatBRL(changeCents)}`);
    });
  }

  function closeTab() {
    if (!selected) return;
    const closing = selected;
    run("close", async () => {
      const { tab } = await call<{ tab: PosTab }>(`tabs/${closing.id}/close`, { method: "POST" });
      replaceTab(tab);
      setNotice(`${closing.label} (#${closing.number}) finalizada — ${formatBRL(tab.totalCents)}.`);
      setSelectedId(tabs.find((t) => t.id !== closing.id)?.id ?? null);
      setPanel("items");
    });
  }

  /** Cancelamento: o admin cancela direto; no terminal exige o PIN do administrador. */
  function cancelTab(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !cancelForm) return;
    const canceling = selected;
    run("cancel", async () => {
      const { tab } = await call<{ tab: PosTab }>(`tabs/${canceling.id}/cancel`, {
        method: "POST",
        body: { reason: cancelForm.reason, ...(isAdmin ? {} : { adminPin: cancelForm.pin }) },
      });
      replaceTab(tab);
      setCancelForm(null);
      setNotice(`${canceling.label} (#${canceling.number}) cancelada.`);
      setSelectedId(tabs.find((t) => t.id !== canceling.id)?.id ?? null);
    });
  }

  /** Estorno de pagamento: o admin estorna direto; no terminal exige o PIN do administrador. */
  function refundPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !refundForm) return;
    const { paymentId, pin } = refundForm;
    run(`refund-${paymentId}`, async () => {
      const { tab } = await call<{ tab: PosTab }>(`tabs/${selected.id}/payments/${paymentId}/refund`, {
        method: "POST",
        body: isAdmin ? {} : { adminPin: pin },
      });
      replaceTab(tab);
      setRefundForm(null);
      setNotice("Pagamento estornado.");
    });
  }

  const terminalLabel = (tab: PosTab) =>
    tab.workstationId ? (workstations[tab.workstationId] ?? "Outro caixa") : "Compartilhada";

  const amountCents = parseBRLToCents(amount) ?? 0;
  const receivedCents = parseBRLToCents(received) ?? 0;
  const changePreview = method === "CASH" && receivedCents > amountCents ? receivedCents - amountCents : 0;

  const liveBadge = (
    <span className="flex items-center gap-1.5 text-[11px] text-stone-500">
      <span className={`w-1.5 h-1.5 rounded-full ${live ? "bg-emerald-400" : "bg-amber-400 animate-pulse"}`} />
      {live ? "ao vivo" : "conectando"}
    </span>
  );

  const salesListColumn = (
      <section className="flex flex-col min-h-0 rounded-2xl border border-white/5 bg-white/[0.02] p-3">
        <div className="flex items-center justify-between px-1 pb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-stone-300">Vendas abertas</h2>
          <span className="flex items-center gap-1.5 text-[11px] text-stone-500">
            <span className={`w-1.5 h-1.5 rounded-full ${live ? "bg-emerald-400" : "bg-amber-400 animate-pulse"}`} />
            {live ? "ao vivo" : "conectando"}
          </span>
        </div>
        <form onSubmit={openTab} className="flex gap-2 mb-3">
          <input
            value={newLabel}
            maxLength={40}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Nome (opcional)"
            className={`${inputClass} py-2`}
          />
          <Button type="submit" loading={busy === "open"} className="!px-3" title="Nova venda">
            <Plus className="w-4 h-4" />
          </Button>
        </form>
        <div className="flex-1 overflow-y-auto space-y-2">
          {tabs.length === 0 ? (
            <p className="px-1 py-8 text-center text-sm text-stone-500">Nenhuma venda aberta.</p>
          ) : (
            tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setSelectedId(tab.id);
                  setPanel("items");
                  setCancelForm(null);
                  setRefundForm(null);
                }}
                className={`w-full text-left rounded-xl border p-3 transition-colors ${
                  tab.id === selectedId ? "border-amber-500/70 bg-amber-500/10" : "border-white/10 bg-stone-900 hover:border-white/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{tab.label}</span>
                  <span className="text-xs text-stone-500">#{tab.number}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-stone-400">
                  <span className="flex items-center gap-1.5">
                    {tab.fromDigitalMenu && <UtensilsCrossed className="w-3 h-3 text-amber-300" />}
                    {tab.items.length} {tab.items.length === 1 ? "item" : "itens"} · {time(tab.openedAt)}
                  </span>
                  {(showTerminal || !tab.workstationId) && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        tab.workstationId ? "bg-white/5 text-stone-300" : "bg-amber-500/10 text-amber-300"
                      }`}
                      title={tab.workstationId ? "Terminal dono desta venda" : "Qualquer caixa pode receber esta venda"}
                    >
                      {terminalLabel(tab)}
                    </span>
                  )}
                  <span className="font-mono text-paper">{formatBRL(tab.totalCents)}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </section>
  );

  const saleColumn = (
      <section className="flex flex-col min-h-0 rounded-2xl border border-white/10 bg-stone-900/90 p-5">
        {!selected ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-stone-500 gap-2">
            <Receipt className="w-8 h-8" />
            <p className="text-sm">
              {multi ? "Selecione uma venda na lista." : "Caixa livre. Bipe ou escolha um produto para começar a próxima venda."}
            </p>
          </div>
        ) : (
          <>
            <header className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-2xl leading-tight">{selected.label}</h2>
                <p className="text-xs text-stone-500">
                  Venda #{selected.number} · aberta às {time(selected.openedAt)}
                </p>
              </div>
              {selected.payments.length === 0 && (
                <Button
                  variant="ghost"
                  onClick={() => setCancelForm({ reason: "", pin: "" })}
                  disabled={busy === "cancel"}
                  className="!text-red-300"
                >
                  <Ban className="w-4 h-4" />
                  Cancelar venda
                </Button>
              )}
            </header>

            {cancelForm && (
              <form onSubmit={cancelTab} className="mb-4 rounded-xl border border-red-500/30 bg-red-500/5 p-4 space-y-3">
                <p className="text-sm font-semibold text-red-200">Cancelar {selected.label}?</p>
                <input
                  autoFocus
                  required
                  minLength={3}
                  maxLength={200}
                  value={cancelForm.reason}
                  onChange={(e) => setCancelForm({ ...cancelForm, reason: e.target.value })}
                  placeholder="Motivo (ex.: cliente desistiu)"
                  className={inputClass}
                />
                {!isAdmin && (
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    value={cancelForm.pin}
                    onChange={(e) => setCancelForm({ ...cancelForm, pin: e.target.value.replace(/\D/g, "") })}
                    placeholder="PIN do administrador"
                    className={`${inputClass} font-mono tracking-[0.3em]`}
                  />
                )}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setCancelForm(null)}>
                    Voltar
                  </Button>
                  <Button type="submit" variant="danger" loading={busy === "cancel"}>
                    {isAdmin ? "Confirmar cancelamento" : "Autorizar e cancelar"}
                  </Button>
                </div>
              </form>
            )}

            <div className="flex-1 overflow-y-auto -mx-2">
              {selected.items.length === 0 ? (
                <p className="px-2 py-10 text-center text-sm text-stone-500">Nenhum item. Lance pelo painel ao lado.</p>
              ) : (
                <ul className="divide-y divide-white/5">
                  {selected.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-2 py-2.5">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-paper truncate">{item.name}</p>
                        <p className="text-xs text-stone-500">
                          {formatBRL(item.unitPriceCents)}
                          {item.source === "DIGITAL_MENU" && (
                            <span className="ml-2 text-amber-300/80">pedido da mesa #{item.orderNumber}</span>
                          )}
                          {item.notes && <span className="ml-2 italic">· {item.notes}</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            item.quantity > 1
                              ? tabAction(`qty-${item.id}`, `tabs/${selected.id}/items/${item.id}`, {
                                  method: "PATCH",
                                  body: { quantity: item.quantity - 1 },
                                })
                              : tabAction(`qty-${item.id}`, `tabs/${selected.id}/items/${item.id}`, { method: "DELETE" })
                          }
                          disabled={busy === `qty-${item.id}`}
                          className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center"
                          aria-label="Diminuir"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-sm tabular-nums">{item.quantity}</span>
                        <button
                          onClick={() =>
                            tabAction(`qty-${item.id}`, `tabs/${selected.id}/items/${item.id}`, {
                              method: "PATCH",
                              body: { quantity: item.quantity + 1 },
                            })
                          }
                          disabled={busy === `qty-${item.id}`}
                          className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center"
                          aria-label="Aumentar"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="w-24 text-right font-mono text-sm tabular-nums">{formatBRL(item.subtotalCents)}</span>
                      <button
                        onClick={() => tabAction(`del-${item.id}`, `tabs/${selected.id}/items/${item.id}`, { method: "DELETE" })}
                        disabled={busy === `del-${item.id}`}
                        className="p-1.5 rounded-lg text-stone-500 hover:text-red-300 hover:bg-red-500/10"
                        aria-label="Remover item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-white/10 space-y-1.5">
              <Row label="Subtotal" value={formatBRL(selected.subtotalCents)} />
              <div className="flex items-center justify-between text-sm text-stone-400">
                <button
                  onClick={() => setShowDiscount((v) => !v)}
                  className="flex items-center gap-1.5 hover:text-paper"
                  disabled={selected.items.length === 0}
                >
                  <Percent className="w-3.5 h-3.5" />
                  Desconto
                  {selected.discount?.type === "PERCENT" && ` (${selected.discount.value / 100}%)`}
                </button>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">−{formatBRL(selected.discountCents)}</span>
                  {selected.discount && (
                    <button
                      onClick={() => tabAction("discount", `tabs/${selected.id}/discount`, { method: "PUT", body: { type: null } })}
                      className="text-stone-500 hover:text-red-300"
                      aria-label="Remover desconto"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              </div>
              {showDiscount && (
                <form onSubmit={applyDiscount} className="flex items-center gap-2 py-1">
                  <div className="flex rounded-lg bg-white/5 p-0.5 text-xs">
                    {(["PERCENT", "AMOUNT"] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setDiscountType(type)}
                        className={`px-2.5 py-1 rounded-md ${discountType === type ? "bg-white/10 text-paper" : "text-stone-400"}`}
                      >
                        {type === "PERCENT" ? "%" : "R$"}
                      </button>
                    ))}
                  </div>
                  <input
                    autoFocus
                    inputMode="decimal"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder={discountType === "PERCENT" ? "10" : "5,00"}
                    className={`${inputClass} py-1.5`}
                  />
                  <Button type="submit" loading={busy === "discount"} className="!py-1.5">
                    Aplicar
                  </Button>
                </form>
              )}
              <Row label="Total" value={formatBRL(selected.totalCents)} strong />
              {selected.payments.length > 0 && (
                <>
                  {selected.payments.map((payment) => (
                    <div key={payment.id}>
                      <div className="flex items-center justify-between text-sm text-emerald-300/90">
                        <span>
                          {PAYMENT_METHOD_LABELS[payment.method]}
                          {payment.changeCents > 0 && <span className="text-stone-500"> · troco {formatBRL(payment.changeCents)}</span>}
                        </span>
                        <span className="flex items-center gap-2 tabular-nums">
                          {formatBRL(payment.amountCents)}
                          <button
                            onClick={() => setRefundForm({ paymentId: payment.id, pin: "" })}
                            className="text-stone-500 hover:text-red-300"
                            aria-label="Estornar pagamento"
                            title="Estornar pagamento"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </div>
                      {refundForm?.paymentId === payment.id && (
                        <form onSubmit={refundPayment} className="my-2 flex flex-wrap items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/5 p-3">
                          <span className="text-xs text-red-200 w-full">
                            Estornar {PAYMENT_METHOD_LABELS[payment.method]} de {formatBRL(payment.amountCents)}?
                          </span>
                          {!isAdmin && (
                            <input
                              autoFocus
                              required
                              type="password"
                              inputMode="numeric"
                              autoComplete="off"
                              maxLength={8}
                              value={refundForm.pin}
                              onChange={(e) => setRefundForm({ ...refundForm, pin: e.target.value.replace(/\D/g, "") })}
                              placeholder="PIN do administrador"
                              className={`${inputBaseClass} flex-1 min-w-40 py-1.5 font-mono tracking-[0.3em]`}
                            />
                          )}
                          <Button type="button" variant="ghost" className="!py-1.5" onClick={() => setRefundForm(null)}>
                            Voltar
                          </Button>
                          <Button type="submit" variant="danger" className="!py-1.5" loading={busy === `refund-${payment.id}`}>
                            {isAdmin ? "Estornar" : "Autorizar estorno"}
                          </Button>
                        </form>
                      )}
                    </div>
                  ))}
                  <Row
                    label="Falta receber"
                    value={formatBRL(selected.remainingCents)}
                    strong
                    accent={selected.remainingCents === 0 ? "text-emerald-300" : "text-amber-300"}
                  />
                </>
              )}
            </div>
          </>
        )}
      </section>
  );

  const actionColumn = (
      <section className="flex flex-col min-h-0 rounded-2xl border border-white/5 bg-white/[0.02] p-3">
        <div className="flex rounded-xl bg-white/5 p-1 mb-3">
          {(
            [
              ["items", "Lançar itens"],
              ["payment", "Receber"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setPanel(key)}
              disabled={!selected && (multi || key === "payment")}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors disabled:opacity-40 ${
                panel === key ? "bg-white/10 text-paper" : "text-stone-400 hover:text-paper"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(error || notice) && (
          <p
            role="alert"
            className={`mb-3 rounded-xl px-3 py-2 text-sm ${
              error ? "bg-red-500/10 text-red-300 border border-red-500/20" : "bg-emerald-500/10 text-emerald-200 border border-emerald-500/20"
            }`}
          >
            {error ?? notice}
          </p>
        )}

        {!selected && (multi || panel === "payment") ? (
          <p className="px-2 py-8 text-center text-sm text-stone-500">
            {multi ? "Selecione uma venda." : "Lance o primeiro item para começar a venda."}
          </p>
        ) : panel === "items" ? (
          <div className="flex flex-col min-h-0 flex-1">
            <div className="relative mb-2">
              <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKey}
                placeholder={sources.inventory ? "Buscar ou bipar código de barras" : "Buscar produto"}
                className={`${inputClass} pl-9`}
              />
            </div>
            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-2 content-start">
              {filteredCatalog.map((product) => (
                <button
                  key={product.id}
                  onClick={() => addProduct(product)}
                  disabled={busy === `add-${product.id}`}
                  className="rounded-xl border border-white/10 bg-stone-900 p-3 text-left hover:border-amber-500/50 active:bg-amber-500/10 transition-colors disabled:opacity-50"
                >
                  <p className="text-sm font-medium leading-snug line-clamp-2">{product.name}</p>
                  <p className="mt-1 flex items-center justify-between gap-1 text-xs">
                    <span className="font-mono text-amber-300">{formatBRL(product.priceCents)}</span>
                    {product.stockQuantity !== null && (
                      <span className={product.stockQuantity <= 0 ? "text-red-400" : "text-stone-500"}>
                        {product.stockQuantity} {product.unit?.toLowerCase()}
                      </span>
                    )}
                    {sources.inventory && sources.menu && product.source === "MENU" && (
                      <span className="text-stone-500">cardápio</span>
                    )}
                  </p>
                </button>
              ))}
              {filteredCatalog.length === 0 && (
                <p className="col-span-2 py-6 text-center text-xs text-stone-500">
                  {catalog.length > 0
                    ? "Nenhum produto encontrado."
                    : sources.inventory || sources.menu
                      ? "Nenhum produto cadastrado ainda."
                      : "Sem catálogo ativo: lance itens avulsos abaixo. Ative o Estoque ou o Cardápio Digital para vender por produto."}
                </p>
              )}
            </div>
            <form onSubmit={addLoose} className="mt-3 pt-3 border-t border-white/10 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Item avulso</p>
              <div className="flex gap-2">
                <input
                  required
                  value={looseName}
                  maxLength={80}
                  onChange={(e) => setLooseName(e.target.value)}
                  placeholder="Descrição"
                  className={`${inputClass} py-2`}
                />
                <input
                  required
                  inputMode="decimal"
                  value={loosePrice}
                  onChange={(e) => setLoosePrice(e.target.value)}
                  placeholder="0,00"
                  className={`${inputBaseClass} py-2 w-24`}
                />
                <Button type="submit" loading={busy === "loose"} className="!px-3" aria-label="Adicionar item avulso">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </form>
          </div>
        ) : !selected ? null : (
          <div className="space-y-4">
            {selected.remainingCents > 0 ? (
              <form onSubmit={pay} className="space-y-3">
                {!cashSession && (
                  <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    Abra o caixa (no topo) para receber pagamentos.
                  </p>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                        method === m ? "border-amber-500/70 bg-amber-500/15 text-amber-100" : "border-white/10 text-stone-300 hover:border-white/25"
                      }`}
                    >
                      {PAYMENT_METHOD_LABELS[m]}
                    </button>
                  ))}
                </div>
                <label className="block text-xs text-stone-400">
                  Valor a receber (falta {formatBRL(selected.remainingCents)})
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`${inputClass} mt-1 font-mono text-lg`}
                  />
                </label>
                {method === "CASH" && (
                  <label className="block text-xs text-stone-400">
                    Valor entregue pelo cliente (opcional)
                    <input
                      inputMode="decimal"
                      value={received}
                      onChange={(e) => setReceived(e.target.value)}
                      placeholder="ex.: 100,00"
                      className={`${inputClass} mt-1 font-mono text-lg`}
                    />
                    {changePreview > 0 && (
                      <span className="mt-1 block text-sm font-semibold text-emerald-300">Troco: {formatBRL(changePreview)}</span>
                    )}
                  </label>
                )}
                <Button type="submit" loading={busy === "pay"} disabled={!cashSession} className="w-full !py-3">
                  Registrar pagamento
                </Button>
              </form>
            ) : (
              <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-3 text-sm text-emerald-200">
                {selected.items.length === 0 ? "Lance itens antes de receber." : "Total recebido. Pode finalizar a venda."}
              </p>
            )}

            <Button
              onClick={closeTab}
              loading={busy === "close"}
              disabled={selected.items.length === 0 || selected.remainingCents > 0}
              className="w-full !py-4 !bg-emerald-500 hover:!bg-emerald-400 text-base"
            >
              <CheckCircle2 className="w-5 h-5" />
              Finalizar venda
            </Button>
          </div>
        )}
      </section>
  );

  // Restaurante: várias vendas abertas ao mesmo tempo → lista de vendas | venda | lançar/receber.
  const cashBar = <CashBar call={call} session={cashSession} onSession={setCashSession} isAdmin={isAdmin} />;

  if (multi) {
    return (
      <div className="space-y-4">
        {cashBar}
        <div className="grid grid-cols-1 xl:grid-cols-[280px_minmax(0,1fr)_360px] gap-4 min-h-[calc(100vh-13rem)]">
          {salesListColumn}
          {saleColumn}
          {actionColumn}
        </div>
      </div>
    );
  }

  // Supermercado: uma venda por vez → cupom grande, total em destaque e foco em bipar/finalizar.
  return (
    <div className="flex flex-col gap-4 min-h-[calc(100vh-13rem)]">
      {cashBar}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-stone-900/90 px-5 py-3">
        <div className="mr-auto">
          <p className="text-xs uppercase tracking-wider text-stone-500">
            {selected ? `Venda #${selected.number}` : "Caixa livre"}
          </p>
          <p className="text-sm text-stone-300">
            {selected
              ? `${selected.items.reduce((sum, item) => sum + item.quantity, 0)} item(ns) no cupom`
              : "Próximo cliente: bipe ou escolha um produto"}
          </p>
        </div>
        {liveBadge}
        {selected && (
          <Button variant="ghost" onClick={openParallelSale} loading={busy === "open"} title="Abrir outra venda sem fechar esta">
            <Plus className="w-4 h-4" />
            Nova venda em paralelo
          </Button>
        )}
        <div className="text-right">
          <p className="text-xs uppercase tracking-wider text-stone-500">Total</p>
          <p className="font-display text-4xl tabular-nums leading-none">{formatBRL(selected?.totalCents ?? 0)}</p>
        </div>
      </div>
      <div className="grid flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-4">
        {saleColumn}
        {actionColumn}
      </div>
    </div>
  );
}
