import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ClipboardCheck, DoorOpen, MapPin, Save, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useCompany } from "@/lib/company";
import { getDailyScorecards, logDailyActivity } from "@/lib/plan-scorecard.functions";
import type { DailyScorecard } from "@/lib/plan-scorecard";
import { dateForTimeZone } from "@/lib/daily-plan";

function target(actual: number, goal: number | undefined, label: string) {
  return <div className="rounded-md border border-border/60 bg-card/60 p-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-0.5 text-sm font-bold text-ink-primary">{actual}{goal ? ` / ${goal}` : ""}</p><p className="text-[10px] text-muted-foreground">{goal ? goal <= actual ? "Target met" : "Target remaining" : "No target"}</p></div>;
}

function Status({ card }: { card: DailyScorecard }) {
  return <div className="flex flex-wrap gap-1.5 text-[10px]"><Badge variant="outline">{card.assigned ? "Assigned" : "No plan assigned"}</Badge><Badge variant="outline">{card.read ? "Read" : "Unread"}</Badge><Badge variant="outline">{card.acknowledged ? "Acknowledged" : "Not acknowledged"}</Badge></div>;
}

function ActivityEditor({ card, onSaved }: { card: DailyScorecard; onSaved: () => Promise<void> }) {
  const { active } = useCompany();
  const [doors, setDoors] = useState(String(card.doors));
  const [neighborhoods, setNeighborhoods] = useState(card.neighborhoods.join("\n"));
  const [busy, setBusy] = useState(false);
  const save = useServerFn(logDailyActivity);
  useEffect(() => { setDoors(String(card.doors)); setNeighborhoods(card.neighborhoods.join("\n")); }, [card.doors, card.neighborhoods]);
  const submit = async () => {
    const count = Number(doors);
    if (!Number.isInteger(count) || count < 0 || count > 100000) { toast.error("Enter a whole number of doors from 0 to 100,000"); return; }
    setBusy(true);
    try {
      await save({ data: { companyId: active.companyId, date: card.activity_date, timezone: card.timezone, doors: count, neighborhoods: neighborhoods.split("\n").map((x) => x.trim()).filter(Boolean) } });
      toast.success("Manual activity saved"); await onSaved();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Activity could not be saved"); }
    finally { setBusy(false); }
  };
  return <div className="mt-3 rounded-md border border-border/60 bg-muted/20 p-3">
    <div className="grid gap-3 md:grid-cols-[160px_1fr_auto] md:items-end">
      <div><Label htmlFor={`doors-${card.user_id}`}>How many doors did you knock?</Label><Input id={`doors-${card.user_id}`} type="number" min={0} max={100000} step={1} value={doors} onChange={(event) => setDoors(event.target.value)} /></div>
      <div><Label htmlFor={`areas-${card.user_id}`}>Territories/neighborhoods visited · one per line</Label><textarea id={`areas-${card.user_id}`} className="min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={neighborhoods} onChange={(event) => setNeighborhoods(event.target.value)} /></div>
      <Button type="button" size="sm" disabled={busy} onClick={() => void submit()}><Save className="h-4 w-4" />{busy ? "Saving…" : "Save activity"}</Button>
    </div>
    <p className="mt-2 text-[11px] text-muted-foreground">Manual, self-reported activity. Saving this does not verify location, knocking or work performed.</p>
  </div>;
}

function Scorecard({ card, own, onSaved }: { card: DailyScorecard; own: boolean; onSaved: () => Promise<void> }) {
  return <article className="rounded-lg border border-border/60 bg-card/50 p-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold text-ink-primary">{own ? "My daily scorecard" : card.name}</h3><p className="text-xs text-muted-foreground">{card.activity_date} · {card.timezone}</p></div><Status card={card} /></div>
    <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
      {target(card.neighborhoods.length, card.goals?.daily_territories, "Areas visited")}
      {target(card.doors, card.goals?.daily_doors, "Doors knocked")}
      {target(card.leads, card.goals?.daily_leads, "Leads created")}
      {target(card.followups, card.goals?.daily_followups, "Follow-ups done")}
    </div>
    {card.week_start && <p className="mt-2 text-xs font-semibold text-ink-primary">Week-to-date CRM leads: {card.week_leads}{card.goals?.weekly_leads ? ` / ${card.goals.weekly_leads} weekly goal` : " · no weekly goal"}</p>}
    {card.leads === 0 && <p className="mt-2 text-xs text-muted-foreground">No new leads recorded today.</p>}
    {card.neighborhoods.length > 0 && <p className="mt-2 flex items-start gap-1 text-xs text-muted-foreground"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{card.neighborhoods.join(", ")}</p>}
    <details className="mt-2 text-[11px] text-muted-foreground"><summary className="cursor-pointer">Activity sources</summary><ul className="mt-1 space-y-0.5"><li>Doors/areas: {card.sources.doors}</li><li>Leads: {card.sources.leads}</li><li>Follow-ups: {card.sources.followups}</li></ul></details>
    {own && <ActivityEditor card={card} onSaved={onSaved} />}
  </article>;
}

export function PlanScorecards({ companyId, date, timezone, team = false }: { companyId: string; date: string; timezone: string; team?: boolean }) {
  const { userId } = useCompany();
  const queryClient = useQueryClient();
  const load = useServerFn(getDailyScorecards);
  const query = useQuery({ queryKey: ["daily-scorecards", companyId, date, timezone], queryFn: () => load({ data: { companyId, date, timezone } }), staleTime: 10_000 });
  const reload = async () => { await queryClient.invalidateQueries({ queryKey: ["daily-scorecards", companyId, date, timezone] }); };
  if (query.isPending) return <p className="text-sm text-muted-foreground">Loading actual activity…</p>;
  if (query.isError) return <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-destructive">Scorecards could not be loaded.</p><Button size="sm" variant="outline" onClick={() => void query.refetch()}>Try again</Button></div>;
  const cards = team ? query.data : query.data.filter((card) => card.user_id === userId);
  if (!cards.length) return <p className="text-sm text-muted-foreground">No scorecard is available for your authorized account on this local day.</p>;
  return <div className="space-y-3">
    <p className="flex items-start gap-2 text-[11px] text-muted-foreground"><ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Assignment, reading and acknowledgement are separate from recorded activity. Acknowledgement is not proof of working or knocking; no location tracking or automatic knock detection is used.</p>
    {cards.map((card) => <Scorecard key={card.user_id} card={card} own={card.user_id === userId} onSaved={reload} />)}
  </div>;
}

export function TeamScorecardPanel({ companyId, timezone }: { companyId: string; timezone: string }) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [date, setDate] = useState(today);
  return <section className="rounded-lg border border-border bg-card p-4" aria-label="Team activity scorecards">
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 className="flex items-center gap-2 font-display text-lg font-bold"><Users className="h-5 w-5" />Team activity & progress</h2><p className="text-xs text-muted-foreground">Actual authorized CRM/manual records against assigned targets.</p></div><div><Label htmlFor="scorecard-date">Local scorecard date</Label><Input id="scorecard-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div></div>
    <PlanScorecards companyId={companyId} date={date} timezone={timezone} team />
  </section>;
}

export function PersonalScorecardIcon() { return <DoorOpen className="h-4 w-4" />; }
export function ScorecardCheckIcon() { return <Check className="h-4 w-4" />; }
