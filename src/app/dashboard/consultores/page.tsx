import { redirect } from "next/navigation";
import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { getCurrentAccount, getSessionToken } from "@/lib/server-session";
import type { TeamMember } from "@/lib/types";
import { ConsultantsManager } from "./consultants-manager";

export default async function ConsultoresPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);
  if (account?.role !== "super_admin") redirect("/dashboard");

  let consultants: TeamMember[] | null = null;
  let error: ApiError | null = null;
  try {
    ({ consultants } = await apiFetch<{ consultants: TeamMember[] }>("/v1/admin/consultants", { token }));
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar os consultores.", 500);
  }

  if (!consultants) {
    return (
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl mb-6">Consultores</h1>
        <ErrorBanner
          message={error?.message ?? "Não foi possível carregar os consultores."}
          actionHref={error?.code === "MUST_CHANGE_PASSWORD" ? "/dashboard/conta" : undefined}
          actionLabel={error?.code === "MUST_CHANGE_PASSWORD" ? "Ir para Minha conta" : undefined}
        />
      </div>
    );
  }

  return <ConsultantsManager initialConsultants={consultants} />;
}
