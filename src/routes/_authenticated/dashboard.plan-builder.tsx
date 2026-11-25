import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, DraftingCompass, FilePlus2 } from "lucide-react";
import { ConceptPlanEditor } from "@/components/app/ConceptPlanEditor";
import { useCompany } from "@/lib/company";
import { useCrm } from "@/components/app/CrmContext";
import { listConceptPlans } from "@/lib/concept-plan.functions";
import type { PlanSummary } from "@/lib/concept-plan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlanBuilderComingSoon } from "@/components/app/PlanBuilderAccess";

export const Route = createFileRoute("/_authenticated/dashboard/plan-builder")({
  validateSearch: (search: Record<string, unknown>): { plan?: string; lead?: string; new?: boolean } => ({
    ...(typeof search["plan"] === "string" && search["plan"] ? { plan: search["plan"] } : {}),
    ...(typeof search["lead"] === "string" && search["lead"] ? { lead: search["lead"] } : {}),
    ...(search["new"] === true || search["new"] === "true" || search["new"] === 1 || search["new"] === "1" ? { new: true } : {}),
  }),
  head: () => ({ meta: [
    { title: "Plan Builder · StormBuddy" },
    { name: "description", content: "Draw tenant-secured home, multi-story commercial and tower concept plans with searchable floors, exact dimensions, openings and scaled PDF export." },
    { property: "og:title", content: "Plan Builder · StormBuddy" },
    { property: "og:description", content: "Concept drawings for customer review and estimating inside StormBuddy CRM." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PlanBuilderPage,
});

function PlanBuilderPage() {
  const { active, isSuperAdmin } = useCompany(), { leads } = useCrm();
  const { plan, lead, new: creating } = Route.useSearch(), navigate = Route.useNavigate();
  const plans = useQuery({ queryKey: ["concept-plans", active.companyId], queryFn: () => listConceptPlans({ data: { companyId: active.companyId } }), enabled: isSuperAdmin && !plan && !lead && !creating });
  const editing = !!plan || !!lead || !!creating;
  if (!isSuperAdmin) return <PlanBuilderComingSoon />;
  return <div className={editing ? "space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:space-y-0 lg:gap-4 lg:overflow-hidden" : "space-y-4"}>
    <div className="flex flex-wrap items-start justify-between gap-3 lg:shrink-0"><div><h1 className="flex items-center gap-2 font-display text-xl font-bold text-ink"><DraftingCompass className="h-6 w-6 text-primary" />Plan Builder</h1><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Home additions, multi-story commercial buildings and tower concept drawings for customer review and estimating. Search and edit project-defined floors independently; exact dimensions and underlay calibration still require field verification. These are not structural, code or construction documents.</p></div>{!editing && <Button asChild><Link to="/dashboard/plan-builder" search={{ new: true }}><FilePlus2 className="h-4 w-4" />New blank plan</Link></Button>}</div>
    {editing ? <ConceptPlanEditor key={plan ?? lead ?? "new"} {...(plan ? { planId: plan } : {})} {...(lead ? { leadId: lead } : {})} onCreated={(planId) => void navigate({ search: { plan: planId }, replace: true })} /> : <>
      {plans.isLoading && <Card className="p-6 text-sm text-muted-foreground">Loading recent plans…</Card>}
      {plans.error && <Card className="border-destructive/40 p-4 text-sm text-destructive">{plans.error.message}</Card>}
      {!plans.isLoading && !plans.data?.length && <Card className="flex flex-col items-center gap-3 border-dashed p-10 text-center"><DraftingCompass className="h-10 w-10 text-muted-foreground" /><div><h2 className="font-display text-lg font-bold">Start with a blank plan</h2><p className="mt-1 text-sm text-muted-foreground">No lead is required. You can associate an authorized customer and property later.</p></div><Button asChild><Link to="/dashboard/plan-builder" search={{ new: true }}><FilePlus2 className="h-4 w-4" />New blank plan</Link></Button></Card>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{plans.data?.map((item) => {
        const summary = item.latest_summary as unknown as Partial<PlanSummary>, linked = leads.find((lead) => lead.id === item.lead_rec_id);
        return <Card key={item.id} className="p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-display text-base font-bold">{item.title}</h2><p className="mt-1 text-sm text-muted-foreground">{linked ? `${linked.name} · ${linked.address}` : item.lead_rec_id ? "Linked lead unavailable in your access" : "Standalone plan · no lead"}</p></div><span className="shrink-0 rounded bg-muted px-2 py-1 text-xs font-semibold">R{item.latest_revision}</span></div><dl className="mt-4 grid grid-cols-2 gap-2 text-sm"><div className="rounded bg-muted/40 p-2"><dt className="text-xs text-muted-foreground">Added area</dt><dd className="font-semibold">{Number(summary.addedAreaSqft ?? 0).toFixed(2)} sq ft</dd></div><div className="rounded bg-muted/40 p-2"><dt className="text-xs text-muted-foreground">Proposed walls</dt><dd className="font-semibold">{Number(summary.proposedWallFt ?? 0).toFixed(2)} ft</dd></div></dl><div className="mt-3 flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Updated {new Date(item.updated_at).toLocaleString()}</p><Button size="sm" variant="outline" asChild><Link to="/dashboard/plan-builder" search={{ plan: item.id }}>Open plan<ArrowRight className="h-4 w-4" /></Link></Button></div></Card>;
      })}</div>
    </>}
  </div>;
}
