"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Delete, Loader2 } from "lucide-react";
import type { TerminalStation } from "./terminal-shell";
import { useClock } from "./use-clock";

const MAX_PIN = 8;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** Tela de bloqueio da estação: o operador só digita o PIN (como o passcode do Square/Toast). */
export function PinScreen({ station }: { station: TerminalStation }) {
  const router = useRouter();
  const clock = useClock();
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(
    async (value: string) => {
      if (value.length < 4 || loading) return;
      setLoading(true);
      setError(null);
      const response = await fetch("/api/terminal/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: value }),
      });
      if (response.ok) {
        router.refresh();
        return;
      }
      const data = await response.json().catch(() => null);
      if (response.status === 401 && data?.message?.includes("pareado")) {
        router.refresh();
        return;
      }
      setError(data?.message ?? "Não foi possível entrar.");
      setPin("");
      setLoading(false);
    },
    [loading, router],
  );

  const press = useCallback(
    (key: string) => {
      setError(null);
      setPin((current) => (current.length >= MAX_PIN ? current : current + key));
    },
    [],
  );

  // Teclado físico também funciona (caixa com teclado numérico).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((current) => current.slice(0, -1));
      else if (e.key === "Enter") submit(pin);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pin, press, submit]);

  const keyClass =
    "h-16 rounded-2xl bg-white/[0.06] hover:bg-white/10 active:bg-white/15 text-2xl font-semibold text-paper transition-colors disabled:opacity-40";

  return (
    <main className="min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-8 py-5 text-sm text-stone-400">
        <span>{station.establishmentName}</span>
        <span className="font-mono tabular-nums">{clock}</span>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-xs text-center">
          <p className="text-xs uppercase tracking-[0.25em] text-amber-400 mb-2">Estação</p>
          <h1 className="font-display text-4xl mb-8">{station.name}</h1>
          <p className="text-sm text-stone-400 mb-4">Digite seu PIN para começar</p>

          <div className="flex justify-center gap-3 h-6 mb-3" aria-label={`${pin.length} dígitos digitados`}>
            {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
              <span
                key={i}
                className={`w-3.5 h-3.5 rounded-full transition-colors ${i < pin.length ? "bg-amber-400" : "bg-white/15"}`}
              />
            ))}
          </div>
          <p role="alert" className="text-sm text-red-400 h-5 mb-4">
            {error}
          </p>

          <div className="grid grid-cols-3 gap-3">
            {KEYS.map((key) => (
              <button key={key} onClick={() => press(key)} disabled={loading} className={keyClass}>
                {key}
              </button>
            ))}
            <button
              onClick={() => setPin((current) => current.slice(0, -1))}
              disabled={loading || !pin}
              className={`${keyClass} flex items-center justify-center`}
              aria-label="Apagar"
            >
              <Delete className="w-6 h-6" />
            </button>
            <button onClick={() => press("0")} disabled={loading} className={keyClass}>
              0
            </button>
            <button
              onClick={() => submit(pin)}
              disabled={loading || pin.length < 4}
              className="h-16 rounded-2xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold disabled:opacity-40 flex items-center justify-center"
            >
              {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : "Entrar"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
