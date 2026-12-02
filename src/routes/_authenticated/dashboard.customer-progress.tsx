import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { useCrm } from "@/components/app/CrmContext";
import { portalState, type PortalState } from "@/lib/communications";
import { completeCurrentStage, customerProgress, customerStages, defaultRoadmap, normalizeRoadmap, roadmapStatusText, type RoadmapStage } from "@/lib/roadmap";
import { Button } from "@/components/ui/button";
import { demoPageMeta } from "@/lib/page-meta";
import type { Json } from "@/integrations/supabase/types";
import { PageHead, Panel } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/customer-progress")({
  head: () => demoPageMeta("Customer Progress", "Save and share the same project roadmap shown in the customer portal, without exposing costs or margins."),
  component: CustomerProgress,
});

type RoadmapRow = { lead_rec_id: string; stages: unknown };

function CustomerProgress() {
  const { active, userId, displayName } = useCompany();
  const { leads } = useCrm();
  const [selected, setSelected] = useState("");
  const [roadmaps, setRoadmaps] = useState<Record<string, RoadmapStage[]>>({});
  const [portal, setPortal] = useState<Record<string, PortalState>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [posting, setPosting] = useState(false);

  useEffect(() => { if (!selected && leads[0]) setSelected(leads[0].id); }, [leads, selected]);
  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    const [roadmapResult, portalResult] = await Promise.all([
      supabase.from("project_roadmaps").select("lead_rec_id,stages").eq("company_id", active.companyId),
      supabase.from("homeowner_links").select("lead_rec_id,accepted_at,revoked_at,expires_at").eq("company_id", active.companyId),
    ]);
    if (roadmapResult.error || portalResult.error) {
      setLoadError(`Customer progress could not be loaded: ${roadmapResult.error?.message ?? portalResult.error?.message ?? "check your permissions"}`);
      setLoading(false); return;
    }
    setRoadmaps(Object.fromEntries((roadmapResult.data as RoadmapRow[] ?? []).map((row) => [row.lead_rec_id, normalizeRoadmap(row.stages)])));
    const by: Record<string, { accepted_at: string | null; revoked_at: string | null; expires_at: string | null }[]> = {};
    for (const row of portalResult.data ?? []) (by[row.lead_rec_id] ??= []).push(row);
    setPortal(Object.fromEntries(Object.entries(by).map(([id, rows]) => [id, portalState(rows)])));
    setLoading(false);
  }, [active.companyId]);
  useEffect(() => { setRoadmaps({}); setPortal({}); void load(); }, [load]);

  const lead = leads.find((item) => item.id === selected);
  const stages = useMemo(() => selected ? roadmaps[selected] ?? defaultRoadmap() : [], [roadmaps, selected]);
  const visibleStages = customerStages(stages);
  const allDone = stages.every((stage) => stage.status === "done" || stage.status === "skipped");

  const saveStages = async (next: RoadmapStage[], successMessage: string) => {
    if (!lead) return false;
    setSaving(true);
    const { error } = await supabase.from("project_roadmaps").upsert({ company_id: active.companyId, lead_rec_id: lead.id, stages: next as unknown as NonNullable<Json>, updated_by: userId, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) { toast.error(`Progress was not saved: ${error.message}`); return false; }
    setRoadmaps((current) => ({ ...current, [lead.id]: next }));
    toast.success(successMessage);
    return true;
  };

  const postUpdate = async () => {
    if (!lead) return;
    const text = roadmapStatusText(stages);
    if (!text) { toast.error("Complete a roadmap step before posting an update."); return; }
    setPosting(true);
    try {
      const room = await supabase.rpc("ensure_direct_room", { _company: active.companyId, _lead: lead.id });
      if (room.error || !room.data) throw new Error(room.error?.message ?? "Customer chat could not be opened");
      const { error } = await supabase.from("room_messages").insert({ room_id: room.data as string, company_id: active.companyId, author_id: userId, author_name: displayName || active.name, author_side: "contractor", body: text });
      if (error) throw new Error(error.message);
      const state = portal[lead.id] ?? "none";
      toast.success(state === "active" ? "Update posted to the customer's project chat and portal." : "Update posted to project chat. The customer has no active portal; no email or text was sent.");
    } catch (error) { toast.error(`Update not posted: ${(error as Error).message}`); }
    finally { setPosting(false); }
  };

  return <div className="flex flex-col gap-4">
    <PageHead title="Customer Progress" sub="This is the same saved roadmap used by the customer portal. Costs, margins, commissions, documents and invoices are never shared by this page." />
    {loadError && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{loadError}</p>}
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Panel title="Customers">
        <div className="grid gap-1">{leads.map((item) => <Button key={item.id} variant={selected === item.id ? "secondary" : "ghost"} className="h-auto justify-start whitespace-normal text-left" onClick={() => setSelected(item.id)}><span><span className="block font-medium">{item.name}</span><span className="block text-xs text-muted-foreground">{item.address}</span></span></Button>)}</div>
        {!loading && leads.length === 0 && <p className="text-sm text-muted-foreground">No accessible leads yet. Add a lead to track customer progress.</p>}
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        {lead && <Panel title={`Roadmap · ${lead.name}`}>
          <p className="mb-3 text-xs text-muted-foreground">Portal: {({ none: "not invited", invited: "invited, not yet accepted", active: "active", expired: "invitation expired or revoked" } as const)[portal[lead.id] ?? "none"]} · <Link className="underline" to="/dashboard/leads/$leadId" params={{ leadId: lead.id }}>Manage portal access</Link></p>
          <ol className="space-y-2">{stages.map((stage) => <li key={stage.id} className="flex items-center gap-2 rounded-md border border-border p-2 text-sm">
            {stage.status === "done" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <Circle className="h-4 w-4 shrink-0" />}
            <span className={stage.status === "current" ? "flex-1 font-bold text-ink-primary" : "flex-1"}>{stage.label}<span className="ml-1 text-xs text-muted-foreground">({stage.status})</span></span>
            <Button size="icon" variant="ghost" aria-label={`${stage.visible ? "Hide" : "Show"} ${stage.label} for customer`} disabled={saving} onClick={() => void saveStages(stages.map((item) => item.id === stage.id ? { ...item, visible: !item.visible } : item), "Customer visibility saved")}>{stage.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</Button>
          </li>)}</ol>
          <div className="mt-3 flex flex-wrap gap-2"><Button disabled={saving || allDone} onClick={() => { const next = completeCurrentStage(stages); void saveStages(next, `${lead.name}: roadmap step completed`); }}>{saving ? "Saving…" : allDone ? "Roadmap complete" : "Complete current step"}</Button><Button variant="outline" disabled={posting || saving} onClick={() => void postUpdate()}>{posting ? "Posting…" : "Post update to customer"}</Button></div>
          <p className="mt-3 text-xs text-muted-foreground">Updates are in-app messages, not email or text. Share individual documents and photos from the lead’s actual portal controls; this page has no bulk invoice-sharing switch.</p>
        </Panel>}
        {lead && <Panel title={`Customer preview · ${customerProgress(stages)}% complete`}>
          <p className="mb-3 text-xs text-muted-foreground">{lead.address}</p>
          <ol className="space-y-2">{visibleStages.map((stage) => <li key={stage.id} className={`flex items-center gap-2 text-sm ${stage.status === "current" ? "font-bold text-ink-primary" : stage.status === "upcoming" ? "text-muted-foreground" : ""}`}>{stage.status === "done" ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4" />}{stage.label}</li>)}</ol>
          {visibleStages.length === 0 && <p className="text-sm text-muted-foreground">All stages are hidden from this customer.</p>}
        </Panel>}
      </div>
    </div>
  </div>;
}
