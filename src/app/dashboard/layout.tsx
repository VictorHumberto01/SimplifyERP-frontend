import Link from "next/link";
import { Building2, LayoutGrid, Monitor, Puzzle, UserCircle, UserPlus, UsersRound } from "lucide-react";
import { ModuleIcon } from "@/components/module-icon";
import { MODULE_HOME, MODULES } from "@/lib/modules";
import { getCurrentAccount, getModules, getSessionToken, isStaff } from "@/lib/server-session";
import { LogoutButton } from "./logout-button";
import { NavLink } from "./nav-link";

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super admin · Simplify",
  consultant: "Consultor · Simplify",
  owner: "Admin do restaurante",
  operator: "Operador",
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="px-3 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">{children}</p>;
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);
  const staff = isStaff(account);
  const isOwner = account?.role === "owner";

  // Para operadores, `accessible` já vem limitado aos módulos da estação deles.
  const modules = staff ? [] : await getModules(token);

  return (
    <div className="min-h-screen flex bg-stone-950 text-paper">
      <aside className="w-64 shrink-0 border-r border-white/10 flex flex-col p-6 print:hidden">
        <Link href="/" className="inline-flex items-center gap-1 mb-8">
          <span className="font-sans font-bold text-lg text-paper">Simplify</span>
          <span className="font-display italic font-medium text-lg text-amber-400">ERP</span>
        </Link>

        <nav className="flex-1 space-y-1 text-sm">
          <NavLink href="/dashboard" exact>
            <LayoutGrid className="w-4 h-4" />
            Visão geral
          </NavLink>

          {staff && (
            <>
              <SectionLabel>Simplify</SectionLabel>
              <NavLink href="/dashboard/clientes">
                <Building2 className="w-4 h-4" />
                Clientes
              </NavLink>
              <NavLink href="/dashboard/tenants/novo">
                <UserPlus className="w-4 h-4" />
                Novo cliente
              </NavLink>
              {account?.role === "super_admin" && (
                <NavLink href="/dashboard/consultores">
                  <UsersRound className="w-4 h-4" />
                  Consultores
                </NavLink>
              )}
            </>
          )}

          {modules.some((m) => m.accessible) && <SectionLabel>Módulos</SectionLabel>}
          {modules
            .filter((m) => m.accessible)
            .map(({ module }) => {
              const href = MODULE_HOME[module];
              return href ? (
                <NavLink key={module} href={href}>
                  <ModuleIcon module={module} className="w-4 h-4" />
                  {MODULES[module].name}
                </NavLink>
              ) : (
                <span
                  key={module}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-stone-600 cursor-default"
                  title="Módulo ativo — telas chegam em breve"
                >
                  <ModuleIcon module={module} className="w-4 h-4" />
                  {MODULES[module].name}
                  <span className="ml-auto text-[10px] uppercase tracking-wider">em breve</span>
                </span>
              );
            })}

          <SectionLabel>Configurações</SectionLabel>
          {isOwner && (
            <>
              <NavLink href="/dashboard/estacoes">
                <Monitor className="w-4 h-4" />
                Estações e operadores
              </NavLink>
              <NavLink href="/dashboard/modulos">
                <Puzzle className="w-4 h-4" />
                Módulos
              </NavLink>
            </>
          )}
          <NavLink href="/dashboard/conta">
            <UserCircle className="w-4 h-4" />
            Minha conta
          </NavLink>
        </nav>

        {account && (
          <div className="mb-3 px-3 text-xs truncate" title={account.email}>
            <p className="text-stone-300 truncate">{account.name}</p>
            <p className="text-stone-500">{ROLE_LABELS[account.role] ?? account.role}</p>
          </div>
        )}
        <LogoutButton />
      </aside>

      <main className="flex-1 min-w-0 p-8 print:p-0">{children}</main>
    </div>
  );
}
