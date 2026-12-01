"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlarmClock,
  ArrowLeft,
  Bell,
  BellOff,
  ChefHat,
  CheckCheck,
  Flame,
  Maximize2,
  Minimize2,
  Settings2,
  Volume2,
  X,
} from "lucide-react";
import { Button, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import type { KitchenOrder, KitchenSettings, OrderStatus } from "@/lib/types";
import { KitchenSounds } from "./kitchen-sounds";

export interface BoardResponse {
  orders: KitchenOrder[];
  settings: KitchenSettings;
  serverTime: string;
}

type TimeLevel = "ok" | "warning" | "late";
type Connection = "live" | "connecting" | "offline";

const MUTE_STORAGE_KEY = "simplifyerp:kitchen:muted";
const POLL_LIVE_MS = 30_000; // rede de segurança mesmo com SSE conectado
const POLL_OFFLINE_MS = 5_000;
const NEW_HIGHLIGHT_MS = 10_000;
const MUTE_EVENT = "simplifyerp:kitchen-mute";

// Preferência de mute é do aparelho (cada tela de cozinha decide a sua) e
// sincroniza entre abas pelo evento "storage".
function subscribeMuted(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(MUTE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(MUTE_EVENT, onChange);
  };
}

function useMutedPreference(): [boolean, (muted: boolean) => void] {
  const muted = useSyncExternalStore(
    subscribeMuted,
    () => window.localStorage.getItem(MUTE_STORAGE_KEY) === "1",
    () => false,
  );
  const setMuted = useCallback((next: boolean) => {
    window.localStorage.setItem(MUTE_STORAGE_KEY, next ? "1" : "0");
    window.dispatchEvent(new Event(MUTE_EVENT));
  }, []);
  return [muted, setMuted];
}

const COLUMNS: { status: OrderStatus; title: string; empty: string }[] = [
  { status: "PENDING", title: "Novos", empty: "Nenhum pedido esperando." },
  { status: "PREPARING", title: "Em preparo", empty: "Nada no fogo agora." },
  { status: "READY", title: "Prontos", empty: "Nenhum pedido aguardando entrega." },
];

/** Transições permitidas — espelha o domínio do backend (Order.changeStatus). */
const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["PREPARING", "CANCELED"],
  PREPARING: ["READY", "PENDING", "CANCELED"],
  READY: ["DELIVERED", "PREPARING", "CANCELED"],
  DELIVERED: [],
  CANCELED: [],
};

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mmss = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return hours > 0 ? `${hours}h${mmss}` : mmss;
}

function timeLevel(order: KitchenOrder, nowMs: number, settings: KitchenSettings): TimeLevel {
  // Prontos não atrasam mais na cozinha — o relógio deles é o de "esperando garçom".
  if (order.status === "READY") return "ok";
  const minutes = (nowMs - new Date(order.createdAt).getTime()) / 60_000;
  if (minutes >= settings.lateAfterMinutes) return "late";
  if (minutes >= settings.warningAfterMinutes) return "warning";
  return "ok";
}

const LEVEL_STYLES: Record<TimeLevel, { card: string; timer: string }> = {
  ok: { card: "border-white/10", timer: "text-stone-300" },
  warning: { card: "border-amber-400/70 bg-amber-500/[0.06]", timer: "text-amber-300" },
  late: { card: "border-red-500/80 bg-red-500/[0.08] animate-late-pulse", timer: "text-red-400" },
};

function OrderCard({
  order,
  nowMs,
  settings,
  isNew,
  busy,
  onMove,
  onDragStart,
}: {
  order: KitchenOrder;
  nowMs: number;
  settings: KitchenSettings;
  isNew: boolean;
  busy: boolean;
  onMove: (order: KitchenOrder, status: OrderStatus) => void;
  onDragStart: (order: KitchenOrder) => void;
}) {
  const level = timeLevel(order, nowMs, settings);
  const elapsed = nowMs - new Date(order.createdAt).getTime();
  const readyFor = order.readyAt ? nowMs - new Date(order.readyAt).getTime() : 0;
  const styles = LEVEL_STYLES[level];

  return (
    <article
      draggable={!busy}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", order.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart(order);
      }}
      className={`rounded-xl border-2 bg-stone-900 p-4 cursor-grab active:cursor-grabbing transition-opacity ${styles.card} ${
        isNew ? "ring-2 ring-emerald-400/70 animate-order-arrive" : ""
      } ${busy ? "opacity-60" : ""}`}
    >
      <header className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-2xl leading-none">#{order.number}</span>
            {isNew && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/15 rounded px-1.5 py-0.5">
                Novo
              </span>
            )}
          </div>
          <p className="mt-1 text-sm font-semibold text-amber-200">{order.tableLabel}</p>
          {order.customerName && <p className="text-xs text-stone-400">{order.customerName}</p>}
        </div>
        <div className="text-right">
          <p className={`font-mono text-xl font-semibold tabular-nums ${styles.timer}`}>{formatElapsed(elapsed)}</p>
          {level === "late" && (
            <p className="text-[10px] font-bold uppercase tracking-wider text-red-400 flex items-center gap-1 justify-end">
              <Flame className="w-3 h-3" /> Atrasado
            </p>
          )}
          {level === "warning" && (
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1 justify-end">
              <AlarmClock className="w-3 h-3" /> Atenção
            </p>
          )}
          {order.status === "READY" && (
            <p className="text-[11px] text-emerald-300">pronto há {formatElapsed(readyFor)}</p>
          )}
        </div>
      </header>

      <ul className="space-y-1.5 mb-3">
        {order.items.map((item) => (
          <li key={item.id} className="text-[15px] leading-snug">
            <span className="font-bold text-paper tabular-nums">{item.quantity}×</span>{" "}
            <span className="text-stone-100">{item.name}</span>
            {item.notes && <p className="ml-6 text-sm italic text-amber-300">↳ {item.notes}</p>}
          </li>
        ))}
      </ul>

      {order.notes && (
        <p className="mb-3 rounded-lg bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-sm text-amber-100">
          <span className="font-semibold">Obs.:</span> {order.notes}
        </p>
      )}

      <footer className="flex items-center gap-2">
        {order.status === "PENDING" && (
          <Button className="flex-1" disabled={busy} onClick={() => onMove(order, "PREPARING")}>
            <ChefHat className="w-4 h-4" />
            Iniciar preparo
          </Button>
        )}
        {order.status === "PREPARING" && (
          <>
            <button
              disabled={busy}
              onClick={() => onMove(order, "PENDING")}
              title="Voltar para Novos"
              className="p-2.5 rounded-xl text-stone-400 hover:text-paper hover:bg-white/5"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <Button className="flex-1 !bg-emerald-500 hover:!bg-emerald-400" disabled={busy} onClick={() => onMove(order, "READY")}>
              <Bell className="w-4 h-4" />
              Pronto
            </Button>
          </>
        )}
        {order.status === "READY" && (
          <>
            <button
              disabled={busy}
              onClick={() => onMove(order, "PREPARING")}
              title="Voltar para Em preparo"
              className="p-2.5 rounded-xl text-stone-400 hover:text-paper hover:bg-white/5"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => onMove(order, "DELIVERED")}>
              <CheckCheck className="w-4 h-4" />
              Entregue
            </Button>
          </>
        )}
        <button
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Cancelar o pedido #${order.number} (${order.tableLabel})?`)) onMove(order, "CANCELED");
          }}
          title="Cancelar pedido"
          className="p-2.5 rounded-xl text-stone-500 hover:text-red-300 hover:bg-red-500/10"
        >
          <X className="w-4 h-4" />
        </button>
      </footer>
    </article>
  );
}

function SettingsDialog({
  settings,
  canConfigure,
  sounds,
  onClose,
  onSaved,
}: {
  settings: KitchenSettings;
  canConfigure: boolean;
  sounds: KitchenSounds;
  onClose: () => void;
  onSaved: (settings: KitchenSettings) => void;
}) {
  const [warning, setWarning] = useState(String(settings.warningAfterMinutes));
  const [late, setLate] = useState(String(settings.lateAfterMinutes));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const warningAfterMinutes = Number(warning);
    const lateAfterMinutes = Number(late);
    if (!(warningAfterMinutes < lateAfterMinutes)) {
      setError("O tempo de atenção precisa ser menor que o de atraso.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { settings: saved } = await appFetch<{ settings: KitchenSettings }>("kitchen/settings", {
        method: "PUT",
        body: { warningAfterMinutes, lateAfterMinutes },
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
      setSaving(false);
    }
  }

  async function test(kind: "newOrder" | "warning" | "late") {
    await sounds.unlock();
    sounds[kind]();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kitchen-settings-title"
        className="w-full max-w-md rounded-2xl bg-stone-900 border border-white/10 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 id="kitchen-settings-title" className="font-display text-xl">
            Alertas de tempo
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-stone-400 hover:text-paper" aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <p className="text-sm text-stone-400">
            Contados a partir da chegada do pedido. Ao passar de cada limite o card muda de cor e um alerta sonoro toca
            uma vez.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                <span className="text-amber-300">●</span> Atenção após
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={240}
                  required
                  disabled={!canConfigure}
                  value={warning}
                  onChange={(e) => setWarning(e.target.value)}
                  className={inputClass}
                />
                <span className="text-sm text-stone-400">min</span>
              </div>
            </div>
            <div>
              <label className={labelClass}>
                <span className="text-red-400">●</span> Atraso após
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={240}
                  required
                  disabled={!canConfigure}
                  value={late}
                  onChange={(e) => setLate(e.target.value)}
                  className={inputClass}
                />
                <span className="text-sm text-stone-400">min</span>
              </div>
            </div>
          </div>
          {!canConfigure && <p className="text-xs text-stone-500">Só o dono do estabelecimento altera esses tempos.</p>}

          <div>
            <p className={labelClass}>Testar sons</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => test("newOrder")}>
                <Volume2 className="w-4 h-4" /> Pedido novo
              </Button>
              <Button type="button" variant="secondary" onClick={() => test("warning")}>
                Atenção
              </Button>
              <Button type="button" variant="secondary" onClick={() => test("late")}>
                Atraso
              </Button>
            </div>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Fechar
            </Button>
            {canConfigure && (
              <Button type="submit" loading={saving}>
                Salvar
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export function KitchenBoard({
  initialBoard,
  canConfigure,
  apiBase = "/api/app",
  showHeader = true,
}: {
  initialBoard: BoardResponse;
  canConfigure: boolean;
  /** Proxy usado: painel ("/api/app") ou computador da estação ("/api/terminal/app"). */
  apiBase?: string;
  /** No terminal o título fica na barra da estação. */
  showHeader?: boolean;
}) {
  const [orders, setOrders] = useState(initialBoard.orders);
  const [settings, setSettings] = useState(initialBoard.settings);
  const [clockOffset, setClockOffset] = useState(() => new Date(initialBoard.serverTime).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [connection, setConnection] = useState<Connection>("connecting");
  const [muted, setMuted] = useMutedPreference();
  const [audioBlocked, setAudioBlocked] = useState(true);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState<KitchenOrder | null>(null);
  const [dropTarget, setDropTarget] = useState<OrderStatus | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutedRef = useRef(false);
  const knownIdsRef = useRef(new Set(initialBoard.orders.map((o) => o.id)));
  const alertedRef = useRef<{ warning: Set<string>; late: Set<string> } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const [sounds] = useState(() => new KitchenSounds());
  const nowMs = now + clockOffset;

  const play = useCallback(
    (kind: "newOrder" | "warning" | "late") => {
      if (mutedRef.current) return;
      sounds[kind]();
    },
    [sounds],
  );

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  function toggleMute() {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    if (!next) sounds.unlock().then((ok) => setAudioBlocked(!ok));
  }

  // Destrava o áudio no primeiro clique/toque em qualquer lugar da página.
  useEffect(() => {
    const unlock = () => sounds.unlock().then((ok) => setAudioBlocked(!ok));
    unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [sounds]);

  // Relógio dos cards.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const applyBoard = useCallback(
    (board: BoardResponse) => {
      const arrived = board.orders.filter((o) => o.status === "PENDING" && !knownIdsRef.current.has(o.id));
      board.orders.forEach((o) => knownIdsRef.current.add(o.id));

      setOrders(board.orders);
      setSettings(board.settings);
      setClockOffset(new Date(board.serverTime).getTime() - Date.now());

      if (arrived.length > 0) {
        play("newOrder");
        setNewIds((current) => new Set([...current, ...arrived.map((o) => o.id)]));
        window.setTimeout(() => {
          setNewIds((current) => {
            const next = new Set(current);
            arrived.forEach((o) => next.delete(o.id));
            return next;
          });
        }, NEW_HIGHLIGHT_MS);
      }
    },
    [play],
  );

  const refreshTimer = useRef<number | null>(null);
  const refresh = useCallback(() => {
    // Agrupa avisos em rajada (ex. vários pedidos juntos) numa recarga só.
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(async () => {
      try {
        applyBoard(await appFetch<BoardResponse>("kitchen/board", { base: apiBase }));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Falha ao atualizar o painel.");
      }
    }, 150);
  }, [applyBoard, apiBase]);

  // Tempo real via SSE (EventSource reconecta sozinho se cair).
  useEffect(() => {
    const source = new EventSource(`${apiBase}/kitchen/stream`);
    source.addEventListener("ready", () => {
      setConnection("live");
      refresh(); // pode ter chegado pedido enquanto estava desconectado
    });
    source.addEventListener("kitchen", () => refresh());
    source.onerror = () => setConnection(source.readyState === EventSource.CLOSED ? "offline" : "connecting");
    return () => source.close();
  }, [refresh, apiBase]);

  // Polling de segurança: mais frequente quando o SSE não está conectado.
  useEffect(() => {
    const interval = window.setInterval(refresh, connection === "live" ? POLL_LIVE_MS : POLL_OFFLINE_MS);
    return () => window.clearInterval(interval);
  }, [connection, refresh]);

  // Alertas de tempo: tocam uma vez quando o pedido cruza cada limite.
  useEffect(() => {
    const active = orders.filter((o) => o.status === "PENDING" || o.status === "PREPARING");

    if (!alertedRef.current) {
      // Primeira carga: o que já estava atrasado não dispara alarme ao abrir a tela.
      alertedRef.current = { warning: new Set(), late: new Set() };
      for (const order of active) {
        const level = timeLevel(order, nowMs, settings);
        if (level !== "ok") alertedRef.current.warning.add(order.id);
        if (level === "late") alertedRef.current.late.add(order.id);
      }
      return;
    }

    let newlyLate = false;
    let newlyWarning = false;
    for (const order of active) {
      const level = timeLevel(order, nowMs, settings);
      if (level === "late" && !alertedRef.current.late.has(order.id)) {
        alertedRef.current.late.add(order.id);
        alertedRef.current.warning.add(order.id);
        newlyLate = true;
      } else if (level === "warning" && !alertedRef.current.warning.has(order.id)) {
        alertedRef.current.warning.add(order.id);
        newlyWarning = true;
      }
    }
    if (newlyLate) play("late");
    else if (newlyWarning) play("warning");
  }, [orders, nowMs, settings, play]);

  // Contador de pedidos novos no título da aba.
  const pendingCount = orders.filter((o) => o.status === "PENDING").length;
  // Reaplica a cada segundo: o Next redefine o título pelos metadados ao terminar a navegação.
  useEffect(() => {
    const title = pendingCount > 0 ? `(${pendingCount}) Pedidos · SimplifyERP` : "Pedidos · SimplifyERP";
    if (document.title !== title) document.title = title;
  }, [pendingCount, now]);
  useEffect(
    () => () => {
      document.title = "SimplifyERP";
    },
    [],
  );

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else boardRef.current?.requestFullscreen().catch(() => undefined);
  }

  async function move(order: KitchenOrder, status: OrderStatus) {
    if (!ALLOWED[order.status].includes(status)) return;
    setError(null);
    setBusyIds((current) => new Set(current).add(order.id));

    // Otimista: a cozinha não pode esperar a rede para ver o card mudar de coluna.
    const previous = orders;
    setOrders((current) =>
      status === "DELIVERED" || status === "CANCELED"
        ? current.filter((o) => o.id !== order.id)
        : current.map((o) =>
            o.id === order.id ? { ...o, status, readyAt: status === "READY" ? new Date(nowMs).toISOString() : o.readyAt } : o,
          ),
    );

    try {
      await appFetch(`kitchen/orders/${order.id}/status`, { method: "PATCH", body: { status }, base: apiBase });
      refresh();
    } catch (err) {
      setOrders(previous);
      setError(err instanceof Error ? err.message : "Não foi possível mover o pedido.");
    } finally {
      setBusyIds((current) => {
        const next = new Set(current);
        next.delete(order.id);
        return next;
      });
    }
  }

  const byStatus = (status: OrderStatus) =>
    orders
      .filter((o) => o.status === status)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const lateCount = orders.filter((o) => timeLevel(o, nowMs, settings) === "late").length;

  const connectionBadge = {
    live: { dot: "bg-emerald-400", text: "Ao vivo" },
    connecting: { dot: "bg-amber-400 animate-pulse", text: "Reconectando…" },
    offline: { dot: "bg-red-500", text: "Sem conexão em tempo real" },
  }[connection];

  return (
    <div ref={boardRef} className={`flex flex-col ${fullscreen ? "bg-stone-950 p-6 h-screen" : "min-h-[calc(100vh-13rem)]"}`}>
      <header className="flex flex-wrap items-center gap-3 mb-5">
        <div className="mr-auto">
          {showHeader && <h1 className="font-display text-3xl">Pedidos</h1>}
          <p className="text-xs text-stone-400 mt-1 flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${connectionBadge.dot}`} />
              {connectionBadge.text}
            </span>
            <span>
              <span className="text-amber-300">●</span> atenção {settings.warningAfterMinutes} min ·{" "}
              <span className="text-red-400">●</span> atraso {settings.lateAfterMinutes} min
            </span>
            {lateCount > 0 && (
              <span className="font-semibold text-red-400">
                {lateCount} {lateCount === 1 ? "pedido atrasado" : "pedidos atrasados"}
              </span>
            )}
          </p>
        </div>

        <button
          onClick={toggleMute}
          aria-pressed={muted}
          title={muted ? "Ativar som" : "Silenciar"}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
            muted ? "bg-red-500/15 text-red-300 hover:bg-red-500/25" : "bg-white/10 text-paper hover:bg-white/15"
          }`}
        >
          {muted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          {muted ? "Som desligado" : "Som ligado"}
        </button>
        <button
          onClick={() => setShowSettings(true)}
          title="Alertas de tempo"
          className="p-2.5 rounded-xl bg-white/10 text-paper hover:bg-white/15"
        >
          <Settings2 className="w-4 h-4" />
        </button>
        <button
          onClick={toggleFullscreen}
          title={fullscreen ? "Sair da tela cheia" : "Tela cheia"}
          className="p-2.5 rounded-xl bg-white/10 text-paper hover:bg-white/15"
        >
          {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </header>

      {!muted && audioBlocked && (
        <button
          onClick={() => sounds.unlock().then((ok) => setAudioBlocked(!ok))}
          className="mb-4 w-full rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 flex items-center gap-2 hover:bg-amber-500/15"
        >
          <Volume2 className="w-4 h-4" />
          O navegador bloqueou o som até você interagir com a página. Toque aqui para ativar os alertas sonoros.
        </button>
      )}

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-3 gap-4">
        {COLUMNS.map((column) => {
          const columnOrders = byStatus(column.status);
          const canDrop = dragging ? ALLOWED[dragging.status].includes(column.status) : false;
          return (
            <section
              key={column.status}
              onDragOver={(e) => {
                if (!canDrop) return;
                e.preventDefault();
                setDropTarget(column.status);
              }}
              onDragLeave={() => setDropTarget((current) => (current === column.status ? null : current))}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging && canDrop) move(dragging, column.status);
                setDragging(null);
                setDropTarget(null);
              }}
              className={`flex flex-col min-h-0 rounded-2xl border p-3 transition-colors ${
                dropTarget === column.status
                  ? "border-amber-400/60 bg-amber-500/5"
                  : dragging && canDrop
                    ? "border-white/20 bg-white/[0.03]"
                    : "border-white/5 bg-white/[0.02]"
              }`}
            >
              <h2 className="flex items-center justify-between px-1 pb-3 text-sm font-semibold uppercase tracking-wider text-stone-300">
                {column.title}
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs tabular-nums text-paper">
                  {columnOrders.length}
                </span>
              </h2>
              <div className="flex-1 overflow-y-auto space-y-3 pr-1" onDragEnd={() => setDragging(null)}>
                {columnOrders.length === 0 ? (
                  <p className="px-1 py-8 text-center text-sm text-stone-500">{column.empty}</p>
                ) : (
                  columnOrders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      nowMs={nowMs}
                      settings={settings}
                      isNew={newIds.has(order.id)}
                      busy={busyIds.has(order.id)}
                      onMove={move}
                      onDragStart={setDragging}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {showSettings && (
        <SettingsDialog
          settings={settings}
          canConfigure={canConfigure}
          sounds={sounds}
          onClose={() => setShowSettings(false)}
          onSaved={(saved) => {
            setSettings(saved);
            setShowSettings(false);
          }}
        />
      )}
    </div>
  );
}
