import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getSupplementEvidence } from "@/lib/macy.functions";
import { selectedMeasurementText } from "@/lib/supplement-evidence";

/** Saved evidence for this supplement's own job/lead. Nothing is added to the analysis until the person presses a button here. */
export function SupplementEvidence({ supplementId, stamp, onUseMeasurements, onUseLocation }: {
  supplementId: string; stamp: string;
  onUseMeasurements: (text: string) => void; onUseLocation: (loc: { city: string; state: string }) => void;
}) {
  const load = useServerFn(getSupplementEvidence);
  const q = useQuery({ queryKey: ["supplement-evidence", supplementId, stamp], queryFn: () => load({ data: { supplementId } }) });
  if (q.isLoading) return <p className="text-xs text-muted-foreground">Checking saved evidence…</p>;
  if (q.isError || !q.data) return <p className="text-xs text-muted-foreground">Saved evidence couldn't be checked. You can still enter everything below.</p>;
  const ev = q.data;
  const text = selectedMeasurementText(ev, "all");
  return (
    <section aria-label="Saved evidence" className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
      <p className="flex items-center gap-1 text-sm font-semibold"><FileSearch className="h-4 w-4" />Saved evidence Stormy found{ev.linkedLead ? ` on ${ev.linkedLead.name || "the linked lead"}` : ""}</p>
      <p className="text-muted-foreground">{ev.linkNote} Nothing here is used until you choose it.</p>
      {ev.items.length > 0 && <ul className="space-y-1.5">{ev.items.map((i) => (
        <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <span className="min-w-0"><strong>{i.label}</strong><span className="block text-muted-foreground">Source: {i.source}. {i.limitation}</span></span>
          <Badge variant={i.sendable ? "secondary" : "outline"} className="shrink-0">{i.sendable ? "Readable text" : "Not examined"}</Badge>
        </li>))}</ul>}
      {(text || ev.location.city || ev.location.state) && <div className="flex flex-wrap gap-2">
        {text && <Button type="button" size="sm" variant="outline" onClick={() => onUseMeasurements(text)}>Use saved measurements</Button>}
        {(ev.location.city || ev.location.state) && <Button type="button" size="sm" variant="outline" onClick={() => onUseLocation(ev.location)}>Use saved city and state</Button>}
      </div>}
      {ev.missing.length > 0 && <div><p className="font-semibold">Still needed</p><ul className="ml-4 list-disc text-muted-foreground">{ev.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
    </section>
  );
}
