import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Estação de trabalho · SimplifyERP",
  robots: { index: false, follow: false },
};

/** Modo terminal: tela cheia, sem menu do painel — o computador só serve à estação. */
export default function TerminalLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-stone-950 text-paper select-none">{children}</div>;
}
