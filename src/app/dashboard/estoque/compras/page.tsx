import { ErrorBanner } from "@/components/error-banner";
import { loadAll } from "@/lib/server-load";
import type { Product, PurchaseEntry, Supplier } from "@/lib/types";
import { PurchasesManager, type ReorderRow } from "./purchases-manager";

/** `?sugestao=<fornecedor|todos>` abre uma compra já preenchida com a sugestão de reposição. */
export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ sugestao?: string }> }) {
  const { sugestao } = await searchParams;
  const result = await loadAll<[{ purchases: PurchaseEntry[] }, { products: Product[] }, { suppliers: Supplier[] }, { rows: ReorderRow[] }]>(
    ["/v1/inventory/purchases", "/v1/inventory/products", "/v1/inventory/suppliers", "/v1/inventory/reports/reorder"],
    "Não foi possível carregar as compras.",
  );
  if (!result.data) return <ErrorBanner message={result.error} />;
  const [{ purchases }, { products }, { suppliers }, { rows }] = result.data;
  const suggestion = sugestao ? rows.filter((r) => sugestao === "todos" || r.supplierId === sugestao) : null;
  return (
    <PurchasesManager
      initialPurchases={purchases}
      products={products}
      suppliers={suppliers}
      suggestion={suggestion && suggestion.length > 0 ? { supplierId: sugestao === "todos" ? null : sugestao!, rows: suggestion } : null}
    />
  );
}
