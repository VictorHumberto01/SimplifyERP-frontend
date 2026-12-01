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

// ---------------------------------------------------------------------------
// PDV
// ---------------------------------------------------------------------------

export type PaymentMethod = "CASH" | "CREDIT_CARD" | "DEBIT_CARD" | "PIX" | "VOUCHER" | "OTHER";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Dinheiro",
  CREDIT_CARD: "Crédito",
  DEBIT_CARD: "Débito",
  PIX: "Pix",
  VOUCHER: "Vale-refeição",
  OTHER: "Outro",
};

export interface PosTabItem {
  id: string;
  menuItemId: string | null;
  name: string;
  unitPriceCents: number;
  quantity: number;
  subtotalCents: number;
  notes: string | null;
  source: "MANUAL" | "DIGITAL_MENU";
  orderNumber: number | null;
}

export interface PosPayment {
  id: string;
  method: PaymentMethod;
  amountCents: number;
  receivedCents: number | null;
  changeCents: number;
  createdAt: string;
}

export interface PosTab {
  id: string;
  number: number;
  label: string;
  tableId: string | null;
  /** Terminal dono da venda; null = compartilhada (ex.: venda da mesa ainda não recebida). */
  workstationId: string | null;
  status: "OPEN" | "CLOSED" | "CANCELED";
  fromDigitalMenu: boolean;
  items: PosTabItem[];
  discount: { type: "PERCENT" | "AMOUNT"; value: number } | null;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  paidCents: number;
  remainingCents: number;
  payments: PosPayment[];
  openedAt: string;
  closedAt: string | null;
}

/** Item vendável: produto do Estoque ou item do Cardápio Digital (conforme os módulos ativos). */
export interface PosCatalogItem {
  source: "INVENTORY" | "MENU";
  id: string;
  name: string;
  category: string | null;
  priceCents: number;
  sku: string | null;
  barcode: string | null;
  unit: string | null;
  stockQuantity: number | null;
}

export interface PosCatalog {
  sources: { inventory: boolean; menu: boolean };
  items: PosCatalogItem[];
}

// ---------------------------------------------------------------------------
// Estoque
// ---------------------------------------------------------------------------

export const PRODUCT_UNITS = ["UN", "KG", "G", "L", "ML", "CX", "PCT", "DZ", "M"] as const;

export interface Product {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  category: string | null;
  unit: (typeof PRODUCT_UNITS)[number];
  priceCents: number;
  costCents: number | null;
  trackStock: boolean;
  stockQuantity: number;
  minStock: number;
  lowStock: boolean;
  active: boolean;
}

export interface PosSummary {
  businessDate: string;
  closedCount: number;
  openCount: number;
  canceledCount: number;
  totalCents: number;
  discountCents: number;
  averageTicketCents: number;
  changeCents: number;
  byMethod: Record<PaymentMethod, number>;
  /** Fechamento por caixa (no terminal, só o próprio). */
  byWorkstation: { workstationId: string | null; name: string; closedCount: number; totalCents: number }[];
  /** Terminal da sessão (null no painel). */
  workstationId: string | null;
  closedTabs: PosTab[];
}
