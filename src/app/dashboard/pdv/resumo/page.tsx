import { redirect } from "next/navigation";

/** O antigo "Resumo do dia" virou o Faturamento (com CMV, lucro e fechamento do dia). */
export default function PosSummaryPage() {
  redirect("/dashboard/pdv/faturamento");
}
