import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { useCrm } from "@/components/app/CrmContext";
import { portalState, progressUpdateText, type PortalState } from "@/lib/communications";
import { CheckCircle2, Circle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { demoPageMeta } from "@/lib/page-meta";
import { customerJobSeed, customerView, MILESTONES, type CustomerJob } from "@/lib/phase2";
import { useCompanyRecord } from "@/lib/company-records";


import { PageHead, Panel } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/customer-progress")({
  head: () => demoPageMeta("Customer Progress", "Share project milestones with homeowners — without exposing costs or margins."),
  component: CustomerProgress,
});

function CustomerProgress() {
  const { active, userId, displayName } = useCompany();
  const { leads } = useCrm();
  const [saved, setSaved] = useCompanyRecord<CustomerJob[]>("customer_jobs", active.isSandbox ? customerJobSeed : [], []);
  // Real companies: one row per CRM lead, with saved progress merged in.
  const jobs = useMemo<CustomerJob[]>(() => active.isSandbox ? saved : leads.map((l) => saved.find((j) => j.jobId === l.id) ?? { jobId: l.id, customer: l.name, address: l.address, reached: 0, share: { documents: false, invoices: false, appointments: false } }), [active.isSandbox, saved, leads]);
  const [preview, setPreview] = useState("");
  const [portal, setPortal] = useState<Record<string, PortalState>>({});
  const [posting, setPosting] = useState("");
  useEffect(() => { if (!preview && jobs[0]) setPreview(jobs[0].jobId); }, [jobs, preview]);
  const loadPortal = useCallback(async () => {
    const { data } = await supabase.from("homeowner_links").select("lead_rec_id,accepted_at,revoked_at,expires_at").eq("company_id", active.companyId);
    const by: Record<string, { accepted_at: string | null; revoked_at: string | null; expires_at: string | null }[]> = {};
    for (const r of data ?? []) (by[r.lead_rec_id] ??= []).push(r);
    setPortal(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, portalState(v)])));
  }, [active.companyId]);
  useEffect(() => { void loadPortal(); }, [loadPortal]);
  const set = (id: string, f: (j: CustomerJob) => CustomerJob) => setSaved((l) => { const base = jobs.find((j) => j.jobId === id); if (!base) return l; const next = f(base); return l.some((j) => j.jobId === id) ? l.map((j) => (j.jobId === id ? next : j)) : [...l, next]; });
  async function postUpdate(j: CustomerJob) {
    const text = progressUpdateText(j.reached);
    if (!text) return;
    setPosting(j.jobId);
    try {
      const room = await supabase.rpc("ensure_direct_room", { _company: active.companyId, _lead: j.jobId });
      if (room.error || !room.data) throw new Error(room.error?.message ?? "Customer chat could not be opened");
      const { error } = await supabase.from("room_messages").insert({ room_id: room.data as string, company_id: active.companyId, author_id: userId, author_name: displayName || active.name, author_side: "contractor", body: text });
      if (error) throw new Error(error.message);
      const p = portal[j.jobId] ?? "none";
      toast.success(p === "active" ? "Update posted. The customer will see it in their portal." : "Update saved to the customer chat. The customer has no active portal yet, so they won't see it until they accept a portal invitation. No email or text was sent.");
    } catch (e) { toast.error(`Update not posted: ${(e as Error).message}`); }
    finally { setPosting(""); }
  }
  const shown = jobs.find((j) => j.jobId === preview);
  const view = shown ? customerView(shown) : null;
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Customer Progress" sub="You choose what each customer sees. Costs, margins and commissions are never shared." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Contractor controls">
          <ul className="space-y-3">
            {jobs.map((j) => (
              <li key={j.jobId} className="rounded-md border border-border p-3 text-sm">
                <p className="font-semibold">{j.jobId} · {j.customer}</p>
                <p className="text-xs text-muted-foreground">Now: {MILESTONES[j.reached] ?? "Closed out"}{!active.isSandbox && <> · Portal: {({ none: "not invited", invited: "invited, not yet accepted", active: "active", expired: "invitation expired or revoked" } as const)[portal[j.jobId] ?? "none"]} · <Link className="underline" to="/dashboard/leads/$leadId" params={{ leadId: j.jobId }}>Manage portal access</Link></>}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={j.reached >= MILESTONES.length} onClick={() => { set(j.jobId, (x) => ({ ...x, reached: x.reached + 1 })); toast.success(`${j.customer}: "${MILESTONES[j.reached]}" marked done`); }}>Complete current step</Button>
                  {!active.isSandbox && <Button size="sm" disabled={j.reached === 0 || posting === j.jobId} onClick={() => void postUpdate(j)}>{posting === j.jobId ? "Posting…" : "Post update to customer"}</Button>}
                  {(["documents", "invoices", "appointments"] as const).map((k) => (
                    <label key={k} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={j.share[k]} onChange={(e) => set(j.jobId, (x) => ({ ...x, share: { ...x.share, [k]: e.target.checked } }))} />Share {k}</label>
                  ))}
                  <Button size="sm" variant="ghost" onClick={() => setPreview(j.jobId)}>Preview</Button>
                </div>
              </li>
            ))}
          </ul>
          {jobs.length === 0 && <p className="text-sm text-muted-foreground">No leads yet. Add a lead to track customer progress.</p>}
          <p className="mt-2 text-xs text-muted-foreground">Updates are posted in-app to the customer's project chat and portal. Email and text notifications are not sent from here; email the customer from the lead page once your mailbox is connected.</p>
        </Panel>
        {view && (
          <Panel title={`What the customer sees · ${view.address}`}>
            <ol className="space-y-1">{view.milestones.map((m) => <li key={m.name} className={`flex items-center gap-2 text-sm ${m.current ? "font-bold text-ink-primary" : m.done ? "" : "text-muted-foreground"}`}>{m.done ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4" />}{m.name}</li>)}</ol>
            <p className="mt-3 text-xs text-muted-foreground">Shared: {[view.documents && "documents", view.invoices && "invoices", view.appointments && "appointments"].filter(Boolean).join(", ") || "milestones only"}</p>
          </Panel>
        )}
      </div>
    </div>
  );
}
