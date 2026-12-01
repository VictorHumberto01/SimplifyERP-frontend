import { ErrorBanner } from "@/components/error-banner";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import { loadAll } from "@/lib/server-load";
import type { BillingReport, DailyClosing } from "@/lib/types";
import { BillingView } from "./billing-view";

/** Faturamento do dia (`?data=AAAA-MM-DD` para dias anteriores) e fechamento do dia. */
export default async function BillingPage({ searchParams }: { searchParams: Promise<{ data?: string }> }) {
  const { data: date } = await searchParams;
  const account = await getCurrentAccount(await getSessionToken());
  if (account?.role !== "owner") return <ErrorBanner message="O faturamento é visível apenas para o administrador do negócio." />;

  const valid = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const result = await loadAll<[{ report: BillingReport }, { closings: DailyClosing[] }]>(
    [`/v1/pos/billing${valid ? `?date=${valid}` : ""}`, "/v1/pos/billing/closings"],
    "Não foi possível carregar o faturamento.",
  );
  if (!result.data) return <ErrorBanner message={result.error} />;
  const [{ report }, { closings }] = result.data;
  return <BillingView report={report} closings={closings} />;
}
