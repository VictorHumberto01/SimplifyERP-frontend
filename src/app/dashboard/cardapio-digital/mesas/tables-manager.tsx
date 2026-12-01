"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Check, Download, ExternalLink, Pencil, Plus, Printer, RefreshCw, Trash2, X } from "lucide-react";
import { Button, Card, InlineError, PageHeader, inputBaseClass, inputClass, labelClass } from "@/components/ui";
import { appFetch } from "@/lib/client-api";
import type { DiningTable } from "@/lib/types";

function sortTables(tables: DiningTable[]) {
  return [...tables].sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { numeric: true }));
}

const noopSubscribe = () => () => {};

/** Origem pública do app (o QR Code aponta para cá); vazio durante o SSR. */
function useOrigin() {
  return useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
}

function TableQrCode({ url, label }: { url: string; label: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    QRCode.toDataURL(url, { width: 480, margin: 1, errorCorrectionLevel: "M" }).then(setDataUrl);
  }, [url]);

  if (!dataUrl) return <div className="aspect-square w-full rounded-lg bg-white/5 animate-pulse" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={dataUrl} alt={`QR Code da ${label}`} className="aspect-square w-full rounded-lg bg-white p-2" />;
}

async function downloadQrCode(url: string, label: string) {
  const dataUrl = await QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M" });
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `qrcode-${label.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}.png`;
  link.click();
}

export function TablesManager({
  initialTables,
  canEdit,
  menuPublished,
}: {
  initialTables: DiningTable[];
  canEdit: boolean;
  menuPublished: boolean;
}) {
  const origin = useOrigin();
  const [tables, setTables] = useState(() => sortTables(initialTables));
  const [label, setLabel] = useState("");
  const [bulkCount, setBulkCount] = useState("10");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tableUrl = (table: DiningTable) => (origin ? `${origin}/m/${table.qrCodeToken}` : "");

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

  const upsert = (table: DiningTable) =>
    setTables((current) => sortTables([...current.filter((t) => t.id !== table.id), table]));

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    run("create", async () => {
      const { table } = await appFetch<{ table: DiningTable }>("tables", { method: "POST", body: { label } });
      upsert(table);
      setLabel("");
    });
  }

  // Atalho para o primeiro uso: cria "Mesa 1" até "Mesa N", pulando as que já existem.
  function handleBulkCreate() {
    const count = Number(bulkCount);
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      setError("Informe uma quantidade entre 1 e 100.");
      return;
    }
    run("bulk", async () => {
      const existing = new Set(tables.map((t) => t.label.toLowerCase()));
      for (let n = 1; n <= count; n++) {
        const name = `Mesa ${n}`;
        if (existing.has(name.toLowerCase())) continue;
        const { table } = await appFetch<{ table: DiningTable }>("tables", { method: "POST", body: { label: name } });
        upsert(table);
      }
    });
  }

  function handleRename(tableId: string) {
    run(`rename-${tableId}`, async () => {
      const { table } = await appFetch<{ table: DiningTable }>(`tables/${tableId}`, {
        method: "PATCH",
        body: { label: editLabel },
      });
      upsert(table);
      setEditingId(null);
    });
  }

  function handleRegenerate(table: DiningTable) {
    if (
      !window.confirm(
        `Gerar um novo QR Code para "${table.label}"? O código impresso atual deixa de funcionar e precisará ser reimpresso.`,
      )
    )
      return;
    run(`regen-${table.id}`, async () => {
      const { table: updated } = await appFetch<{ table: DiningTable }>(`tables/${table.id}/qr-code`, { method: "POST" });
      upsert(updated);
    });
  }

  function handleDelete(table: DiningTable) {
    if (!window.confirm(`Remover "${table.label}"? O QR Code dela deixa de funcionar.`)) return;
    run(`delete-${table.id}`, async () => {
      await appFetch(`tables/${table.id}`, { method: "DELETE" });
      setTables((current) => current.filter((t) => t.id !== table.id));
    });
  }

  return (
    <div className="max-w-6xl">
      <div className="print:hidden">
        <PageHeader
          title="Mesas e QR Codes"
          description="Cada mesa tem um QR Code próprio. O cliente escaneia, vê o cardápio e o pedido chega no painel de pedidos já com o número da mesa."
          actions={
            tables.length > 0 && (
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Imprimir QR Codes
              </Button>
            )
          }
        />

        {!menuPublished && (
          <div className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-200">
            O cardápio ainda não está publicado: quem escanear o QR Code verá uma mensagem de indisponível.{" "}
            <Link href="/dashboard/cardapio-digital/cardapio" className="font-semibold text-amber-400 hover:text-amber-300">
              Publicar cardápio
            </Link>
          </div>
        )}

        <div className="mb-6">
          <InlineError message={error} />
        </div>

        {canEdit && (
          <Card className="p-5 mb-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={handleCreate} className="flex items-end gap-2">
              <div className="flex-1">
                <label className={labelClass}>Nova mesa</label>
                <input
                  required
                  maxLength={30}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Mesa 12, Varanda 3, Balcão…"
                  className={inputClass}
                />
              </div>
              <Button type="submit" loading={busy === "create"}>
                <Plus className="w-4 h-4" />
                Adicionar
              </Button>
            </form>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className={labelClass}>Criar várias de uma vez</label>
                <div className="flex items-center gap-2 text-sm text-stone-400">
                  <span>Mesa 1 até Mesa</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={bulkCount}
                    onChange={(e) => setBulkCount(e.target.value)}
                    className={`${inputBaseClass} w-24`}
                  />
                </div>
              </div>
              <Button variant="secondary" onClick={handleBulkCreate} loading={busy === "bulk"}>
                Criar mesas
              </Button>
            </div>
          </Card>
        )}
      </div>

      {tables.length === 0 ? (
        <Card className="p-10 text-center text-sm text-stone-400 print:hidden">
          Nenhuma mesa cadastrada ainda.
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 print:grid-cols-3 print:gap-6">
          {tables.map((table) => (
            <Card
              key={table.id}
              className="p-4 flex flex-col gap-3 print:bg-white print:text-black print:border-black/20 print:break-inside-avoid"
            >
              {editingId === table.id ? (
                <form
                  className="flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRename(table.id);
                  }}
                >
                  <input
                    autoFocus
                    required
                    maxLength={30}
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    className={`${inputClass} py-1.5`}
                  />
                  <button type="submit" className="p-1.5 text-emerald-400" title="Salvar">
                    <Check className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => setEditingId(null)} className="p-1.5 text-stone-400" title="Cancelar">
                    <X className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl truncate">{table.label}</h3>
                  {canEdit && (
                    <button
                      onClick={() => {
                        setEditingId(table.id);
                        setEditLabel(table.label);
                      }}
                      className="p-1.5 rounded-lg text-stone-500 hover:text-paper print:hidden"
                      title="Renomear"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <TableQrCode url={tableUrl(table)} label={table.label} />
              <p className="hidden print:block text-center text-xs">Escaneie para ver o cardápio e fazer seu pedido</p>

              <div className="flex items-center justify-between gap-1 print:hidden">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => downloadQrCode(tableUrl(table), table.label)}
                    className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5"
                    title="Baixar PNG"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <a
                    href={`/m/${table.qrCodeToken}`}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-lg text-stone-400 hover:text-paper hover:bg-white/5"
                    title="Abrir página do cliente"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleRegenerate(table)}
                      disabled={busy === `regen-${table.id}`}
                      className="p-2 rounded-lg text-stone-400 hover:text-amber-300 hover:bg-amber-500/10"
                      title="Gerar novo QR Code"
                    >
                      <RefreshCw className={`w-4 h-4 ${busy === `regen-${table.id}` ? "animate-spin" : ""}`} />
                    </button>
                    <button
                      onClick={() => handleDelete(table)}
                      disabled={busy === `delete-${table.id}`}
                      className="p-2 rounded-lg text-stone-400 hover:text-red-300 hover:bg-red-500/10"
                      title="Remover mesa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
