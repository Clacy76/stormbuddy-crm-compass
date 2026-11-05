import { createFileRoute, Link } from "@tanstack/react-router";
import { Ruler, Search, ArrowRight } from "lucide-react";
import { useCrm } from "@/components/app/CrmContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/dashboard/measurements")({
  validateSearch: (s: Record<string, unknown>) => ({ q: typeof s["q"] === "string" ? s["q"] : "" }),
  head: () => ({ meta: [
    { title: "Lead Roof Measurements · StormBuddy" },
    { name: "description", content: "Select a company lead to open its built-in roof measurement and saved reports." },
    { property: "og:title", content: "Lead Roof Measurements · StormBuddy" },
    { property: "og:description", content: "Roof measurements and saved reports inside your lead workspace." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Measurements,
});

function Measurements() {
  const { leads, loaded } = useCrm();
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const matches = leads.filter((lead) => `${lead.name} ${lead.address} ${lead.rep}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="space-y-4">
    <h1 className="flex items-center gap-2 font-display text-xl font-bold text-ink"><Ruler className="h-5 w-5" />Measurements</h1>
    <div className="relative max-w-xl"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Search leads for measurements" className="pl-9" placeholder="Search lead name, address or rep…" value={q} onChange={(e) => { void navigate({ search: { q: e.target.value }, replace: true, resetScroll: false }); }} /></div>
    <div className="divide-y divide-border border-y border-border">
      {!loaded ? <p className="py-8 text-sm text-muted-foreground">Loading leads…</p> : matches.length === 0 ? <div className="space-y-3 py-8"><p className="text-sm text-muted-foreground">{leads.length ? "No leads match this search." : "No leads available."}</p><Button variant="outline" asChild><Link to="/dashboard/leads">Open leads</Link></Button></div> : matches.map((lead) => <div key={lead.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="min-w-0"><p className="font-semibold text-ink">{lead.name}</p><p className="break-words text-sm text-muted-foreground">{lead.address}</p><div className="mt-1 flex flex-wrap items-center gap-2"><Badge variant="outline">{lead.status}</Badge><span className="text-xs text-muted-foreground">{lead.rep}</span></div></div>
        <Button variant="outline" asChild><Link to="/dashboard/leads/$leadId" params={{ leadId: lead.id }} search={{ measurements: true, measurementQuery: q }}><Ruler className="h-4 w-4" />Open measurement<ArrowRight className="h-4 w-4" /></Link></Button>
      </div>)}
    </div>
  </div>;
}
