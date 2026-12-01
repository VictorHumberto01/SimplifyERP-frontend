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
  brand: string | null;
  supplierId: string | null;
  unit: (typeof PRODUCT_UNITS)[number];
  priceCents: number;
  /** Custo médio ponderado (atualizado a cada compra lançada). */
  costCents: number | null;
  lastPurchaseCostCents: number | null;
  marginPercent: number | null;
  trackStock: boolean;
  stockQuantity: number;
  minStock: number;
  /** Estoque ideal: base da sugestão de compra. */
  maxStock: number | null;
  lowStock: boolean;
  active: boolean;
}

export type StockMovementType =
  | "IN"
  | "PURCHASE"
  | "ADJUSTMENT"
  | "INVENTORY_COUNT"
  | "LOSS"
  | "INTERNAL_USE"
  | "SALE"
  | "SALE_REVERSAL";

export const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  IN: "Entrada manual",
  PURCHASE: "Compra",
  ADJUSTMENT: "Acerto",
  INVENTORY_COUNT: "Inventário",
  LOSS: "Perda / avaria",
  INTERNAL_USE: "Consumo interno",
  SALE: "Venda",
  SALE_REVERSAL: "Estorno de venda",
};

export interface StockMovement {
  id: string;
  productId?: string;
  type: StockMovementType;
  quantity: number;
  balanceAfter: number;
  unitCostCents: number | null;
  unitPriceCents: number | null;
  reason: string | null;
  referenceId: string | null;
  createdAt: string;
}

export type ProductNames = Record<string, { name: string; unit: string; stockQuantity: number }>;

export interface Supplier {
  id: string;
  name: string;
  document: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  active: boolean;
}

export type PurchaseStatus = "DRAFT" | "POSTED" | "CANCELED";

export interface PurchaseEntry {
  id: string;
  supplierId: string | null;
  documentNumber: string | null;
  issuedAt: string | null;
  status: PurchaseStatus;
  notes: string | null;
  items: { id: string; productId: string; quantity: number; unitCostCents: number }[];
  totalCents: number;
  createdAt: string;
  postedAt: string | null;
}

export type CountStatus = "OPEN" | "FINISHED" | "CANCELED";

export interface InventoryCount {
  id: string;
  status: CountStatus;
  notes: string | null;
  items: { id: string; productId: string; expectedQuantity: number | null; countedQuantity: number | null }[];
  totalItems: number;
  countedItems: number;
  differences: number;
  createdAt: string;
  finishedAt: string | null;
}

// ---------------------------------------------------------------------------
// Caixa (turno do terminal) e faturamento
// ---------------------------------------------------------------------------

export type AmountsByMethod = Partial<Record<PaymentMethod, number>>;

export interface CashSession {
  id: string;
  workstationId: string | null;
  workstationName: string;
  businessDate: string;
  status: "OPEN" | "CLOSED";
  openingFloatCents: number;
  suppliesCents: number;
  withdrawalsCents: number;
  /** Null no terminal enquanto aberto (fechamento às cegas). */
  paymentsByMethod: AmountsByMethod | null;
  expected: AmountsByMethod | null;
  counted: AmountsByMethod | null;
  differenceCents: number | null;
  closingNotes: string | null;
  movements: { id: string; type: "SUPPLY" | "WITHDRAWAL"; amountCents: number; reason: string | null; authorized: boolean; createdAt: string }[];
  openedAt: string;
  closedAt: string | null;
}

export interface BillingReport {
  businessDate: string;
  salesCount: number;
  openCount: number;
  canceledCount: number;
  canceledCents: number;
  grossCents: number;
  discountCents: number;
  netCents: number;
  averageTicketCents: number;
  changeCents: number;
  byMethod: Record<PaymentMethod, number>;
  inventoryActive: boolean;
  costCents: number | null;
  itemsWithoutCost: number;
  untrackedRevenueCents: number;
  grossProfitCents: number | null;
  marginPercent: number | null;
  byWorkstation: { workstationId: string | null; name: string; salesCount: number; netCents: number; costCents: number }[];
  byHour: { hour: number; salesCount: number; netCents: number }[];
  topItems: { key: string; name: string; productId: string | null; quantity: number; revenueCents: number }[];
  cashSessions: CashSession[];
  closing: { id: string; closedAt: string; closedById: string | null } | null;
}

export interface DailyClosing {
  id: string;
  businessDate: string;
  snapshot: Omit<BillingReport, "closing">;
  closedById: string | null;
  closedAt: string;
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
