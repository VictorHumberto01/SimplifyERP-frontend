"use client";

import { useState, useSyncExternalStore } from "react";
import { KeyRound, Link2, Link2Off, Monitor, Pencil, Plus, Trash2, UserPlus, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputBaseClass, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import { MODULES, type ModuleKey, type ModuleStatus } from "@/lib/modules";
import type { Operator, Workstation } from "@/lib/types";

const noopSubscribe = () => () => {};
function useOrigin() {
  return useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
}

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function randomPin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function Chip({
  selected,
  onClick,
  disabled,
  title,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-50 ${
        selected
          ? "bg-amber-500/15 border-amber-500/60 text-amber-200"
          : "border-white/10 text-stone-400 hover:text-paper hover:border-white/25"
      }`}
    >
      {selected && "✓ "}
      {children}
    </button>
  );
}

function ModulePicker({
  options,
  value,
  onChange,
  disabled,
}: {
  options: ModuleStatus[];
  value: ModuleKey[];
  onChange: (modules: ModuleKey[]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(({ module, active }) => (
        <Chip
          key={module}
          selected={value.includes(module)}
          disabled={disabled}
          title={active ? undefined : "Módulo desligado em Módulos — a estação só o carrega quando você ligar"}
          onClick={() => onChange(value.includes(module) ? value.filter((m) => m !== module) : [...value, module])}
        >
          {MODULES[module]?.name ?? module}
          {!active && " (desligado)"}
        </Chip>
      ))}
    </div>
  );
}

/** Pareamento do computador da estação (como os "device codes" do Square). */
function DevicePanel({
  workstation,
  onChange,
  onError,
}: {
  workstation: Workstation;
  onChange: (workstation: Workstation) => void;
  onError: (message: string) => void;
}) {
  const origin = useOrigin();
  const [code, setCode] = useState<{ value: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function generate() {
    if (
      workstation.paired &&
      !window.confirm("Gerar um código para outro computador? Quando ele for usado, o computador atual desta estação é desconectado.")
    )
      return;
    setBusy(true);
    try {
      const result = await appFetch<{ workstation: Workstation; code: string; expiresAt: string }>(
        `establishment/workstations/${workstation.id}/pairing-code`,
        { method: "POST" },
      );
      setCode({ value: result.code, expiresAt: result.expiresAt });
      onChange(result.workstation);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Não foi possível gerar o código.");
    } finally {
      setBusy(false);
    }
  }

  async function unpair() {
    if (!window.confirm(`Desconectar o computador da estação "${workstation.name}"? Ele volta para a tela de pareamento.`)) return;
    setBusy(true);
    try {
      const result = await appFetch<{ workstation: Workstation }>(`establishment/workstations/${workstation.id}/device`, {
        method: "DELETE",
      });
      setCode(null);
      onChange(result.workstation);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Não foi possível desconectar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-stone-950/50 p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`w-2 h-2 rounded-full ${workstation.paired ? "bg-emerald-400" : "bg-stone-600"}`} />
        <p className="flex-1 text-sm">
          {workstation.paired ? (
            <>
              Computador conectado
              {workstation.lastSeenAt && (
                <span className="text-stone-500"> · visto por último {dateTime(workstation.lastSeenAt)}</span>
              )}
            </>
          ) : (
            <span className="text-stone-400">Nenhum computador conectado</span>
          )}
        </p>
        <Button variant="secondary" loading={busy && !code} onClick={generate}>
          <Link2 className="w-4 h-4" />
          {workstation.paired ? "Conectar outro computador" : "Conectar computador"}
        </Button>
        {workstation.paired && (
          <Button variant="ghost" onClick={unpair} disabled={busy}>
            <Link2Off className="w-4 h-4" />
            Desconectar
          </Button>
        )}
      </div>

      {code ? (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-wrap items-center gap-4">
          <code className="font-mono text-3xl tracking-[0.25em] text-amber-200 select-all">{code.value}</code>
          <p className="flex-1 min-w-56 text-sm text-amber-100/90">
            No computador da estação, abra <strong className="font-mono">{origin}/terminal</strong> e digite este
            código. Vale para um computador, até {dateTime(code.expiresAt)}.
          </p>
          <button onClick={() => setCode(null)} className="text-amber-200/60 hover:text-amber-100" aria-label="Fechar código">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        workstation.pairingCodeExpiresAt && (
          <p className="text-xs text-stone-500">
            Há um código gerado aguardando uso (válido até {dateTime(workstation.pairingCodeExpiresAt)}). Gere outro se
            você não tiver mais o código.
          </p>
        )
      )}
    </div>
  );
}

/** PIN de administrador: autoriza ações sensíveis nos terminais, como cancelar uma venda. */
function AdminPinCard({ initialHasPin }: { initialHasPin: boolean }) {
  const [hasPin, setHasPin] = useState(initialHasPin);
  const [editing, setEditing] = useState(false);
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await appFetch("establishment/team/admin-pin", { method: "PUT", body: { pin } });
      setHasPin(true);
      setEditing(false);
      setPin("");
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar o PIN.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-5 flex flex-wrap items-center gap-4">
      <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center">
        <KeyRound className="w-4 h-4 text-amber-300" />
      </div>
      <div className="flex-1 min-w-56">
        <p className="font-semibold">PIN de administrador</p>
        <p className="text-xs text-stone-400">
          {hasPin
            ? "Definido. Use-o nos caixas para autorizar cancelamentos de venda."
            : "Ainda não definido: sem ele, ninguém consegue cancelar vendas nos terminais."}
          {saved && <span className="text-emerald-300"> PIN salvo.</span>}
        </p>
      </div>
      {editing ? (
        <form onSubmit={save} className="flex flex-wrap items-center gap-2">
          <input
            autoFocus
            required
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            pattern="\d{4,8}"
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            placeholder="4 a 8 números"
            className={`${inputBaseClass} w-36 font-mono tracking-widest py-2`}
          />
          <Button type="submit" loading={loading}>
            Salvar
          </Button>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
          {error && <p className="w-full text-sm text-red-400">{error}</p>}
        </form>
      ) : (
        <Button variant={hasPin ? "secondary" : "primary"} onClick={() => setEditing(true)}>
          {hasPin ? "Trocar PIN" : "Definir PIN"}
        </Button>
      )}
    </Card>
  );
}

function OperatorForm({
  workstations,
  onCreated,
}: {
  workstations: Workstation[];
  onCreated: (operator: Operator) => void;
}) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [stationIds, setStationIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { operator } = await appFetch<{ operator: Operator }>("establishment/team/operators", {
        method: "POST",
        body: { name, pin, workstationIds: stationIds },
      });
      onCreated({ ...operator, workstationIds: stationIds });
      setName("");
      setPin("");
      setStationIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar o operador.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h3 className="font-semibold">Novo operador</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Nome</label>
          <input required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ana" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>PIN (4 a 8 números)</label>
          <div className="flex gap-2">
            <input
              required
              inputMode="numeric"
              pattern="\d{4,8}"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="0000"
              className={`${inputClass} font-mono tracking-widest`}
            />
            <Button type="button" variant="secondary" onClick={() => setPin(randomPin())}>
              Gerar
            </Button>
          </div>
        </div>
      </div>
      {workstations.length > 0 && (
        <div>
          <label className={labelClass}>Pode entrar nas estações</label>
          <div className="flex flex-wrap gap-2">
            {workstations.map((w) => (
              <Chip
                key={w.id}
                selected={stationIds.includes(w.id)}
                onClick={() => setStationIds((ids) => (ids.includes(w.id) ? ids.filter((id) => id !== w.id) : [...ids, w.id]))}
              >
                {w.name}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <InlineError message={error} />
      <div className="flex justify-end">
        <Button type="submit" loading={loading}>
          <UserPlus className="w-4 h-4" />
          Criar operador
        </Button>
      </div>
    </form>
  );
}

export function WorkstationsManager({
  initialWorkstations,
  initialOperators,
  allowedModules,
  adminHasPin,
}: {
  initialWorkstations: Workstation[];
  initialOperators: Operator[];
  allowedModules: ModuleStatus[];
  adminHasPin: boolean;
}) {
  const [workstations, setWorkstations] = useState(initialWorkstations);
  const [operators, setOperators] = useState(initialOperators);
  const [name, setName] = useState("");
  const [modules, setModules] = useState<ModuleKey[]>(allowedModules.filter((m) => m.active).slice(0, 1).map((m) => m.module));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [pinEditing, setPinEditing] = useState<{ id: string; pin: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setBusy(null);
    }
  }

  const replaceStation = (station: Workstation) =>
    setWorkstations((current) => current.map((w) => (w.id === station.id ? station : w)));

  function handleCreateStation(e: React.FormEvent) {
    e.preventDefault();
    run("create", async () => {
      const { workstation } = await appFetch<{ workstation: Workstation }>("establishment/workstations", {
        method: "POST",
        body: { name, modules },
      });
      setWorkstations((current) => [...current, workstation]);
      setName("");
    });
  }

  function handleModules(station: Workstation, next: ModuleKey[]) {
    if (next.length === 0) {
      setError("A estação precisa carregar pelo menos um módulo.");
      return;
    }
    run(`modules-${station.id}`, async () => {
      const { workstation } = await appFetch<{ workstation: Workstation }>(`establishment/workstations/${station.id}`, {
        method: "PATCH",
        body: { modules: next },
      });
      replaceStation(workstation);
    });
  }

  function handleRename(station: Workstation) {
    run(`rename-${station.id}`, async () => {
      const { workstation } = await appFetch<{ workstation: Workstation }>(`establishment/workstations/${station.id}`, {
        method: "PATCH",
        body: { name: editName },
      });
      replaceStation(workstation);
      setEditingId(null);
    });
  }

  function handleDeleteStation(station: Workstation) {
    if (!window.confirm(`Excluir a estação "${station.name}"? O computador dela é desconectado.`)) return;
    run(`delete-${station.id}`, async () => {
      await appFetch(`establishment/workstations/${station.id}`, { method: "DELETE" });
      setWorkstations((current) => current.filter((w) => w.id !== station.id));
      setOperators((current) => current.map((o) => ({ ...o, workstationIds: o.workstationIds.filter((id) => id !== station.id) })));
    });
  }

  function setOperatorStations(operator: Operator, workstationIds: string[]) {
    run(`stations-${operator.id}`, async () => {
      await appFetch(`establishment/team/operators/${operator.id}`, { method: "PATCH", body: { workstationIds } });
      setOperators((current) => current.map((o) => (o.id === operator.id ? { ...o, workstationIds } : o)));
      setWorkstations((current) =>
        current.map((w) => ({
          ...w,
          operatorIds: workstationIds.includes(w.id)
            ? [...new Set([...w.operatorIds, operator.id])]
            : w.operatorIds.filter((id) => id !== operator.id),
        })),
      );
    });
  }

  function savePin(operator: Operator, pin: string) {
    run(`pin-${operator.id}`, async () => {
      await appFetch(`establishment/team/operators/${operator.id}`, { method: "PATCH", body: { pin } });
      setOperators((current) => current.map((o) => (o.id === operator.id ? { ...o, hasPin: true } : o)));
      setPinEditing(null);
    });
  }

  function removeOperator(operator: Operator) {
    if (!window.confirm(`Remover ${operator.name}? Se estiver usando alguma estação, é desconectado na hora.`)) return;
    run(`remove-${operator.id}`, async () => {
      await appFetch(`establishment/team/operators/${operator.id}`, { method: "DELETE" });
      setOperators((current) => current.filter((o) => o.id !== operator.id));
      setWorkstations((current) => current.map((w) => ({ ...w, operatorIds: w.operatorIds.filter((id) => id !== operator.id) })));
    });
  }

  return (
    <div className="max-w-5xl space-y-10">
      <PageHeader
        title="Estações e operadores"
        description="Cada estação é um computador do seu negócio (Caixa 1, Balcão, Estoque, Cozinha…) que carrega os módulos escolhidos. Você conecta o computador uma vez com um código; no dia a dia o operador só digita o PIN dele para usar a estação."
      />

      <InlineError message={error} />

      <AdminPinCard initialHasPin={adminHasPin} />

      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-400">Estações de trabalho</h2>

        {allowedModules.length === 0 ? (
          <Card className="p-8 text-sm text-stone-400">Nenhum módulo liberado no seu plano ainda. Fale com seu consultor Simplify.</Card>
        ) : (
          <Card className="p-5">
            <form onSubmit={handleCreateStation} className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
              <div className="space-y-3">
                <div>
                  <label className={labelClass}>Nova estação</label>
                  <input
                    required
                    minLength={2}
                    maxLength={40}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Caixa 1, Balcão, Estoque…"
                    className={inputClass}
                  />
                </div>
                <ModulePicker options={allowedModules} value={modules} onChange={setModules} />
              </div>
              <Button type="submit" loading={busy === "create"} disabled={modules.length === 0}>
                <Plus className="w-4 h-4" />
                Criar estação
              </Button>
            </form>
          </Card>
        )}

        {workstations.map((station) => {
          const stationOperators = operators.filter((o) => o.workstationIds.includes(station.id));
          return (
            <Card key={station.id} className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center">
                  <Monitor className="w-4 h-4 text-amber-300" />
                </div>
                {editingId === station.id ? (
                  <form
                    className="flex flex-1 items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRename(station);
                    }}
                  >
                    <input autoFocus required minLength={2} maxLength={40} value={editName} onChange={(e) => setEditName(e.target.value)} className={inputClass} />
                    <Button type="submit" loading={busy === `rename-${station.id}`}>
                      Salvar
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancelar
                    </Button>
                  </form>
                ) : (
                  <>
                    <h3 className="font-display text-xl flex-1">{station.name}</h3>
                    <button
                      onClick={() => {
                        setEditingId(station.id);
                        setEditName(station.name);
                      }}
                      className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5"
                      title="Renomear"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteStation(station)}
                      disabled={busy === `delete-${station.id}`}
                      className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                      title="Excluir estação"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              <DevicePanel workstation={station} onChange={replaceStation} onError={setError} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className={labelClass}>Módulos que a estação carrega</p>
                  <ModulePicker
                    options={allowedModules}
                    value={station.modules}
                    disabled={busy === `modules-${station.id}`}
                    onChange={(next) => handleModules(station, next)}
                  />
                </div>
                <div>
                  <p className={labelClass}>Operadores ({stationOperators.length})</p>
                  {operators.length === 0 ? (
                    <p className="text-xs text-stone-500">Cadastre operadores abaixo.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {operators.map((operator) => {
                        const allowed = operator.workstationIds.includes(station.id);
                        return (
                          <Chip
                            key={operator.id}
                            selected={allowed}
                            disabled={busy === `stations-${operator.id}`}
                            onClick={() =>
                              setOperatorStations(
                                operator,
                                allowed
                                  ? operator.workstationIds.filter((id) => id !== station.id)
                                  : [...operator.workstationIds, station.id],
                              )
                            }
                          >
                            {operator.name}
                          </Chip>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </section>

      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-400">Operadores</h2>
        <Card className="p-5">
          <OperatorForm
            workstations={workstations}
            onCreated={(operator) => {
              setOperators((current) => [...current, operator]);
              setWorkstations((current) =>
                current.map((w) =>
                  operator.workstationIds.includes(w.id) ? { ...w, operatorIds: [...w.operatorIds, operator.id] } : w,
                ),
              );
            }}
          />
        </Card>

        {operators.length > 0 && (
          <Card className="divide-y divide-white/5">
            {operators.map((operator) => (
              <div key={operator.id} className="p-4 flex flex-wrap items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-sm font-semibold text-stone-300">
                  {operator.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-40">
                  <p className="font-medium">{operator.name}</p>
                  <p className="text-xs text-stone-500">
                    {operator.workstationIds.length === 0
                      ? "Sem estação"
                      : workstations
                          .filter((w) => operator.workstationIds.includes(w.id))
                          .map((w) => w.name)
                          .join(" · ")}
                  </p>
                </div>

                {pinEditing?.id === operator.id ? (
                  <form
                    className="flex items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      savePin(operator, pinEditing.pin);
                    }}
                  >
                    <input
                      autoFocus
                      required
                      inputMode="numeric"
                      pattern="\d{4,8}"
                      maxLength={8}
                      value={pinEditing.pin}
                      onChange={(e) => setPinEditing({ id: operator.id, pin: e.target.value.replace(/\D/g, "") })}
                      placeholder="Novo PIN"
                      className={`${inputBaseClass} w-32 font-mono tracking-widest py-1.5`}
                    />
                    <Button type="submit" loading={busy === `pin-${operator.id}`}>
                      Salvar
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setPinEditing(null)}>
                      Cancelar
                    </Button>
                  </form>
                ) : (
                  <>
                    {!operator.hasPin && <span className="text-[11px] font-semibold text-amber-300">sem PIN — não consegue entrar</span>}
                    <Button variant="ghost" onClick={() => setPinEditing({ id: operator.id, pin: "" })}>
                      <KeyRound className="w-4 h-4" />
                      {operator.hasPin ? "Trocar PIN" : "Definir PIN"}
                    </Button>
                  </>
                )}

                <button
                  onClick={() => removeOperator(operator)}
                  disabled={busy === `remove-${operator.id}`}
                  className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                  title="Remover operador"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
