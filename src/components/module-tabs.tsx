"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface ModuleTab {
  href: string;
  label: string;
  /** Marca ativa só na rota exata (usado na aba "Visão geral" do módulo). */
  exact?: boolean;
}

/** Abas de navegação dentro da área de um módulo (cabeçalho do módulo). */
export function ModuleTabs({ tabs, ariaLabel }: { tabs: ModuleTab[]; ariaLabel: string }) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-white/10 print:hidden" aria-label={ariaLabel}>
      {tabs.map((tab) => {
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
