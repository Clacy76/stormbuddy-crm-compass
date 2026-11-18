import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock, MapPin, Navigation } from "lucide-react";
import { toast } from "sonner";
import { CollapseSection } from "./CollapseSection";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getPersonalRouteWorkspace, makePersonalRouteStopNext } from "@/lib/screenshot-lead.functions";
import { localDateKey, navigationUrls, nextRouteStop, orderedRouteStops } from "@/lib/screenshot-lead";
import { openExternal } from "@/lib/mobile";
import { usePerms } from "@/lib/dash-role";

export function PersonalRoutePanel({ companyId }: { companyId: string }) {
  const today = localDateKey();
  const queryClient = useQueryClient();
  const load = useServerFn(getPersonalRouteWorkspace);
  const makeNext = useServerFn(makePersonalRouteStopNext);
  const canViewLeads = usePerms()("leads", "view") !== "none";
  const [busy, setBusy] = useState<string | null>(null);
  const workspace = useQuery({ queryKey: ["personal-route", companyId, today], queryFn: () => load({ data: { companyId, routeDate: today } }), enabled: canViewLeads });
  const stops = orderedRouteStops(workspace.data?.stops ?? []);
  const next = nextRouteStop(stops);
  const open = async (provider: "google" | "waze", stop = next) => {
    if (!stop) return;
    try { await openExternal(navigationUrls(stop)[provider]); } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Navigation could not be opened"); }
  };
  const chooseNext = async (stopId: string) => {
    setBusy(stopId);
    try { await makeNext({ data: { companyId, stopId } }); await queryClient.invalidateQueries({ queryKey: ["personal-route", companyId, today] }); toast.success("Next flexible stop updated; fixed appointment times stayed unchanged"); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "Next stop could not be changed"); }
    finally { setBusy(null); }
  };
  if (!canViewLeads) return null;
  return <CollapseSection title="My route & follow-ups" className="rounded-lg border border-border bg-card p-4" headingClassName="text-base">
    <p className="mt-1 text-xs text-muted-foreground">Your private route for {today}. Team-plan audiences and published appointments are not changed.</p>
    {workspace.isPending ? <p className="mt-3 text-sm text-muted-foreground">Loading your route…</p> : workspace.isError ? <div role="alert" className="mt-3"><p className="text-sm text-destructive">Your route could not be loaded.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => void workspace.refetch()}>Try again</Button></div> : <>
      {next && <div className="mt-3 rounded-md border border-primary/30 bg-primary/5 p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">Next stop</p><p className="mt-1 font-semibold">{next.customer_name}</p><p className="text-sm text-muted-foreground">{next.address}{next.fixed_time ? ` · Fixed ${next.fixed_time.slice(0, 5)}` : ""}</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" onClick={() => void open("google")}><Navigation className="h-4 w-4" />Google Maps</Button><Button size="sm" variant="outline" onClick={() => void open("waze")}>Waze</Button></div></div>}
      {!stops.length && <p className="mt-3 rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No personal stops yet. Use Add Lead → From Screenshot to save and route a verified property.</p>}
      {stops.length > 0 && <ol className="mt-3 space-y-2">{stops.map((stop) => <li key={stop.id} className="rounded-md border border-border p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="flex flex-wrap items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-primary" />{stop.customer_name}{stop.is_next && <Badge>Next</Badge>}{stop.fixed_time && <Badge variant="secondary">Fixed {stop.fixed_time.slice(0, 5)}</Badge>}</p><p className="mt-1 text-sm text-muted-foreground">{stop.address}</p></div><div className="flex flex-wrap gap-1"><Button size="sm" variant="ghost" onClick={() => void open("google", stop)}>Google</Button><Button size="sm" variant="ghost" onClick={() => void open("waze", stop)}>Waze</Button>{!stop.fixed_time && !stop.is_next && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void chooseNext(stop.id)}>{busy === stop.id ? "Saving…" : "Make next"}</Button>}</div></div></li>)}</ol>}
      <div className="mt-4 border-t border-border pt-3"><p className="flex items-center gap-2 text-sm font-semibold"><CalendarClock className="h-4 w-4" />Personal follow-up reminders</p>{workspace.data?.reminders.length ? <ul className="mt-2 space-y-2">{workspace.data.reminders.map((reminder) => <li key={reminder.id} className="text-sm"><span className="font-medium">{reminder.due_date}</span> · {reminder.note}<span className="block text-xs text-muted-foreground">Lead {reminder.lead_rec_id} · in-app only</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No open reminders due in the next seven days.</p>}</div>
      <p className="mt-3 text-xs text-muted-foreground">Park safely before using the screen. Navigation opens only after your explicit tap or Stormy's destination read-back and confirmation.</p>
    </>}
  </CollapseSection>;
}
