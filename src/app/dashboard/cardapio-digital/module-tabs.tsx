"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const BASE = "/dashboard/cardapio-digital";

const TABS = [
  { href: BASE, label: "Visão geral", exact: true },
  { href: `${BASE}/pedidos`, label: "Pedidos" },
  { href: `${BASE}/cardapio`, label: "Cardápio" },
  { href: `${BASE}/mesas`, label: "Mesas e QR Codes" },
];

export function ModuleTabs() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-white/10 print:hidden" aria-label="Seções do Cardápio Digital">
      {TABS.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap px-4 py-2.5 text-sm border-b-2 -mb-px transition-colors ${
              active ? "border-amber-400 text-paper font-semibold" : "border-transparent text-stone-400 hover:text-paper"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
