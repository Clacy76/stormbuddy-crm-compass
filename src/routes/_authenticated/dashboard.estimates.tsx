import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, ArrowRight, DraftingCompass, FilePlus2, FileText, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { EstimateBuilder, type EstimateRecord } from "@/components/app/EstimateBuilder";
import { BusinessDocumentEmail } from "@/components/app/BusinessDocumentEmail";
import { useCrm } from "@/components/app/CrmContext";
import { usePerms } from "@/lib/dash-role";
import { useCompany } from "@/lib/company";
import { supabase } from "@/integrations/supabase/client";
import { estimateCanComplete, estimateToPlainText, estimateTotals, normalizeEstimateDetails, proposalDetailsFromEstimate, proposalTransferMatches, type EstimateDetails } from "@/lib/estimate-builder";
import { usd } from "@/lib/demo-data";
import { normalizeAddress } from "@/lib/field-intake";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getConceptPlanEstimateSource } from "@/lib/concept-plan.functions";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/dashboard/estimates")({
  head: () => ({ meta: [
    { title: "Guided Estimates · StormBuddy" },
    { name: "description", content: "Complete a guided lead-linked estimate checklist, save and resume drafts, review totals, then explicitly create a proposal." },
    { property: "og:title", content: "Guided Estimates · StormBuddy" },
    { property: "og:description", content: "Guided roof and exterior estimates with server-checked completion inside StormBuddy CRM." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: (search: Record<string, unknown>): { new?: boolean; lead?: string; open?: string; q?: string; plan?: string; revision?: number } => ({
    ...(search["new"] === true || search["new"] === "true" || search["new"] === 1 || search["new"] === "1" ? { new: true } : {}),
    ...(typeof search["lead"] === "string" && search["lead"] ? { lead: search["lead"] } : {}),
    ...(typeof search["open"] === "string" && search["open"] ? { open: search["open"] } : {}),
    ...(typeof search["q"] === "string" ? { q: search["q"] } : {}),
    ...(typeof search["plan"] === "string" && search["plan"] ? { plan: search["plan"] } : {}),
    ...(Number(search["revision"]) > 0 ? { revision: Math.floor(Number(search["revision"])) } : {}),
  }),
  component: EstimatesPage,
});

const street = (address: string) => normalizeAddress(address.split(",")[0] ?? address);

function EstimatesPage() {
  const { active, userId } = useCompany();
  const { leads, jobs, loaded } = useCrm();
  const perms = usePerms();
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const { new: creating, lead: leadParam, open: openParam, q = "", plan: planParam, revision: revisionParam } = Route.useSearch();
  const [selectorQuery, setSelectorQuery] = useState(q);
  const companyId = active.companyId;
  const canCreate = perms("proposals", "create") !== "none";

  const estimatesQuery = useQuery({
    queryKey: ["estimates", companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("estimates").select("*").eq("company_id", companyId).order("updated_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({ ...row, details: normalizeEstimateDetails(row.details as unknown as EstimateDetails) })) as EstimateRecord[];
    },
  });

  const createProposal = useMutation({
    mutationFn: async (estimate: EstimateRecord) => {
      if (estimate.status !== "completed" || !estimateCanComplete(estimate.details)) throw new Error("Open the estimate, resolve every applicable checklist item and explicitly complete the human review first.");
      if (!proposalTransferMatches(estimate.details)) throw new Error("Estimate totals could not be preserved. Reopen and review the draft first.");
      const lead = leads.find((item) => item.id === estimate.lead_rec_id);
      if (!lead) throw new Error("The linked lead is not available in your current access.");
      const details = proposalDetailsFromEstimate(estimate.details);
      const total = estimateTotals(estimate.details).total;
      const { data, error } = await supabase.from("proposals").insert({
        company_id: companyId,
        created_by: userId,
        address: lead.address,
        customer: lead.name,
        lead_rec_id: lead.id,
        source_estimate_id: estimate.id,
        summary: `${details.title} · ${usd(total)}`,
        body: estimateToPlainText(estimate.details, usd),
        details: details as never,
      }).select("id").single();
      if (error) throw new Error(error.message);
      return { proposalId: data.id, leadId: lead.id };
    },
    onSuccess: ({ proposalId, leadId }) => {
      toast.success("Proposal created from estimate · not sent or signed");
      void queryClient.invalidateQueries({ queryKey: ["proposals", companyId] });
      void navigate({ to: "/dashboard/proposals", search: { open: proposalId, lead: leadId } });
    },
    onError: (error: Error) => toast.error(`Could not create proposal: ${error.message}`),
  });

  const estimates = estimatesQuery.data ?? [];
  const selectedEstimate = openParam ? estimates.find((estimate) => estimate.id === openParam) : undefined;
  const selectedLeadId = selectedEstimate?.lead_rec_id ?? (creating ? leadParam : undefined);
  const selectedLead = selectedLeadId ? leads.find((lead) => lead.id === selectedLeadId) : undefined;
  const selectedJob = selectedLead ? jobs.find((job) => street(job.address) === street(selectedLead.address)) : undefined;
  const showBuilder = Boolean(selectedLead && (creating || selectedEstimate));
  const planSourceQuery = useQuery({
    queryKey: ["concept-plan-estimate", companyId, planParam, revisionParam, selectedLeadId],
    queryFn: () => getConceptPlanEstimateSource({ data: { companyId, planId: planParam!, revision: revisionParam!, leadRecId: selectedLeadId! } }),
    enabled: Boolean(creating && !selectedEstimate && planParam && revisionParam && selectedLeadId),
  });
  const matches = leads.filter((lead) => `${lead.name} ${lead.address} ${lead.rep}`.toLowerCase().includes(selectorQuery.trim().toLowerCase()));

  const backToList = () => void navigate({ search: {}, replace: false });

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div><h1 className="font-display text-xl font-bold text-ink">Estimates</h1><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Saved draft estimates stay separate from customer proposals and signed agreements. Measure, edit material and labor, then choose when to create a proposal.</p></div>
      {!showBuilder && canCreate && <Button asChild><Link to="/dashboard/estimates" search={{ new: true }}><Plus className="h-4 w-4" />Create Estimate</Link></Button>}
    </div>

    {showBuilder && selectedLead ? <>
      <div className="flex flex-wrap items-center justify-between gap-2"><Button variant="ghost" size="sm" onClick={backToList}><ArrowLeft className="h-4 w-4" />Back to estimates</Button><Button variant="outline" size="sm" asChild><Link to="/dashboard/plan-builder" search={{ lead: selectedLead.id }}><DraftingCompass className="h-4 w-4" />Open Plan Builder</Link></Button></div>
      {planSourceQuery.isLoading && <p className="rounded bg-muted/40 p-3 text-sm text-muted-foreground">Loading the saved plan revision for review…</p>}
      {planSourceQuery.error && <p className="rounded bg-destructive/10 p-3 text-sm text-destructive">{planSourceQuery.error.message}</p>}
      <EstimateBuilder key={`${selectedLead.id}:${selectedEstimate?.id ?? "new"}`} leadId={selectedLead.id} jobId={selectedEstimate?.job_rec_id ?? selectedJob?.id ?? null} who={{ customer: selectedLead.name, address: selectedLead.address }} {...(selectedEstimate ? { estimate: selectedEstimate } : {})} {...(planSourceQuery.data ? { planSource: planSourceQuery.data } : {})} onCancel={backToList} onSaved={(saved) => {
        queryClient.setQueryData<EstimateRecord[]>(["estimates", companyId], (current) => [saved, ...(current ?? []).filter((item) => item.id !== saved.id)]);
        void queryClient.invalidateQueries({ queryKey: ["estimates", companyId] });
        void navigate({ search: { open: saved.id }, replace: false });
      }} />
      {selectedEstimate && <section className="rounded-lg border border-border bg-card p-4"><h2 className="font-display font-bold">Next step is optional</h2><p className="mt-1 text-sm text-muted-foreground">{selectedEstimate.status === "completed" ? "The reviewed estimate is complete. Create a customer proposal only when you choose; items and totals transfer without sending, signing, invoicing or charging." : "Drafts cannot become proposals. Finish every applicable checklist item and the explicit human review first."}</p><Button className="mt-3" disabled={!canCreate || createProposal.isPending || selectedEstimate.status !== "completed" || !estimateCanComplete(selectedEstimate.details)} onClick={() => createProposal.mutate(selectedEstimate)}><FilePlus2 className="h-4 w-4" />{createProposal.isPending ? "Creating proposal…" : "Create Proposal from Completed Estimate"}</Button></section>}
      {selectedEstimate && <BusinessDocumentEmail companyId={companyId} kind="estimate" id={selectedEstimate.id} recipient={selectedLead.email ?? ""} />}
    </> : creating ? <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="font-display text-lg font-bold">Pick a lead for the estimate</h2><p className="mt-1 text-sm text-muted-foreground">The estimate builder opens immediately with this customer and property.</p>
      <div className="relative mt-4 max-w-xl"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search leads for estimate" className="pl-9" placeholder="Search lead name, address or rep…" value={selectorQuery} onChange={(event) => setSelectorQuery(event.target.value)} /></div>
      <div className="mt-3 divide-y divide-border border-y border-border">
        {!loaded ? <p className="py-8 text-sm text-muted-foreground">Loading leads…</p> : matches.length === 0 ? <div className="space-y-3 py-8"><p className="text-sm text-muted-foreground">{leads.length ? "No leads match this search." : "No leads are available in your access."}</p><Button variant="outline" asChild><Link to="/dashboard/leads">Open leads</Link></Button></div> : matches.map((lead) => <div key={lead.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="font-semibold text-ink">{lead.name}</p><p className="break-words text-sm text-muted-foreground">{lead.address}</p></div><Button asChild><Link to="/dashboard/estimates" search={{ new: true, lead: lead.id, q: selectorQuery }}>Start estimate<ArrowRight className="h-4 w-4" /></Link></Button></div>)}
      </div>
    </section> : <>
      {openParam && !estimatesQuery.isLoading && !selectedEstimate && <p className="rounded bg-destructive/10 px-3 py-2 text-sm text-destructive">This estimate was not found or is not available in your access.</p>}
      {estimatesQuery.isLoading && <p className="text-sm text-muted-foreground">Loading estimates…</p>}
      {estimatesQuery.error && <p className="rounded bg-destructive/10 px-3 py-2 text-sm text-destructive">{estimatesQuery.error.message}</p>}
      {!estimatesQuery.isLoading && !estimates.length && <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center"><FileText className="h-8 w-8 text-muted-foreground" /><p className="text-sm text-muted-foreground">No saved estimates yet. Create one from a lead to begin.</p></div>}
      <ul className="flex flex-col gap-3">{estimates.map((estimate) => {
        const lead = leads.find((item) => item.id === estimate.lead_rec_id);
        const total = estimateTotals(estimate.details).total;
        return <li key={estimate.id} className="rounded-lg border border-border bg-card p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-display text-base font-bold text-ink">{estimate.title}</p><Badge variant="outline">{estimate.status === "completed" ? "Completed · reviewed" : "Draft estimate"}</Badge></div><p className="mt-1 text-sm font-medium">{lead?.name ?? "Linked lead"} · {lead?.address ?? "Lead details unavailable"}</p><p className="mt-1 text-xs text-muted-foreground">Updated {new Date(estimate.updated_at).toLocaleString()}{estimate.job_rec_id ? ` · Job ${estimate.job_rec_id}` : ""}</p></div><p className="font-display text-xl font-bold">{usd(total)}</p></div><div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" size="sm" asChild><Link to="/dashboard/estimates" search={{ open: estimate.id }}><Pencil className="h-4 w-4" />{estimate.status === "completed" ? "Review / revise" : "Resume checklist"}</Link></Button><Button size="sm" disabled={!canCreate || createProposal.isPending || estimate.status !== "completed" || !estimateCanComplete(estimate.details)} onClick={() => createProposal.mutate(estimate)}><FilePlus2 className="h-4 w-4" />{estimate.status === "completed" ? "Create Proposal from Estimate" : "Complete review before proposal"}</Button></div></li>;
      })}</ul>
    </>}
  </div>;
}
