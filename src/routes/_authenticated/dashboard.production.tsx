import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, CloudRain } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { demoPageMeta } from "@/lib/page-meta";
import { CREWS, detectConflicts, scheduleSeed, type SchedEvent } from "@/lib/phase2";
import { useCompanyRecord } from "@/lib/company-records";


import { PageHead, Panel } from "@/components/app/P2";
import { ProductionQueue } from "@/components/app/ProductionQueue";

export const Route = createFileRoute("/_authenticated/dashboard/production")({
  validateSearch: (search: Record<string, unknown>): { handoff?: string | undefined } => ({
    ...(typeof search["handoff"] === "string" ? { handoff: search["handoff"] } : {}),
  }),
  head: () => demoPageMeta("Production Schedule", "Review customer-agreed handoffs, installs, crews, deliveries and inspections with conflict detection."),
  component: Production,
});

function Production() {
  const { handoff } = Route.useSearch();
  const [events, setEvents] = useCompanyRecord<SchedEvent[]>("schedule", scheduleSeed, []);
  const [rain, setRain] = useState("2026-11-04");
  const [moving, setMoving] = useState<Record<string, string>>({});
  const conflicts = detectConflicts(events, CREWS);
  const days = [...new Set(events.map((e) => e.date))].sort();
  const bad = new Set(conflicts.flatMap((c) => c.ids));
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Production Schedule" sub="Review customer-agreed handoffs, then manage installs, crews, deliveries and inspections." />
      <ProductionQueue initialHandoff={handoff} />
      <Panel title={`Conflicts (${conflicts.length})`}>
        {conflicts.length ? <ul className="space-y-1">{conflicts.map((c) => <li key={c.text} className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle className="h-4 w-4" />{c.text}</li>)}</ul> : <p className="text-sm text-muted-foreground">No conflicts.</p>}
      </Panel>
      <Panel title="Weather watch">
        <p className="flex items-center gap-2 text-sm"><CloudRain className="h-4 w-4 text-ink-primary" />Sample forecast: rain likely on
          <Input type="date" aria-label="Rain date" value={rain} onChange={(e) => setRain(e.target.value)} className="h-8 w-40" />
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Jobs that day are flagged below. Nothing is moved until a manager approves.</p>
      </Panel>
      {days.map((d) => (
        <Panel key={d} title={d}>
          <ul className="space-y-2">
            {events.filter((e) => e.date === d).map((e) => (
              <li key={e.id} className={`flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm ${bad.has(e.id) ? "border-destructive" : "border-border"}`}>
                <Badge variant="outline">{e.kind}</Badge><b>{e.jobId}</b><span>{e.note}</span>{e.crew && <span className="text-muted-foreground">· {e.crew}</span>}
                {e.kind === "Delivery" && <span className="text-xs">{e.orderConfirmed ? "Order confirmed" : "Order not confirmed"}</span>}
                {e.date === rain && (e.kind === "Install" || e.kind === "Subcontractor") && <span className="text-xs font-semibold text-warning-ink">Rain risk</span>}
                <span className="ml-auto flex items-center gap-1">
                  <Input type="date" aria-label={`New date for ${e.id}`} className="h-7 w-36" value={moving[e.id] ?? ""} onChange={(x) => setMoving({ ...moving, [e.id]: x.target.value })} />
                  <Button size="sm" variant="outline" className="h-7" disabled={!moving[e.id]} onClick={() => { setEvents((l) => l.map((x) => (x.id === e.id ? { ...x, date: moving[e.id]! } : x))); toast.success(`${e.jobId} ${e.kind.toLowerCase()} moved to ${moving[e.id]}`); }}>Approve move</Button>
                  {e.kind === "Delivery" && !e.orderConfirmed && <Button size="sm" variant="ghost" className="h-7" onClick={() => setEvents((l) => l.map((x) => (x.id === e.id ? { ...x, orderConfirmed: true } : x)))}>Mark confirmed</Button>}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
