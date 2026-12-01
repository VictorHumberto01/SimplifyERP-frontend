"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChefHat, Loader2, Minus, Plus, ShoppingBag, UtensilsCrossed, X } from "lucide-react";
import { PublicApiError, publicFetch } from "@/lib/client-api";
import { formatBRL } from "@/lib/format";
import { groupByCategory, type OrderStatus } from "@/lib/types";

interface PublicMenuItem {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  priceCents: number;
}

interface PublicMenuResponse {
  establishment: { name: string };
  table: { label: string };
  menu: { items: PublicMenuItem[] };
}

interface PublicOrder {
  id: string;
  number: number;
  status: OrderStatus;
  tableLabel: string;
  totalCents: number;
  items: { id: string; name: string; quantity: number; notes: string | null }[];
  createdAt: string;
}

interface CartLine {
  item: PublicMenuItem;
  quantity: number;
  notes: string;
}

const POLL_MS = 8_000;
const MAX_QUANTITY = 50;
const FINAL_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELED"];

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PENDING", label: "Recebido" },
  { status: "PREPARING", label: "Em preparo" },
  { status: "READY", label: "Pronto" },
  { status: "DELIVERED", label: "Entregue" },
];

const storageKey = (token: string) => `simplifyerp:orders:${token}`;

function loadTrackedIds(token: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey(token));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}

function saveTrackedIds(token: string, ids: string[]) {
  window.localStorage.setItem(storageKey(token), JSON.stringify(ids.slice(0, 10)));
}

async function fetchTrackedOrders(token: string): Promise<PublicOrder[]> {
  const ids = loadTrackedIds(token);
  if (ids.length === 0) return [];
  const results = await Promise.all(
    ids.map((id) =>
      publicFetch<{ order: PublicOrder }>(`tables/${encodeURIComponent(token)}/orders/${id}`)
        .then((r) => r.order)
        .catch((err) => (err instanceof PublicApiError && err.status === 404 ? null : undefined)),
    ),
  );
  // Esquece pedidos que não existem mais para esta mesa (ex. QR Code regenerado).
  const gone = new Set(ids.filter((_, index) => results[index] === null));
  if (gone.size > 0) saveTrackedIds(token, ids.filter((id) => !gone.has(id)));
  return results.filter((order): order is PublicOrder => Boolean(order));
}

function Stepper({ quantity, onChange }: { quantity: number; onChange: (quantity: number) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-stone-900 text-paper p-1">
      <button
        onClick={() => onChange(quantity - 1)}
        aria-label="Diminuir"
        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
      >
        <Minus className="w-4 h-4" />
      </button>
      <span className="w-6 text-center text-sm font-semibold tabular-nums">{quantity}</span>
      <button
        onClick={() => onChange(Math.min(MAX_QUANTITY, quantity + 1))}
        aria-label="Aumentar"
        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
}

function OrderProgress({ order }: { order: PublicOrder }) {
  if (order.status === "CANCELED") {
    return (
      <div className="rounded-2xl bg-white border border-stone-200 p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="font-display text-2xl">Pedido #{order.number}</span>
          <span className="text-xs font-semibold uppercase tracking-wider text-red-600">Cancelado</span>
        </div>
        <p className="text-sm text-stone-600">Este pedido foi cancelado pelo estabelecimento. Fale com o atendente.</p>
      </div>
    );
  }

  const currentIndex = STEPS.findIndex((step) => step.status === order.status);

  return (
    <div className="rounded-2xl bg-white border border-stone-200 p-5">
      <div className="flex items-center justify-between mb-4">
        <span className="font-display text-2xl">Pedido #{order.number}</span>
        <span className="text-sm text-stone-500">{formatBRL(order.totalCents)}</span>
      </div>

      <ol className="grid grid-cols-4 gap-1 mb-4">
        {STEPS.map((step, index) => {
          const done = index <= currentIndex;
          return (
            <li key={step.status} className="flex flex-col items-center text-center gap-1.5">
              <span
                className={`w-full h-1.5 rounded-full ${done ? (order.status === "READY" ? "bg-emerald-500" : "bg-amber-500") : "bg-stone-200"}`}
              />
              <span className={`text-[11px] font-medium ${index === currentIndex ? "text-stone-900" : "text-stone-400"}`}>
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {order.status === "READY" && (
        <p className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800 font-medium">
          Seu pedido está pronto! Já já chega na sua mesa.
        </p>
      )}

      <ul className="space-y-1 text-sm text-stone-700">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-semibold">{item.quantity}×</span> {item.name}
            {item.notes && <span className="text-stone-500"> — {item.notes}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CustomerMenu({ token }: { token: string }) {
  const [data, setData] = useState<PublicMenuResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cart, setCart] = useState<Map<string, CartLine>>(new Map());
  const [view, setView] = useState<"menu" | "cart" | "orders">("menu");
  const [customerName, setCustomerName] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [orders, setOrders] = useState<PublicOrder[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const sectionRefs = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    publicFetch<PublicMenuResponse>(`tables/${encodeURIComponent(token)}/menu`)
      .then((response) => {
        setData(response);
        document.title = `${response.establishment.name} · Cardápio`;
      })
      .catch((err) => setLoadError(err instanceof PublicApiError ? err.message : "Não foi possível carregar o cardápio."));
  }, [token]);

  const hasOpenOrders = orders.some((order) => !FINAL_STATUSES.includes(order.status));
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetchTrackedOrders(token).then((tracked) => {
        if (!cancelled) setOrders(tracked);
      });
    load();
    const interval = hasOpenOrders ? window.setInterval(load, POLL_MS) : undefined;
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [token, hasOpenOrders]);

  const groups = useMemo(() => groupByCategory(data?.menu.items ?? [], "Cardápio"), [data]);
  const lines = [...cart.values()];
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const totalCents = lines.reduce((sum, line) => sum + line.quantity * line.item.priceCents, 0);

  function setQuantity(item: PublicMenuItem, quantity: number) {
    setCart((current) => {
      const next = new Map(current);
      if (quantity <= 0) next.delete(item.id);
      else next.set(item.id, { item, quantity, notes: current.get(item.id)?.notes ?? "" });
      return next;
    });
  }

  function setLineNotes(itemId: string, notes: string) {
    setCart((current) => {
      const line = current.get(itemId);
      if (!line) return current;
      return new Map(current).set(itemId, { ...line, notes });
    });
  }

  async function sendOrder() {
    setSending(true);
    setSendError(null);
    try {
      const { order } = await publicFetch<{ order: PublicOrder }>(`tables/${encodeURIComponent(token)}/orders`, {
        method: "POST",
        body: {
          customerName: customerName.trim() || null,
          notes: orderNotes.trim() || null,
          items: lines.map((line) => ({
            menuItemId: line.item.id,
            quantity: line.quantity,
            notes: line.notes.trim() || null,
          })),
        },
      });
      saveTrackedIds(token, [order.id, ...loadTrackedIds(token).filter((id) => id !== order.id)]);
      setOrders((current) => [order, ...current.filter((o) => o.id !== order.id)]);
      setCart(new Map());
      setOrderNotes("");
      setView("orders");
      window.scrollTo({ top: 0 });
    } catch (err) {
      setSendError(err instanceof PublicApiError ? err.message : "Não foi possível enviar o pedido.");
    } finally {
      setSending(false);
    }
  }

  function scrollToCategory(category: string) {
    setActiveCategory(category);
    sectionRefs.current.get(category)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (loadError) {
    return (
      <main className="min-h-screen bg-paper text-stone-900 flex items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <UtensilsCrossed className="w-10 h-10 mx-auto mb-4 text-stone-400" />
          <h1 className="font-display text-2xl mb-2">Cardápio indisponível</h1>
          <p className="text-sm text-stone-600">{loadError}</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-paper flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-stone-400" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-paper text-stone-900 pb-28">
      <header className="bg-stone-900 text-paper px-5 pt-8 pb-6">
        <div className="max-w-xl mx-auto">
          <p className="text-xs uppercase tracking-[0.2em] text-amber-400 mb-2">{data.table.label}</p>
          <h1 className="font-display text-3xl leading-tight">{data.establishment.name}</h1>
          {orders.length > 0 && view === "menu" && (
            <button
              onClick={() => setView("orders")}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/15"
            >
              <ChefHat className="w-4 h-4 text-amber-400" />
              Acompanhar {orders.length === 1 ? "meu pedido" : `meus ${orders.length} pedidos`}
            </button>
          )}
        </div>
      </header>

      {view === "orders" && (
        <section className="max-w-xl mx-auto px-5 py-6 space-y-4">
          <button onClick={() => setView("menu")} className="inline-flex items-center gap-2 text-sm text-stone-600">
            <ArrowLeft className="w-4 h-4" /> Voltar ao cardápio
          </button>
          <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
            <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-5 h-5" />
            </div>
            <p className="text-sm text-emerald-900">
              Seus pedidos vão direto para a cozinha. Esta tela atualiza sozinha conforme o preparo avança.
            </p>
          </div>
          {orders.map((order) => (
            <OrderProgress key={order.id} order={order} />
          ))}
          <button
            onClick={() => setView("menu")}
            className="w-full rounded-2xl border-2 border-stone-900 py-3.5 text-sm font-semibold hover:bg-stone-900 hover:text-paper transition-colors"
          >
            Pedir mais alguma coisa
          </button>
        </section>
      )}

      {view === "menu" && (
        <>
          {groups.length > 1 && (
            <nav className="sticky top-0 z-10 bg-paper/95 backdrop-blur border-b border-stone-200">
              <div className="max-w-xl mx-auto flex gap-2 overflow-x-auto px-5 py-3 [scrollbar-width:none]">
                {groups.map(({ category }) => (
                  <button
                    key={category}
                    onClick={() => scrollToCategory(category)}
                    className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                      activeCategory === category ? "bg-stone-900 text-paper" : "bg-white border border-stone-200 text-stone-700"
                    }`}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </nav>
          )}

          <div className="max-w-xl mx-auto px-5 py-6 space-y-8">
            {groups.map(({ category, items }) => (
              <section
                key={category}
                ref={(el) => {
                  if (el) sectionRefs.current.set(category, el);
                }}
                className="scroll-mt-16"
              >
                <h2 className="font-display text-xl mb-3">{category}</h2>
                <ul className="space-y-3">
                  {items.map((item) => {
                    const quantity = cart.get(item.id)?.quantity ?? 0;
                    return (
                      <li
                        key={item.id}
                        className={`rounded-2xl bg-white border p-4 flex items-start gap-4 transition-colors ${
                          quantity > 0 ? "border-amber-500" : "border-stone-200"
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold leading-snug">{item.name}</h3>
                          {item.description && <p className="text-sm text-stone-500 mt-1">{item.description}</p>}
                          <p className="mt-2 font-semibold text-stone-900">{formatBRL(item.priceCents)}</p>
                        </div>
                        {quantity > 0 ? (
                          <Stepper quantity={quantity} onChange={(q) => setQuantity(item, q)} />
                        ) : (
                          <button
                            onClick={() => setQuantity(item, 1)}
                            aria-label={`Adicionar ${item.name}`}
                            className="w-10 h-10 shrink-0 rounded-full bg-amber-500 text-stone-950 flex items-center justify-center hover:bg-amber-400"
                          >
                            <Plus className="w-5 h-5" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      {view === "cart" && (
        <section className="max-w-xl mx-auto px-5 py-6 space-y-5">
          <button onClick={() => setView("menu")} className="inline-flex items-center gap-2 text-sm text-stone-600">
            <ArrowLeft className="w-4 h-4" /> Continuar escolhendo
          </button>
          <h2 className="font-display text-2xl">Seu pedido</h2>

          {lines.length === 0 ? (
            <p className="text-sm text-stone-500">Seu pedido está vazio.</p>
          ) : (
            <ul className="space-y-3">
              {lines.map((line) => (
                <li key={line.item.id} className="rounded-2xl bg-white border border-stone-200 p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold">{line.item.name}</p>
                      <p className="text-sm text-stone-500">{formatBRL(line.item.priceCents * line.quantity)}</p>
                    </div>
                    <Stepper quantity={line.quantity} onChange={(q) => setQuantity(line.item, q)} />
                  </div>
                  <input
                    value={line.notes}
                    maxLength={140}
                    onChange={(e) => setLineNotes(line.item.id, e.target.value)}
                    placeholder="Alguma observação? Ex.: sem cebola"
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
                  />
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-3">
            <input
              value={customerName}
              maxLength={60}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Seu nome (opcional)"
              className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm focus:outline-none focus:border-amber-500"
            />
            <textarea
              value={orderNotes}
              maxLength={300}
              rows={2}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Observação para a cozinha (opcional)"
              className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm focus:outline-none focus:border-amber-500 resize-none"
            />
          </div>

          {sendError && (
            <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {sendError}
            </p>
          )}
        </section>
      )}

      {view !== "orders" && itemCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 p-4 bg-gradient-to-t from-paper via-paper to-transparent">
          <div className="max-w-xl mx-auto">
            {view === "menu" ? (
              <button
                onClick={() => setView("cart")}
                className="w-full rounded-2xl bg-stone-900 text-paper px-5 py-4 flex items-center gap-3 shadow-xl"
              >
                <span className="relative">
                  <ShoppingBag className="w-5 h-5" />
                  <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-amber-500 text-stone-950 text-[11px] font-bold flex items-center justify-center">
                    {itemCount}
                  </span>
                </span>
                <span className="font-semibold">Ver pedido</span>
                <span className="ml-auto font-semibold">{formatBRL(totalCents)}</span>
              </button>
            ) : (
              <button
                onClick={sendOrder}
                disabled={sending}
                className="w-full rounded-2xl bg-amber-500 text-stone-950 px-5 py-4 flex items-center justify-center gap-2 font-bold shadow-xl disabled:opacity-60"
              >
                {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <ChefHat className="w-5 h-5" />}
                {sending ? "Enviando…" : `Enviar pedido · ${formatBRL(totalCents)}`}
              </button>
            )}
          </div>
        </div>
      )}

      {view === "cart" && itemCount === 0 && (
        <div className="max-w-xl mx-auto px-5">
          <button
            onClick={() => setView("menu")}
            className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700"
          >
            <X className="w-4 h-4" /> Voltar ao cardápio
          </button>
        </div>
      )}
    </main>
  );
}
