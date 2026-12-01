export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  priceCents: number;
  available: boolean;
  position: number;
}

export interface Menu {
  id: string;
  published: boolean;
  publishedAt: string | null;
  items: MenuItem[];
}

export interface DiningTable {
  id: string;
  label: string;
  qrCodeToken: string;
}

export type OrderStatus = "PENDING" | "PREPARING" | "READY" | "DELIVERED" | "CANCELED";

export interface OrderLine {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  notes: string | null;
}

export interface KitchenOrder {
  id: string;
  number: number;
  status: OrderStatus;
  tableLabel: string;
  customerName: string | null;
  notes: string | null;
  totalCents: number;
  items: OrderLine[];
  createdAt: string;
  preparingAt: string | null;
  readyAt: string | null;
}

export interface KitchenSettings {
  warningAfterMinutes: number;
  lateAfterMinutes: number;
}

export interface TeamMember {
  id: string;
  name: string;
  /** null para operadores (entram por PIN, sem e-mail). */
  email: string | null;
  role: string;
  hasPin: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface Operator extends TeamMember {
  workstationIds: string[];
}

export interface Workstation {
  id: string;
  name: string;
  modules: import("./modules").ModuleKey[];
  operatorIds: string[];
  paired: boolean;
  pairedAt: string | null;
  lastSeenAt: string | null;
  /** Há um código de pareamento gerado e ainda não usado. */
  pairingCodeExpiresAt: string | null;
}

export interface TenantSummary {
  id: string;
  name: string;
  createdAt: string;
  owner: { id: string; name: string; email: string };
  modules: { module: import("./modules").ModuleKey; allowed: boolean; enabled: boolean }[];
}

/** Agrupa itens por categoria preservando a ordem do cardápio. */
export function groupByCategory<T extends { category: string | null }>(items: T[], fallback = "Outros") {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = item.category ?? fallback;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()].map(([category, groupItems]) => ({ category, items: groupItems }));
}
