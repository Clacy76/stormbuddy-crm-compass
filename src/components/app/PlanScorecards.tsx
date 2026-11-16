import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ClipboardCheck, DoorOpen, MapPin, Phone, Save, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CollapseSection } from "@/components/app/CollapseSection";
import { useCompany } from "@/lib/company";
import { getDailyScorecards, logDailyActivity } from "@/lib/plan-scorecard.functions";
import { sumReported, type DailyScorecard } from "@/lib/plan-scorecard";
import { dailyPlanManageScope, dateForTimeZone } from "@/lib/daily-plan";

function target(actual: number | null, goal: number | undefined, label: string, prominent = false) {
  return <div className="rounded-md border border-border/60 bg-card/60 p-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p><p className={`mt-0.5 font-bold text-ink-primary ${prominent ? "text-lg" : "text-sm"}`}>{actual === null ? "Not reported" : `${actual}${goal ? ` / ${goal}` : ""}`}</p><p className="text-[10px] text-muted-foreground">{actual === null ? "No record supplied" : goal ? goal <= actual ? "Target met" : "Target remaining" : "No target"}</p></div>;
}

function Status({ card }: { card: DailyScorecard }) {
  return <div className="flex flex-wrap gap-1.5 text-[10px]"><Badge variant="outline">{card.assigned ? "Assigned" : "No plan assigned"}</Badge><Badge variant="outline">{card.read ? "Read" : "Unread"}</Badge><Badge variant="outline">{card.acknowledged ? "Acknowledged" : "Not acknowledged"}</Badge><Badge variant={card.manual_reported ? "success" : "outline"}>{card.manual_reported ? "Manual report saved" : "No manual report"}</Badge></div>;
}

function ActivityEditor({ card, onSaved }: { card: DailyScorecard; onSaved: () => Promise<void> }) {
  const { active } = useCompany();
  const areaKey = card.neighborhoods.join("\n");
  const [doors, setDoors] = useState(card.doors === null ? "" : String(card.doors));
  const [calls, setCalls] = useState(card.manual_calls === null ? "" : String(card.manual_calls));
  const [neighborhoods, setNeighborhoods] = useState(areaKey);
  const [busy, setBusy] = useState(false);
  const save = useServerFn(logDailyActivity);
  useEffect(() => { setDoors(card.doors === null ? "" : String(card.doors)); setCalls(card.manual_calls === null ? "" : String(card.manual_calls)); setNeighborhoods(areaKey); }, [card.doors, card.manual_calls, areaKey]);
  const submit = async () => {
    const doorCount = Number(doors); const callCount = Number(calls);
    if (doors.trim() === "" || !Number.isInteger(doorCount) || doorCount < 0 || doorCount > 100000) { toast.error("Enter a whole number of doors from 0 to 100,000; 0 is an explicit reported zero"); return; }
    if (calls.trim() === "" || !Number.isInteger(callCount) || callCount < 0 || callCount > 100000) { toast.error("Enter a whole number of calls from 0 to 100,000; 0 is an explicit reported zero"); return; }
    setBusy(true);
    try {
      await save({ data: { companyId: active.companyId, date: card.activity_date, timezone: card.timezone, doors: doorCount, calls: callCount, neighborhoods: neighborhoods.split("\n").map((x) => x.trim()).filter(Boolean) } });
      toast.success("Manual Report Card saved"); await onSaved();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Report Card could not be saved"); }
    finally { setBusy(false); }
  };
  return <div className="mt-3 rounded-md border border-border/60 bg-muted/20 p-3">
    <div className="grid gap-3 md:grid-cols-2">
      <div><Label htmlFor={`doors-${card.user_id}`}>How many doors did you knock?</Label><Input id={`doors-${card.user_id}`} type="number" min={0} max={100000} step={1} placeholder="Not reported" value={doors} onChange={(event) => setDoors(event.target.value)} /></div>
      <div><Label htmlFor={`calls-${card.user_id}`}>How many phone calls did you make?</Label><Input id={`calls-${card.user_id}`} type="number" min={0} max={100000} step={1} placeholder="Not reported" value={calls} onChange={(event) => setCalls(event.target.value)} /></div>
      <div className="md:col-span-2"><Label htmlFor={`areas-${card.user_id}`}>Areas/neighborhoods visited · one per line</Label><textarea id={`areas-${card.user_id}`} className="min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={neighborhoods} onChange={(event) => setNeighborhoods(event.target.value)} /></div>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] text-muted-foreground">Manual, self-reported activity for {card.activity_date}. Saving 0 records an explicit zero. This does not verify location, knocking, calls or work performed.</p><Button type="button" size="sm" disabled={busy} onClick={() => void submit()}><Save className="h-4 w-4" />{busy ? "Saving…" : "Save Report Card"}</Button></div>
    <p className="mt-2 text-[11px] text-muted-foreground">To prevent double counting, a day with live CRM call records uses that CRM total and does not add this manual call total.</p>
  </div>;
}

function Scorecard({ card, own, onSaved }: { card: DailyScorecard; own: boolean; onSaved: () => Promise<void> }) {
  return <article className="rounded-lg border border-border/60 bg-card/50 p-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold text-ink-primary">{own ? "My daily Report Card" : card.name}</h3><p className="text-xs text-muted-foreground">{card.activity_date} · {card.timezone}</p></div><Status card={card} /></div>
    <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-5">
      {target(card.doors, card.goals?.daily_doors, "Doors knocked", true)}
      {target(card.calls, card.goals?.daily_calls, "Calls made", true)}
      {target(card.neighborhoods.length, card.goals?.daily_territories, "Areas visited")}
      {target(card.leads, card.goals?.daily_leads, "New leads")}
      {target(card.followups, card.goals?.daily_followups, "Follow-ups done")}
    </div>
    {card.crm_calls > 0 && card.manual_calls !== null && <p className="mt-2 text-xs text-muted-foreground">Calls: {card.crm_calls} live CRM attempts used for target; {card.manual_calls} manual calls shown separately and not added.</p>}
    {card.week_start && <p className="mt-2 text-xs font-semibold text-ink-primary">Week-to-date CRM leads: {card.week_leads}{card.goals?.weekly_leads ? ` / ${card.goals.weekly_leads} weekly goal` : " · no weekly goal"}</p>}
    {card.leads === 0 && <p className="mt-2 text-xs text-muted-foreground">No new leads recorded today.</p>}
    {card.followups === 0 && <p className="mt-1 text-xs text-muted-foreground">No follow-ups completed in CRM today.</p>}
    <p className="mt-2 flex items-start gap-1 text-xs text-muted-foreground"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{card.neighborhoods.length ? card.neighborhoods.join(", ") : card.manual_reported ? "No areas entered in the manual report." : "No manual area report."}</p>
    <details className="mt-2 text-[11px] text-muted-foreground"><summary className="cursor-pointer">Activity sources & reporting limits</summary><ul className="mt-1 space-y-0.5"><li>Doors: {card.sources.doors}</li><li>Calls: {card.sources.calls}</li><li>Areas: {card.sources.neighborhoods}</li><li>Leads: {card.sources.leads}</li><li>Follow-ups: {card.sources.followups}</li></ul></details>
    {own && <ActivityEditor card={card} onSaved={onSaved} />}
  </article>;
}

function useDailyScorecards(companyId: string, date: string, timezone: string) {
  const queryClient = useQueryClient();
  const load = useServerFn(getDailyScorecards);
  const query = useQuery({ queryKey: ["daily-scorecards", companyId, date, timezone], queryFn: () => load({ data: { companyId, date, timezone } }), staleTime: 10_000 });
  const reload = async () => { await queryClient.invalidateQueries({ queryKey: ["daily-scorecards", companyId, date, timezone] }); };
  return { query, reload };
}

export function PlanScorecards({ companyId, date, timezone, team = false }: { companyId: string; date: string; timezone: string; team?: boolean }) {
  const { userId } = useCompany();
  const { query, reload } = useDailyScorecards(companyId, date, timezone);
  if (query.isPending) return <p className="text-sm text-muted-foreground">Loading actual activity…</p>;
  if (query.isError) return <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-destructive">Report Cards could not be loaded.</p><Button size="sm" variant="outline" onClick={() => void query.refetch()}>Try again</Button></div>;
  const cards = team ? query.data : query.data.filter((card) => card.user_id === userId);
  if (!cards.length) return <p className="text-sm text-muted-foreground">No Report Card is available for your authorized account on this local day.</p>;
  return <div className="space-y-3">
    <p className="flex items-start gap-2 text-[11px] text-muted-foreground"><ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Assignment, reading, acknowledgement and meeting Join clicks are separate from recorded activity. They are not proof of working, knocking or call completion.</p>
    {cards.map((card) => <Scorecard key={card.user_id} card={card} own={card.user_id === userId} onSaved={reload} />)}
  </div>;
}

export function TeamScorecardPanel({ companyId, timezone }: { companyId: string; timezone: string }) {
  const [reportTimezone, setReportTimezone] = useState(timezone);
  const [date, setDate] = useState(() => dateForTimeZone(new Date(), timezone));
  const [worker, setWorker] = useState("all");
  const [area, setArea] = useState("");
  const { query, reload } = useDailyScorecards(companyId, date, reportTimezone);
  const { userId } = useCompany();
  useEffect(() => { if (window.location.hash === "#daily-report") document.getElementById("daily-report")?.scrollIntoView({ block: "start" }); }, []);
  const cards = useMemo(() => (query.data ?? []).filter((card) => (worker === "all" || card.user_id === worker) && (!area.trim() || card.neighborhoods.some((name) => name.toLowerCase().includes(area.trim().toLowerCase())))), [area, query.data, worker]);
  const doors = sumReported(cards.map((card) => card.doors));
  const calls = sumReported(cards.map((card) => card.calls));
  const leadIds = new Set(cards.flatMap((card) => card.lead_ids));
  const followupIds = new Set(cards.flatMap((card) => card.followup_ids));
  return <section id="daily-report" aria-label="Daily Report" className="scroll-mt-24">
    <CollapseSection title="Daily Report" className="rounded-lg border border-border bg-card p-4" actions={<Users className="h-5 w-5 text-muted-foreground" />}>
      <p className="text-xs text-muted-foreground">Each authorized employee's activity for the selected company-local date, with targets versus actual records.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><Label htmlFor="scorecard-date">Report date</Label><Input id="scorecard-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
        <div><Label htmlFor="scorecard-timezone">Report timezone</Label><Input id="scorecard-timezone" value={reportTimezone} onChange={(event) => setReportTimezone(event.target.value)} placeholder="America/Chicago" /></div>
        <div><Label htmlFor="worker-drilldown">Worker drill-down</Label><select id="worker-drilldown" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={worker} onChange={(event) => setWorker(event.target.value)}><option value="all">All authorized workers</option>{(query.data ?? []).map((card) => <option key={card.user_id} value={card.user_id}>{card.name}</option>)}</select></div>
        <div><Label htmlFor="area-drilldown">Area/neighborhood drill-down</Label><Input id="area-drilldown" value={area} onChange={(event) => setArea(event.target.value)} placeholder="Matching manual areas" /></div>
      </div>
      {query.isPending ? <p className="mt-4 text-sm text-muted-foreground">Loading today's Daily Report…</p> : query.isError ? <div className="mt-4"><p className="text-sm text-destructive">Daily Report could not be loaded. Check the local date and IANA timezone.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => void query.refetch()}>Try again</Button></div> : <>
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3"><DoorOpen className="h-4 w-4 text-ink-primary" /><p className="mt-1 text-xs font-semibold uppercase text-muted-foreground">Doors knocked</p><p className="text-2xl font-bold">{doors.value === null ? "Not reported" : doors.value}</p><p className="text-[11px] text-muted-foreground">{doors.reporters} worker report{doors.reporters === 1 ? "" : "s"}</p></div>
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3"><Phone className="h-4 w-4 text-ink-primary" /><p className="mt-1 text-xs font-semibold uppercase text-muted-foreground">Calls made</p><p className="text-2xl font-bold">{calls.value === null ? "Not reported" : calls.value}</p><p className="text-[11px] text-muted-foreground">Deduplicated per worker · {calls.reporters} report{calls.reporters === 1 ? "" : "s"}</p></div>
          <div className="rounded-md border border-border p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">New CRM leads</p><p className="text-2xl font-bold">{leadIds.size}</p><p className="text-[11px] text-muted-foreground">Unique records across workers</p></div>
          <div className="rounded-md border border-border p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">Follow-ups completed</p><p className="text-2xl font-bold">{followupIds.size}</p><p className="text-[11px] text-muted-foreground">Unique CRM tasks</p></div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">{area.trim() ? "Area drill-down shows whole-day totals for workers with a matching manual area; door/call totals are not area-specific." : "Door/call totals combine only reported worker values; missing reports are not treated as zero. Leads and follow-ups are unique across shared assignments."}</p>
        <div className="mt-4 space-y-3">{cards.length ? cards.map((card) => <Scorecard key={card.user_id} card={card} own={card.user_id === userId} onSaved={reload} />) : <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No worker matches this worker/area drill-down.</p>}</div>
      </>}
    </CollapseSection>
  </section>;
}

export function DailyReportAction({ displayedRole }: { displayedRole?: string }) {
  const { active } = useCompany();
  if (dailyPlanManageScope(active.role) === "none" || dailyPlanManageScope(displayedRole ?? active.role) === "none") return null;
  return <Button asChild size="sm" variant="outline"><Link to="/dashboard/plan" hash="daily-report" aria-label="Open Daily Report"><ClipboardCheck className="h-4 w-4" />Daily Report</Link></Button>;
}

export function PersonalScorecardIcon() { return <DoorOpen className="h-4 w-4" />; }
export function ScorecardCheckIcon() { return <Check className="h-4 w-4" />; }
