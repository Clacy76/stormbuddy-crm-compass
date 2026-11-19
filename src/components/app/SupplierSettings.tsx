import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Link2, Link2Off, Loader2, RefreshCw, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { supplierChoices, supplierConnect, supplierDisconnect, supplierSaveSelection, supplierSetSubmit, type supplierStatus } from "@/lib/supplier.functions";
import { branchMatchesAccount } from "@/lib/srs";

export type SupplierStatusRow = Awaited<ReturnType<typeof supplierStatus>>["rows"][number];
type Choice = { id: string; name: string; accountId?: string };

export function SupplierSettings({ companyId, row, onRefresh }: { companyId: string; row: SupplierStatusRow; onRefresh: () => Promise<void> }) {
  const connect$ = useServerFn(supplierConnect);
  const choices$ = useServerFn(supplierChoices);
  const save$ = useServerFn(supplierSaveSelection);
  const submit$ = useServerFn(supplierSetSubmit);
  const disconnect$ = useServerFn(supplierDisconnect);
  const [environment, setEnvironment] = useState(row.environment);
  const [accounts, setAccounts] = useState<Choice[]>([]);
  const [branches, setBranches] = useState<Choice[]>([]);
  const [accountId, setAccountId] = useState(row.accountId);
  const [branchId, setBranchId] = useState(row.branchId);
  const [productionConfirmed, setProductionConfirmed] = useState(false);
  const [busy, setBusy] = useState("");
  const availableBranches = branches.filter((branch) => branchMatchesAccount(row.supplier, branch.accountId, accountId));
  useEffect(() => { setEnvironment(row.environment); setAccountId(row.accountId); setBranchId(row.branchId); setAccounts([]); setBranches([]); setProductionConfirmed(false); }, [row.supplier, row.environment, row.accountId, row.branchId]);

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    try { await work(); await onRefresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Supplier settings could not be updated"); }
    finally { setBusy(""); }
  };
  const loadChoices = () => run("choices", async () => {
    const result = await choices$({ data: { companyId, supplier: row.supplier, environment } });
    setAccounts(result.accounts); setBranches(result.branches);
    if (!result.ok) throw new Error(result.message ?? "Supplier setup could not be loaded");
    if (!result.accounts.some((a) => a.id === accountId)) setAccountId(result.accounts[0]?.id ?? "");
    const nextAccount = result.accounts.some((a) => a.id === accountId) ? accountId : result.accounts[0]?.id ?? "";
    if (!result.branches.some((b) => b.id === branchId && branchMatchesAccount(row.supplier, b.accountId, nextAccount))) setBranchId(result.branches.find((b) => branchMatchesAccount(row.supplier, b.accountId, nextAccount))?.id ?? "");
  });

  return <details className="rounded-xl border border-border bg-card p-4" open={!row.verified}>
    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-semibold"><span className="flex items-center gap-2"><Settings2 className="h-4 w-4" />{row.supplier} connection & settings</span><Badge variant={row.verified && row.authReady ? "default" : "outline"}>{row.simulated ? "Training simulation" : row.verified && row.authReady ? `Verified · ${row.environmentLabel}` : "Not connected"}</Badge></summary>
    <div className="mt-4 space-y-4 text-sm">
      {row.simulated ? <p className="rounded-md border border-dashed border-primary bg-primary/5 p-3 text-xs">Training only. Accounts, branches, products, prices and submissions are simulated; no supplier is contacted.</p> : <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><Label htmlFor="supplier-environment">Environment</Label><select id="supplier-environment" className="h-9 w-full rounded-md border border-input bg-background px-2" value={environment} disabled={!row.canManage || !!busy} onChange={(e) => { setEnvironment(e.target.value as typeof environment); setAccounts([]); setBranches([]); }}><option value={row.supplier === "QXO" ? "uat" : "sandbox"}>{row.supplier === "QXO" ? "UAT" : row.supplier === "SRS Distribution" ? "Hypercare / sandbox" : "Sandbox"}</option><option value="production">Production</option></select></div>
          <div className="flex items-end"><Button type="button" variant="outline" disabled={!row.canManage || !row.configured || !!busy} onClick={() => run("connect", async () => { const result = await connect$({ data: { companyId, supplier: row.supplier, environment } }); if (result.url) window.location.assign(result.url); else toast.success("SRS server authentication succeeded. Customer and branch verification is still required."); })}>{busy === "connect" ? <Loader2 className="animate-spin" /> : <Link2 />}{row.supplier === "SRS Distribution" ? (row.authReady ? "Reauthenticate server" : "Authenticate server") : row.authReady ? "Reconnect supplier" : "Connect supplier"}</Button></div>
          <div className="flex items-end"><Button type="button" variant="outline" disabled={!row.canManage || !row.authReady || !!busy} onClick={loadChoices}>{busy === "choices" ? <Loader2 className="animate-spin" /> : <RefreshCw />}Load verified accounts</Button></div>
          {row.status !== "disconnected" && <div className="flex items-end"><Button type="button" variant="ghost" disabled={!row.canManage || !!busy} onClick={() => { if (window.confirm(`Disconnect ${row.supplier} and remove its stored sign-in? Saved orders remain.`)) void run("disconnect", async () => { await disconnect$({ data: { companyId, supplier: row.supplier } }); toast.success("Supplier disconnected; saved orders preserved"); }); }}><Link2Off />Disconnect</Button></div>}
        </div>
        {row.supplier === "SRS Distribution" && <p className="text-xs text-muted-foreground">SRS uses server-to-server client credentials. No browser supplier sign-in, consent screen, or legacy token is used.</p>}
        {!row.configured && <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">Server setup is incomplete: {row.missing.join(", ")}. Credentials are never entered in this browser.</p>}
        {row.lastError && <p className="text-xs text-destructive">{row.lastError}</p>}
        {accounts.length > 0 && branches.length > 0 && <div className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2 lg:grid-cols-3">
          <div><Label htmlFor="supplier-account">Verified account</Label><select id="supplier-account" className="h-9 w-full rounded-md border border-input bg-background px-2" value={accountId} onChange={(e) => { const next = e.target.value; setAccountId(next); if (!availableBranches.some((b) => b.id === branchId && branchMatchesAccount(row.supplier, b.accountId, next))) setBranchId(branches.find((b) => branchMatchesAccount(row.supplier, b.accountId, next))?.id ?? ""); }}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.name}</option>)}</select></div>
          <div><Label htmlFor="supplier-branch">Verified branch</Label><select id="supplier-branch" className="h-9 w-full rounded-md border border-input bg-background px-2" value={branchId} onChange={(e) => setBranchId(e.target.value)}>{availableBranches.map((b) => <option key={`${b.accountId ?? "all"}-${b.id}`} value={b.id}>{b.id} · {b.name}</option>)}</select></div>
          <div className="flex items-end"><Button type="button" disabled={!accountId || !branchId || !!busy} onClick={() => run("save", async () => { const result = await save$({ data: { companyId, supplier: row.supplier, environment, accountId, branchId } }); toast.success(result.message); })}>{busy === "save" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}Verify & save selection</Button></div>
        </div>}
        {row.verified && <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2"><p>Account: <span className="font-medium text-foreground">{row.accountId} · {row.accountName}</span></p><p>Branch: <span className="font-medium text-foreground">{row.branchId} · {row.branchName}</span></p></div>}
        {row.environment === "production" && row.verified && <label className="flex items-start gap-2 text-xs"><Checkbox checked={productionConfirmed} onCheckedChange={(v) => setProductionConfirmed(!!v)} />These are real production orders, not tests. SRS Hypercare/test orders must use the sandbox environment.</label>}
        <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant={row.submitEnabled ? "outline" : "default"} disabled={!row.canManage || !row.verified || !!busy || (!row.submitEnabled && row.submitMissing.length > 0) || (row.environment === "production" && !row.submitEnabled && !productionConfirmed)} onClick={() => run("submit", async () => { await supplierSetSubmitCall(submit$, { companyId, supplier: row.supplier, enabled: !row.submitEnabled, confirmProduction: productionConfirmed }); toast.success(row.submitEnabled ? "Supplier submission disabled" : "Supplier submission enabled"); })}>{row.submitEnabled ? "Disable submission" : "Enable submission"}</Button>{row.submitEnabled && <Badge>Submission enabled · {row.environmentLabel}</Badge>}</div>
        {!row.submitEnabled && row.submitMissing.length > 0 && <p className="text-xs text-muted-foreground">Submission remains off: {row.submitMissing.join(", ")}.</p>}
        {!row.canManage && <p className="text-xs text-muted-foreground">Only a company integration manager can change supplier connections or enable submission.</p>}
      </>}
    </div>
  </details>;
}

async function supplierSetSubmitCall(fn: ReturnType<typeof useServerFn<typeof supplierSetSubmit>>, data: { companyId: string; supplier: SupplierStatusRow["supplier"]; enabled: boolean; confirmProduction: boolean }) {
  await fn({ data });
}
