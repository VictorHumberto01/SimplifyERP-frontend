"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="ml-2 p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5" title="Imprimir">
      <Printer className="w-4 h-4" />
    </button>
  );
}
