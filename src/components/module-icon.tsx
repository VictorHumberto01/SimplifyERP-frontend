import { BarChart3, Boxes, Landmark, ReceiptText, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { ModuleKey } from "@/lib/modules";

const ICONS: Record<ModuleKey, LucideIcon> = {
  DIGITAL_MENU: UtensilsCrossed,
  POS: ReceiptText,
  INVENTORY: Boxes,
  FINANCE: Landmark,
  FISCAL_REPORTS: BarChart3,
};

export function ModuleIcon({ module, className }: { module: ModuleKey; className?: string }) {
  const Icon = ICONS[module];
  return <Icon className={className} />;
}
