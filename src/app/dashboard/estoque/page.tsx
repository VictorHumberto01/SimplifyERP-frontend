import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import type { Product } from "@/lib/types";
import { ProductsManager } from "./products-manager";

export default async function InventoryPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);

  let products: Product[] | null = null;
  let error: ApiError | null = null;
  try {
    ({ products } = await apiFetch<{ products: Product[] }>("/v1/inventory/products", { token }));
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar o estoque.", 500);
  }

  if (!products) return <ErrorBanner message={error?.message ?? "Não foi possível carregar o estoque."} />;
  return <ProductsManager initialProducts={products} canDelete={account?.role === "owner"} />;
}
