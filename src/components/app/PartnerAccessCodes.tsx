import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { downloadPartnerPacket, SANDBOX_URL } from "@/lib/partner-packet";

type Code = { partner: string; code_hint: string | null; status: string; expires_at: string | null; max_workspaces: number | null; redemptions: number; last_used_at: string | null; rotated_at: string | null };
type Audit = { id: string; partner: string | null; action: string; at: string };
type Rep = { user_id: string; company_id: string; rep_name: string; created_at: string; partner?: string; via_partner_code?: boolean };
const NAMES: Record<string, string> = { QXO: "QXO", ABC: "ABC Supply", SRS: "SRS Distribution" };
const defaultExpiry = () => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

/** Reusable organization training codes. Raw codes are shown once after generation; only a hash is stored. */
export function PartnerAccessCodes({ reps, lastActive, onReset }: { reps: Rep[]; lastActive: (uid: string) => string | undefined; onReset: (company: string) => void }) {
  const [codes, setCodes] = useState<Code[]>([]); const [audit, setAudit] = useState<Audit[]>([]);
  const [shown, setShown] = useState<{ partner: string; code: string } | null>(null);
  const [limits, setLimits] = useState<Record<string, string>>({});
  const [expiries, setExpiries] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from("partner_access_codes").select("partner,code_hint,status,expires_at,max_workspaces,redemptions,last_used_at,rotated_at"),
      supabase.from("partner_access_audit").select("id,partner,action,at").order("at", { ascending: false }).limit(40),
    ]);
    const c = ((a.data ?? []) as Code[]).filter((x) => x.partner !== "QXO").sort((x, y) => ["ABC", "SRS"].indexOf(x.partner) - ["ABC", "SRS"].indexOf(y.partner));
    setCodes(c); setAudit((b.data ?? []) as Audit[]);
    setLimits(Object.fromEntries(c.map((x) => [x.partner, x.max_workspaces ? String(x.max_workspaces) : ""])));
    setExpiries(Object.fromEntries(c.map((x) => [x.partner, x.expires_at?.slice(0, 10) ?? defaultExpiry()])));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const saveConfig = async (partner: string, status: string) => {
    const raw = limits[partner]?.trim(); const max = raw ? Number(raw) : null;
    if (max !== null && (!Number.isInteger(max) || max < 1 || max > 1000)) { toast.error("Workspace limit must be 1–1000 or blank"); return false; }
    const day = expiries[partner]?.trim();
    const expiresAt = day ? new Date(`${day}T23:59:59.999Z`) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) { toast.error("Enter a valid expiry date"); return false; }
    const { error } = await supabase.rpc("configure_partner_code", { _partner: partner, _status: status, _max: max as number, _expires_at: expiresAt?.toISOString() as string });
    if (error) { toast.error(error.message); return false; }
    toast.success("Saved"); void load(); return true;
  };
  const rotate = async (p: string, had: boolean) => {
    if (had && !confirm(`Rotate the ${NAMES[p]} code? The old code stops working immediately. Existing rep workspaces keep working.`)) return;
    const { data, error } = await supabase.rpc("rotate_partner_code", { _partner: p });
    if (error || !data) return void toast.error(error?.message ?? "Could not generate code");
    if (!await saveConfig(p, "active")) return;
    setShown({ partner: p, code: data as string });
  };
  const setStatus = async (c: Code, status: string) => {
    if (status === "revoked" && !confirm(`Revoke ${NAMES[c.partner]}? The code is destroyed AND every workspace created with it is suspended.`)) return;
    await saveConfig(c.partner, status);
  };

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary" /><h2 className="font-bold">Partner Sandbox Access — reusable team codes</h2></div>
      <p className="text-xs text-muted-foreground">One controlled code per organization. Each colleague uses their own work email and gets a separate private training workspace with an owner role only in that demo company. Set an expiry and workspace limit to control forwarding; disable stops new redemptions, rotate replaces the code, and revoke also suspends workspaces created from it. The full code is shown only once — only a secure hash is stored. 5 wrong tries locks a login out for 15 minutes.</p>
      <div className="grid gap-3 md:grid-cols-3">
        {codes.map((c) => {
          const mine = reps.filter((r) => r.partner === c.partner && r.via_partner_code);
          return (
            <div key={c.partner} className="space-y-2 rounded-md border border-border p-3 text-sm" data-testid={`partner-code-${c.partner}`}>
              <div className="flex items-center justify-between"><span className="font-semibold">{NAMES[c.partner]}</span><Badge variant={c.status === "active" ? "default" : "secondary"}>{c.status}</Badge></div>
              <p className="font-mono">{c.code_hint ? `${c.partner}-••••••-…${c.code_hint}` : "No code yet"}</p>
              <dl className="grid grid-cols-2 gap-x-2 text-xs text-muted-foreground">
                <dt>Expires</dt><dd>{c.expires_at ? new Date(c.expires_at).toLocaleDateString() : "Never"}</dd>
                <dt>Workspaces made</dt><dd>{c.redemptions}{c.max_workspaces ? ` / ${c.max_workspaces}` : ""}</dd>
                <dt>Last used</dt><dd>{c.last_used_at ? new Date(c.last_used_at).toLocaleString() : "—"}</dd>
                <dt>Rotated</dt><dd>{c.rotated_at ? new Date(c.rotated_at).toLocaleDateString() : "—"}</dd>
              </dl>
              <Input aria-label={`${c.partner} workspace limit`} placeholder="Workspace limit (blank = none)" value={limits[c.partner] ?? ""} onChange={(e) => setLimits({ ...limits, [c.partner]: e.target.value })} />
              <label className="block text-xs text-muted-foreground">Expiry date (blank = never)<Input className="mt-1" type="date" aria-label={`${c.partner} expiry date`} value={expiries[c.partner] ?? ""} onChange={(e) => setExpiries({ ...expiries, [c.partner]: e.target.value })} /></label>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" onClick={() => void rotate(c.partner, !!c.code_hint)}>{c.code_hint ? "Rotate code" : "Generate code"}</Button>
                {c.code_hint && <Button size="sm" variant="outline" onClick={() => void setStatus(c, c.status === "active" ? "disabled" : "active")}>{c.status === "active" ? "Disable" : "Enable"}</Button>}
                {c.code_hint && <Button size="sm" variant="outline" onClick={() => void setStatus(c, c.status)}>Save controls</Button>}
                {c.code_hint && <Button size="sm" variant="destructive" onClick={() => void setStatus(c, "revoked")}>Revoke</Button>}
              </div>
              <div className="border-t border-border pt-2 text-xs">{mine.length ? mine.map((r) => { const l = lastActive(r.user_id); return <div key={r.user_id} className="flex items-center justify-between gap-2 py-0.5"><span>{r.rep_name} · {l ? new Date(l).toLocaleDateString() : "no activity"}</span><Button size="sm" variant="ghost" className="h-6 px-1" onClick={() => onReset(r.company_id)}><RotateCcw className="h-3 w-3" />Reset</Button></div>; }) : <span className="text-muted-foreground">No rep workspaces yet.</span>}</div>
            </div>
          );
        })}
      </div>
      <details className="text-xs"><summary className="cursor-pointer font-medium">Access audit log ({audit.length})</summary><div className="mt-2 divide-y divide-border">{audit.map((a) => <div key={a.id} className="flex gap-3 py-1"><span className="w-40 text-muted-foreground">{new Date(a.at).toLocaleString()}</span><span>{a.partner ?? "—"}</span><span>{a.action}</span></div>)}</div></details>
      <Dialog open={!!shown} onOpenChange={(o) => !o && setShown(null)}>
        <DialogContent><DialogHeader><DialogTitle>{shown && NAMES[shown.partner]} training code</DialogTitle><DialogDescription>Copy it now and share it only with authorized partner colleagues. It will not be shown again — rotate to get a new one.</DialogDescription></DialogHeader>
          <div className="flex items-center gap-2"><code className="flex-1 rounded bg-muted p-3 font-mono text-sm">{shown?.code}</code><Button size="icon" variant="outline" aria-label="Copy code" onClick={() => { void navigator.clipboard.writeText(shown?.code ?? ""); toast.success("Copied"); }}><Copy /></Button></div>
          <p className="text-xs text-muted-foreground">Sandbox address: {SANDBOX_URL}</p>
          <Button onClick={() => shown && void downloadPartnerPacket(shown.partner, shown.code)}>Download onboarding packet (PDF, includes this code)</Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
