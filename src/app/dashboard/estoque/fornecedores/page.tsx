import { ErrorBanner } from "@/components/error-banner";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import { loadAll } from "@/lib/server-load";
import type { Supplier } from "@/lib/types";
import { SuppliersManager } from "./suppliers-manager";

export default async function SuppliersPage() {
  const account = await getCurrentAccount(await getSessionToken());
  const result = await loadAll<[{ suppliers: Supplier[] }]>(["/v1/inventory/suppliers"], "Não foi possível carregar os fornecedores.");
  if (!result.data) return <ErrorBanner message={result.error} />;
  return <SuppliersManager initialSuppliers={result.data[0].suppliers} canDelete={account?.role === "owner"} />;
}
