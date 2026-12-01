"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children, exact = false }: { href: string; children: React.ReactNode; exact?: boolean }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${
        active ? "bg-white/10 text-paper" : "text-stone-300 hover:text-paper hover:bg-white/5"
      }`}
    >
      {children}
    </Link>
  );
}
