import { ErrorBanner } from "@/components/error-banner";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import { loadAll } from "@/lib/server-load";
import type { InventoryCount, Product } from "@/lib/types";
import { CountsManager } from "./counts-manager";

export default async function InventoryCountsPage() {
  const account = await getCurrentAccount(await getSessionToken());
  const result = await loadAll<[{ counts: InventoryCount[] }, { products: Product[] }]>(
    ["/v1/inventory/counts", "/v1/inventory/products"],
    "Não foi possível carregar os inventários.",
  );
  if (!result.data) return <ErrorBanner message={result.error} />;
  const [{ counts }, { products }] = result.data;
  return <CountsManager initialCounts={counts} products={products} isOwner={account?.role === "owner"} />;
}
