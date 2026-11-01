import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { demoPageMeta } from "@/lib/page-meta";
import { money } from "@/lib/finance-data";
import { campaignSeed, campaignStats, type Campaign } from "@/lib/phase2";
import { useCompanyRecord, recordAccess } from "@/lib/company-records";
import { useDashRole } from "@/lib/dash-role";
import { Restricted } from "@/components/app/P2";
import { Kpi, PageHead, Panel, pct } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/campaigns")({
  head: () => demoPageMeta("Storm Campaigns", "Track each storm from doors knocked to contracts signed and cash collected."),
  component: Campaigns,
});

function Campaigns() {
  const [list, setList] = useCompanyRecord<Campaign[]>("campaigns", campaignSeed);
  const [name, setName] = useState(""); const [date, setDate] = useState(""); const [area, setArea] = useState("");
  const add = () => {
    if (!name || !date || !area) { toast.error("Name, storm date and territory are required"); return; }
    setList([...list, { id: `SC-${list.length + 1}`, name, stormDate: date, territory: area, reps: [], canvassed: 0, contacts: 0, leads: 0, inspections: 0, proposals: 0, contracts: 0, contractValue: 0, collected: 0, expenses: null, grossProfit: null }]);
    setName(""); setDate(""); setArea(""); toast.success("Campaign created");
  };
  const territories = Object.values(list.reduce<Record<string, { t: string; leads: number; insp: number; contracts: number; value: number; cash: number }>>((m, c) => {
    const r = (m[c.territory] ??= { t: c.territory, leads: 0, insp: 0, contracts: 0, value: 0, cash: 0 });
    r.leads += c.leads; r.insp += c.inspections; r.contracts += c.contracts; r.value += c.contractValue; r.cash += c.collected; return m;
  }, {}));
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Storm Campaigns" sub="Contract value is not collected revenue — both are shown separately." />
      <Panel title="New campaign">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Campaign name" placeholder="Campaign name" value={name} onChange={(e) => setName(e.target.value)} className="w-56" />
          <Input aria-label="Storm date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
          <Input aria-label="Territory" placeholder="Territory" value={area} onChange={(e) => setArea(e.target.value)} className="w-48" />
          <Button onClick={add}>Create</Button>
        </div>
      </Panel>
      {list.map((c) => {
        const s = campaignStats(c);
        return (
          <Panel key={c.id} title={`${c.name} · ${c.territory} · ${c.stormDate}`}>
            <p className="text-xs text-muted-foreground">Reps: {c.reps.join(", ") || "none assigned"}</p>
            <p className="mt-1 text-sm">Canvassed {c.canvassed} → contacts {c.contacts} → leads {c.leads} → inspections {c.inspections} → proposals {c.proposals} → contracts {c.contracts}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Kpi label="Lead → inspection" value={pct(s.leadToInspection)} />
              <Kpi label="Inspection → contract" value={pct(s.inspectionToContract)} />
              <Kpi label="Contract value" value={money(c.contractValue)} note={`Avg ${money(s.avgContract)}`} />
              <Kpi label="Cash collected" value={money(c.collected)} />
              <Kpi label="Campaign costs" value={c.expenses === null ? "Not entered" : money(c.expenses)} />
              <Kpi label="Est. return" value={s.roi === null ? "Needs costs" : pct(s.roi)} />
            </div>
          </Panel>
        );
      })}
      <Panel title="Territory comparison">
        <Table>
          <TableHeader><TableRow><TableHead>Territory</TableHead><TableHead>Leads</TableHead><TableHead>Inspections</TableHead><TableHead>Contracts</TableHead><TableHead>Contract value</TableHead><TableHead>Collected</TableHead></TableRow></TableHeader>
          <TableBody>{territories.map((r) => <TableRow key={r.t}><TableCell>{r.t}</TableCell><TableCell>{r.leads}</TableCell><TableCell>{r.insp}</TableCell><TableCell>{r.contracts}</TableCell><TableCell>{money(r.value)}</TableCell><TableCell>{money(r.cash)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </Panel>
    </div>
  );
}
