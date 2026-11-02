import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Ruler } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { measureRoof } from "@/lib/measure.functions";
import { fmtPitch, fmtSqft, fmtSquares } from "@/lib/roof-math";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Tables } from "@/integrations/supabase/types";

type M = Tables<"roof_measurements">;

export function RoofMeasure({ companyId, leadId, address, canEdit }: { companyId: string; leadId: string; address: string; canEdit: boolean }) {
  const [list, setList] = useState<M[]>([]);
  const [busy, setBusy] = useState(false);
  const run = useServerFn(measureRoof);
  useEffect(() => {
    supabase.from("roof_measurements").select("*").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at", { ascending: false }).then(({ data }) => setList(data ?? []));
  }, [companyId, leadId]);
  const go = async () => {
    setBusy(true);
    try {
      const m = await run({ data: { companyId, leadRecId: leadId, address } });
      setList((p) => [m, ...p.filter((x) => x.id !== m.id)]);
      m.status === "done" ? toast.success("Roof measured") : toast.message(m.message ?? "No roof data");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Measurement failed"); }
    finally { setBusy(false); }
  };
  const last = list[0];
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-ink"><Ruler className="h-4 w-4" /> Roof measurement</h2>
        {canEdit && <Button size="sm" disabled={busy || !address} onClick={go}>{busy ? "Measuring…" : last ? "Measure again" : "Measure roof"}</Button>}
      </div>
      {!last && <p className="mt-2 text-sm text-muted-foreground">No measurement yet for {address || "this address"}.</p>}
      {last && last.status !== "done" && <p className="mt-2 text-sm text-muted-foreground">{last.message}</p>}
      {last && last.status === "done" && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Stat k="Roof area" v={`${fmtSqft(Number(last.sqft))} sq ft`} />
          <Stat k="Squares" v={fmtSquares(Number(last.squares))} />
          <Stat k={`With ${Number(last.waste_pct)}% waste`} v={fmtSquares(Number(last.squares_waste))} />
          <Stat k="Pitch" v={fmtPitch(Number(last.pitch_degrees))} />
          <Stat k="Roof faces" v={String(last.facets)} />
          <Stat k="Flat area" v={`${last.flat_pct}%`} />
          <Stat k="Photo date" v={last.imagery_date ?? "—"} />
          <Stat k="Measured" v={new Date(last.created_at).toLocaleDateString()} />
        </div>
      )}
      {list.length > 1 && <p className="mt-2 text-xs text-muted-foreground">{list.length - 1} earlier measurement{list.length > 2 ? "s" : ""} saved.</p>}
    </Card>
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => <div className="rounded-md bg-muted p-2"><p className="text-xs text-muted-foreground">{k}</p><p className="font-semibold">{v}</p></div>;
