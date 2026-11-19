import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Link2, Link2Off, Loader2, RefreshCw, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { SUPPORTED_SYNC, UNSUPPORTED_SYNC } from "@/lib/qbo";
import {
  qboDeleteMapping,
  qboDisconnect,
  qboFetchRemoteLists,
  qboListConflicts,
  qboListMappings,
  qboPreviewSync,
  qboResolveConflict,
  qboRunSync,
  qboSaveMapping,
  qboSetSyncMode,
  qboStartConnect,
  qboStatus,
} from "@/lib/qbo.functions";

interface ConnectionInfo {
  realm_id: string;
  environment: string;
  status: string;
  sync_mode: string;
  sync_enabled: boolean;
  last_success_at: string | null;
  last_error: string | null;
}
interface Status {
  configured: { configured: boolean; missing: string[] };
  connection: ConnectionInfo | null;
  queued: number;
  failed: number;
  openConflicts: number;
}
interface MappingRow { id: string; kind: string; local_key: string; qbo_id: string; qbo_name: string }
interface RemoteItem { id: string; name: string }
interface RemoteLists { customers: RemoteItem[]; items: RemoteItem[]; accounts: RemoteItem[]; taxCodes: RemoteItem[] }
interface ConflictRow { id: string; entity: string; local_id: string; qbo_id: string | null; reason: string; status: string; created_at: string }
interface EventRow { id: string; action: string; detail: string; created_at: string }

const KIND_LABELS: Record<string, string> = { customer: "Customer", item: "Item", account: "Account", tax_code: "Tax code" };

export function QuickBooksPanel() {
  const { active } = useCompany();
  const perms = usePerms();
  const companyId = active.companyId;
  const canView = perms("accounting") !== "none";
  const canEdit = perms("accounting", "edit") !== "none";

  const [status, setStatus] = useState<Status | null>(null);
  const [mappings, setMappings] = useState<MappingRow[]>([]);
  const [remote, setRemote] = useState<RemoteLists | null>(null);
  const [conflicts, setConflicts] = useState<ConflictRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [preview, setPreview] = useState<{ exportableInvoices: number; note: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newMap, setNewMap] = useState({ kind: "customer" as "customer" | "item" | "account" | "tax_code", localKey: "", qboId: "" });

  const callStatus = useServerFn(qboStatus);
  const callStart = useServerFn(qboStartConnect);
  const callMappings = useServerFn(qboListMappings);
  const callRemote = useServerFn(qboFetchRemoteLists);
  const callSaveMap = useServerFn(qboSaveMapping);
  const callDeleteMap = useServerFn(qboDeleteMapping);
  const callPreview = useServerFn(qboPreviewSync);
  const callRun = useServerFn(qboRunSync);
  const callMode = useServerFn(qboSetSyncMode);
  const callConflicts = useServerFn(qboListConflicts);
  const callResolve = useServerFn(qboResolveConflict);
  const callDisconnect = useServerFn(qboDisconnect);

  const refresh = useCallback(async () => {
    if (!canView) return;
    try {
      const [s, m, c] = await Promise.all([
        callStatus({ data: { companyId } }),
        callMappings({ data: { companyId } }),
        callConflicts({ data: { companyId } }),
      ]);
      setStatus(s as unknown as Status);
      setMappings(m.mappings as MappingRow[]);
      setConflicts(c.conflicts as ConflictRow[]);
      setEvents(c.events as EventRow[]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load QuickBooks status");
    }
  }, [canView, callStatus, callMappings, callConflicts, companyId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!canView) return null;

  const conn = status?.connection ?? null;
  const connected = conn?.status === "connected";

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That did not work");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-display text-sm font-bold text-ink">QuickBooks Online</p>
          <p className="text-xs text-muted-foreground">
            Connect a realm, inspect lists and manage mappings. Automatic Accounting invoice/payment handoff is not implemented. QuickBooks Desktop is not supported.
          </p>
        </div>
        {connected ? (
          <Badge variant="outline" className="gap-1"><CheckCircle2 className="h-3 w-3" /> Connected · {conn!.environment}</Badge>
        ) : (
          <Badge variant="demo">Not connected</Badge>
        )}
      </div>

      {status && !status.configured.configured && (
        <p className="mt-3 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-ink">
          QuickBooks is not configured on this server yet. An administrator must add the Intuit app credentials
          ({status.configured.missing.join(", ")}) before anyone can connect. See the QuickBooks setup guide in docs.
        </p>
      )}

      {connected && conn && (
        <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
          <span>QuickBooks company (realm): <span className="font-medium text-ink">{conn.realm_id}</span></span>
          <span>Last successful sync: <span className="font-medium text-ink">{conn.last_success_at ? new Date(conn.last_success_at).toLocaleString() : "Never"}</span></span>
          <span>Sync: <span className="font-medium text-ink">{conn.sync_enabled ? conn.sync_mode : "off"}</span></span>
        </div>
      )}
      {conn?.last_error && (
        <p className="mt-2 flex items-start gap-1 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {conn.last_error}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!connected && (
          <Button
            size="sm"
            disabled={!canEdit || !status?.configured.configured || busy === "connect"}
            onClick={() =>
              run("connect", async () => {
                const { url } = await callStart({ data: { companyId } });
                window.location.href = url;
              })
            }
          >
            {busy === "connect" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} Connect QuickBooks
          </Button>
        )}
        {connected && (
          <>
            <Button size="sm" variant="outline" disabled={busy === "preview"} onClick={() => run("preview", async () => setPreview(await callPreview({ data: { companyId } })))}>
              <Settings2 className="h-3.5 w-3.5" /> Preview sync scope
            </Button>
            <Button size="sm" variant="outline" disabled={busy === "sync" || !conn?.sync_enabled} onClick={() => run("sync", async () => {
              const r = await callRun({ data: { companyId } });
              toast.success(`Sync finished: ${r.done} processed, ${r.failed} failed`);
            })}>
              {busy === "sync" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Sync now
            </Button>
            <Select
              value={conn?.sync_enabled ? conn.sync_mode : "off"}
              onValueChange={(v) => run("mode", async () => { await callMode({ data: { companyId, enabled: v !== "off", mode: v as "off" | "manual" | "auto" } }); })}
              disabled={!canEdit}
            >
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Sync off</SelectItem>
                <SelectItem value="manual">Manual sync</SelectItem>
                <SelectItem value="auto">Automatic sync</SelectItem>
              </SelectContent>
            </Select>
            <Button size="sm" variant="ghost" disabled={!canEdit || busy === "disconnect"} onClick={() => run("disconnect", async () => {
              await callDisconnect({ data: { companyId } });
              toast.success("QuickBooks disconnected — tokens removed");
            })}>
              <Link2Off className="h-3.5 w-3.5" /> Disconnect
            </Button>
          </>
        )}
      </div>

      {preview && (
        <div className="mt-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
          <p className="font-medium text-ink">{preview.exportableInvoices} invoice(s) ready to export</p>
          <p className="mt-1 text-muted-foreground">{preview.note}</p>
        </div>
      )}

      {connected && (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div className="rounded-md border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">Mapping & setup</p>
              <Button size="sm" variant="outline" disabled={busy === "remote"} onClick={() => run("remote", async () => setRemote(await callRemote({ data: { companyId } })))}>
                {busy === "remote" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Load QuickBooks lists
              </Button>
            </div>
            {mappings.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No mappings yet. Map your customers and items before exporting invoices — unmapped lines are never guessed.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1">
                {mappings.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
                    <span><span className="text-muted-foreground">{KIND_LABELS[m.kind]}:</span> {m.local_key} → <span className="font-medium text-ink">{m.qbo_name || m.qbo_id}</span></span>
                    {canEdit && <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => run(`del-${m.id}`, async () => { await callDeleteMap({ data: { companyId, id: m.id } }); })}>Remove</Button>}
                  </li>
                ))}
              </ul>
            )}
            {canEdit && remote && (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Select value={newMap.kind} onValueChange={(v) => setNewMap({ ...newMap, kind: v as typeof newMap.kind, qboId: "" })}>
                  <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(KIND_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                </Select>
                <input
                  className="h-9 rounded-md border border-border bg-background px-2 text-xs"
                  placeholder="Local name (e.g. customer name)"
                  value={newMap.localKey}
                  onChange={(e) => setNewMap({ ...newMap, localKey: e.target.value })}
                />
                <Select value={newMap.qboId} onValueChange={(v) => setNewMap({ ...newMap, qboId: v })}>
                  <SelectTrigger className="w-48"><SelectValue placeholder="QuickBooks match" /></SelectTrigger>
                  <SelectContent>
                    {(newMap.kind === "customer" ? remote.customers : newMap.kind === "item" ? remote.items : newMap.kind === "account" ? remote.accounts : remote.taxCodes).map((r) => (
                      <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" disabled={!newMap.localKey.trim() || !newMap.qboId} onClick={() => run("savemap", async () => {
                  const list = newMap.kind === "customer" ? remote.customers : newMap.kind === "item" ? remote.items : newMap.kind === "account" ? remote.accounts : remote.taxCodes;
                  const name = list.find((r) => r.id === newMap.qboId)?.name ?? "";
                  await callSaveMap({ data: { companyId, kind: newMap.kind, localKey: newMap.localKey, qboId: newMap.qboId, qboName: name } });
                  setNewMap({ ...newMap, localKey: "", qboId: "" });
                  toast.success("Mapping saved");
                })}>Add mapping</Button>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <div className="rounded-md border border-border p-3">
              <p className="text-xs font-semibold text-ink">What syncs — and what does not</p>
              <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
                {SUPPORTED_SYNC.map((s) => <li key={s.entity + s.direction}>✓ {s.label}</li>)}
                {UNSUPPORTED_SYNC.map((u) => <li key={u}>✕ {u}</li>)}
              </ul>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs font-semibold text-ink">Conflicts & activity</p>
              {conflicts.length === 0 && events.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No conflicts or activity yet.</p>}
              {conflicts.filter((c) => c.status === "open").map((c) => (
                <div key={c.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-warning/40 bg-warning/10 px-2 py-1 text-xs">
                  <span>{c.entity} {c.local_id}: {c.reason.replaceAll("_", " ")}</span>
                  {canEdit && (
                    <span className="flex gap-1">
                      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => run(`res-${c.id}`, async () => { await callResolve({ data: { companyId, id: c.id, resolution: "keep_local" } }); })}>Keep Storm Buddy</Button>
                      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => run(`res-${c.id}`, async () => { await callResolve({ data: { companyId, id: c.id, resolution: "keep_qbo" } }); })}>Keep QuickBooks</Button>
                    </span>
                  )}
                </div>
              ))}
              {events.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
                  {events.slice(0, 8).map((e) => <li key={e.id}>{new Date(e.created_at).toLocaleString()} — {e.action}: {e.detail}</li>)}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
      {!canEdit && <p className="mt-3 text-xs text-muted-foreground">Only the owner and accounting admins can change QuickBooks settings.</p>}
    </section>
  );
}
