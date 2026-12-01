import { redirect } from "next/navigation";
import { ErrorBanner } from "@/components/error-banner";
import { apiFetch, ApiError } from "@/lib/api";
import { MODULES, type ModuleStatus } from "@/lib/modules";
import { getCurrentAccount, getSessionToken, isStaff } from "@/lib/server-session";
import { ModuleToggle } from "./module-toggle";

export default async function ModulosPage() {
  const token = await getSessionToken();
  const account = await getCurrentAccount(token);
  if (isStaff(account)) redirect("/dashboard/clientes");
  if (account?.role !== "owner") redirect("/dashboard");

  let modules: ModuleStatus[] = [];
  let error: ApiError | null = null;
  try {
    ({ modules } = await apiFetch<{ modules: ModuleStatus[] }>("/v1/establishment/modules", { token }));
  } catch (err) {
    error = err instanceof ApiError ? err : new ApiError("Não foi possível carregar os módulos.", 500);
  }

  const allowed = modules.filter((m) => m.allowed);
  const locked = modules.filter((m) => !m.allowed);

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl mb-2">Módulos</h1>
      <p className="text-stone-400 text-sm mb-8">
        Ligue e desligue os módulos do seu plano. Módulos desligados somem do painel e das estações de trabalho. O Core
        (autenticação e configurações) está sempre ativo.
      </p>

      {error ? (
        <ErrorBanner
          message={error.message}
          actionHref={error.code === "MUST_CHANGE_PASSWORD" ? "/dashboard/conta" : undefined}
          actionLabel={error.code === "MUST_CHANGE_PASSWORD" ? "Ir para Minha conta" : undefined}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {allowed.map(({ module, enabled }) => (
              <ModuleToggle
                key={module}
                module={module}
                name={MODULES[module]?.name ?? module}
                description={MODULES[module]?.description ?? ""}
                initialEnabled={enabled}
              />
            ))}
          </div>

          {locked.length > 0 && (
            <>
              <h2 className="mt-10 mb-3 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Fora do seu plano
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {locked.map(({ module }) => (
                  <ModuleToggle
                    key={module}
                    module={module}
                    name={MODULES[module]?.name ?? module}
                    description={MODULES[module]?.description ?? ""}
                    initialEnabled={false}
                    locked
                  />
                ))}
              </div>
              <p className="mt-3 text-xs text-stone-500">Para liberar outro módulo, fale com seu consultor Simplify.</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
