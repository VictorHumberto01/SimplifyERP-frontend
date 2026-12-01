export type ModuleKey = "DIGITAL_MENU" | "POS" | "INVENTORY" | "FINANCE" | "FISCAL_REPORTS";

export interface ModuleStatus {
  module: ModuleKey;
  /** Liberado pela Simplify (consultor) para o cliente. */
  allowed: boolean;
  /** Ligado pelo dono do negócio. */
  enabled: boolean;
  /** Funcionando: liberado e ligado. */
  active: boolean;
  /** O que a conta logada pode usar (operador: só os da estação dele). */
  accessible: boolean;
}

export const MODULES: Record<ModuleKey, { name: string; description: string }> = {
  DIGITAL_MENU: { name: "Cardápio Digital", description: "Cardápio por QR Code e pedidos direto da mesa." },
  POS: { name: "PDV", description: "Frente de caixa, controle de caixa e faturamento do dia." },
  INVENTORY: { name: "Estoque", description: "Produtos, compras com custo médio, inventário e relatórios." },
  FINANCE: { name: "Gestão Financeira", description: "Contas a pagar/receber, fluxo de caixa." },
  FISCAL_REPORTS: { name: "Fiscal e Relatórios", description: "Emissão de notas fiscais e relatórios." },
};

export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];

/** Área de cada módulo no painel. Módulos sem entrada ainda não têm telas. */
export const MODULE_HOME: Partial<Record<ModuleKey, string>> = {
  DIGITAL_MENU: "/dashboard/cardapio-digital",
  POS: "/dashboard/pdv",
  INVENTORY: "/dashboard/estoque",
};
