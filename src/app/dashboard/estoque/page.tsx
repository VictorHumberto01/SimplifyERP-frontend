import { ErrorBanner } from "@/components/error-banner";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import { loadAll } from "@/lib/server-load";
import type { Product, Supplier } from "@/lib/types";
import { ProductsManager } from "./products-manager";

export default async function InventoryPage() {
  const account = await getCurrentAccount(await getSessionToken());
  const result = await loadAll<[{ products: Product[] }, { suppliers: Supplier[] }]>(
    ["/v1/inventory/products", "/v1/inventory/suppliers"],
    "Não foi possível carregar o estoque.",
  );
  if (!result.data) return <ErrorBanner message={result.error} />;
  const [{ products }, { suppliers }] = result.data;
  return <ProductsManager initialProducts={products} suppliers={suppliers} canDelete={account?.role === "owner"} />;
}
