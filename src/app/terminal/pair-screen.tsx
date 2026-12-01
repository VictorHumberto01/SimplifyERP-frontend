"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Monitor } from "lucide-react";

function formatCode(input: string) {
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

/** Primeiro uso do computador: o admin gera o código em "Estações e operadores" e alguém digita aqui. */
export function PairScreen({ disconnected = false }: { disconnected?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const response = await fetch("/api/terminal/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (response.ok) {
      router.refresh();
      return;
    }
    const data = await response.json().catch(() => null);
    setError(data?.message ?? "Não foi possível parear este computador.");
    setLoading(false);
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md text-center">
        <div className="w-14 h-14 mx-auto mb-6 rounded-2xl bg-amber-500/10 text-amber-300 flex items-center justify-center">
          <Monitor className="w-7 h-7" />
        </div>
        <h1 className="font-display text-3xl mb-3">Configurar estação de trabalho</h1>
        <p className="text-sm text-stone-400 mb-8">
          {disconnected
            ? "Este computador foi desconectado da estação. Peça ao admin do restaurante um novo código de pareamento."
            : "Digite o código de pareamento gerado pelo admin do restaurante em Estações e operadores."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(formatCode(e.target.value))}
            placeholder="XXXX-XXXX"
            aria-label="Código de pareamento"
            className="w-full rounded-2xl bg-stone-900 border border-white/10 px-4 py-5 text-center font-mono text-3xl tracking-[0.3em] text-paper placeholder-stone-700 focus:outline-none focus:border-amber-500 select-text"
          />
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={loading || code.replace("-", "").length < 8}
            className="w-full rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-bold py-4 flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-5 h-5 animate-spin" />}
            Parear computador
          </button>
        </form>
      </div>
    </main>
  );
}
