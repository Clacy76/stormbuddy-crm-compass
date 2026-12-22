import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Compass, MapPin } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CollapseSection } from "@/components/app/CollapseSection";
import { savedHomeBase } from "@/components/app/StormWatch";
import { canEditDailyPlan, dateForTimeZone, type DailyPlan, type DailyPlanInput, type DailyPlanWorkspace } from "@/lib/daily-plan";
import { getProspectingPlan } from "@/lib/stormy-prospecting.functions";
import { prospectRepDraft, prospectTeamDraft, type ProspectingResult, type ProspectZone } from "@/lib/stormy-prospecting";

const select = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const zoneFacts = (zone: ProspectZone, months: number) => `Storm date ${zone.stormDate} · radar-estimated hail up to ${zone.radarEstimatedInches.toFixed(2)}" · assumed ${months}-month window, about ${zone.assumedDaysLeft} days left`;

/** Manager-only review of Stormy's per-rep Where to Knock recommendation. It only prefills the existing plan editor. */
export function ProspectingPanel({ companyId, workspace, timezone, initialDate, onReview, onOpenExisting }: { companyId: string; workspace: DailyPlanWorkspace; timezone: string; initialDate: string | null; onReview: (draft: DailyPlanInput) => void; onOpenExisting: (plan: DailyPlan) => void }) {
  const load = useServerFn(getProspectingPlan);
  const tomorrow = () => { const d = new Date(`${dateForTimeZone(new Date(), timezone)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
  const [day, setDay] = useState(() => initialDate ?? tomorrow());
  const [miles, setMiles] = useState(30);
  const [claimMonths, setClaimMonths] = useState(12);
  const [warnDays, setWarnDays] = useState(120);
  const [includeManagers, setIncludeManagers] = useState(false);
  const request = useMutation<ProspectingResult, Error>({ mutationFn: () => { const home = savedHomeBase(); return load({ data: { companyId, day, timezone, miles, claimMonths, warnDays, includeManagers, ...(home ? { home } : {}) } }); } });
  const result = request.data;
  const team = workspace.teams[0];
  const teamDraft = result?.ok && result.scope === "managed_teams" && team ? prospectTeamDraft(result, team) : null;
  return (
    <CollapseSection title={<span className="flex items-center gap-2"><Compass className="h-4 w-4" />Stormy prospecting recommendation</span>} className="rounded-lg border border-border bg-card p-4" defaultExpanded={!!initialDate}>
      <p className="mt-2 text-xs text-muted-foreground">Ranks stored NOAA MRMS radar hail areas with the existing Where to Knock finder and suggests a different area for each sales rep you are authorized to plan for. It only prefills the plan editor: nothing is saved, published or sent until you choose Save draft or Publish Plan there.</p>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); request.mutate(); }}>
        <label className="flex flex-col gap-1 text-xs font-medium">Plan date<Input type="date" className="h-9" value={day} onChange={(event) => setDay(event.target.value)} /></label>
        <label className="flex flex-col gap-1 text-xs font-medium">Distance<select aria-label="Prospecting distance" className={select} value={miles} onChange={(event) => setMiles(Number(event.target.value))}>{[10, 20, 30, 50, 75].map((value) => <option key={value} value={value}>{value} miles</option>)}</select></label>
        <label className="flex flex-col gap-1 text-xs font-medium">Assumed claim window<select aria-label="Assumed claim window" className={select} value={claimMonths} onChange={(event) => setClaimMonths(Number(event.target.value))}>{[6, 12, 18, 24].map((value) => <option key={value} value={value}>{value} months</option>)}</select></label>
        <label className="flex flex-col gap-1 text-xs font-medium">Window ends within<select aria-label="Window ends within" className={select} value={warnDays} onChange={(event) => setWarnDays(Number(event.target.value))}>{[30, 60, 90, 120, 180].map((value) => <option key={value} value={value}>{value} days</option>)}</select></label>
        <label className="flex min-h-9 items-center gap-2 text-xs font-medium"><input type="checkbox" className="h-4 w-4" checked={includeManagers} onChange={(event) => setIncludeManagers(event.target.checked)} />Include sales managers</label>
        <Button type="submit" size="sm" disabled={request.isPending}>{request.isPending ? "Checking stored hail maps…" : "Get recommendation"}</Button>
      </form>
      {request.isError && <p role="alert" className="mt-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{request.error.message || "The recommendation could not be loaded."}</p>}
      {result && !result.ok && <p role="status" className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">{result.reason}</p>}
      {result?.ok && <div className="mt-3 space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">For <strong>{result.date}</strong> · {result.timezoneNote} Centered on <strong>{result.center.label}</strong>, {result.settings.miles} miles. {result.zonesFound} ranked {result.zonesFound === 1 ? "area" : "areas"} found{result.excluded.worked ? ` · ${result.excluded.worked} marked worked and left out` : ""}{result.excluded.alreadyAssigned ? ` · ${result.excluded.alreadyAssigned} already on a plan for this date` : ""}.</p>
        {result.notes.map((note) => <p key={note} role="status" className="rounded-md border border-border bg-muted/30 p-2 text-xs">{note}</p>)}
        <ul className="space-y-2">{result.assignments.map((row) => {
          const draft = prospectRepDraft(result, row);
          const existing = row.existingPlan ? workspace.plans.find((plan) => plan.id === row.existingPlan!.id) : undefined;
          return <li key={row.rep.user_id} className="rounded-md border border-border p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{row.rep.name}</p>
                {row.zone ? <><p className="truncate">{row.zone.label}</p><p className="text-xs text-muted-foreground">{zoneFacts(row.zone, result.settings.claimMonths)}</p><Link to="/dashboard/storm" search={{ lat: row.zone.lat, lng: row.zone.lng, zoom: 13 }} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ink-primary hover:underline"><MapPin className="h-3.5 w-3.5" />Open territory target on map</Link></> : !row.existingPlan && <p className="text-muted-foreground">No area recommended</p>}
                {row.notes.map((note) => <p key={note} className="mt-1 text-xs text-muted-foreground">{note}</p>)}
              </div>
              <div className="shrink-0">
                {draft && <Button size="sm" onClick={() => onReview(draft)}>Review in plan editor</Button>}
                {existing && canEditDailyPlan(workspace, existing) && <Button size="sm" variant="outline" onClick={() => onOpenExisting(existing)}>Open existing plan</Button>}
              </div>
            </div>
          </li>;
        })}</ul>
        {teamDraft && team && <Button size="sm" onClick={() => onReview(teamDraft)}>Review one plan for {team.name} in plan editor</Button>}
        {result.spareZones.length > 0 && <details className="rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Other ranked areas not assigned ({result.spareZones.length})</summary><ul className="mt-2 space-y-1 text-xs">{result.spareZones.map((zone) => <li key={zone.id}><strong>{zone.label}</strong> · {zoneFacts(zone, result.settings.claimMonths)}</li>)}</ul></details>}
        <p className="text-xs"><span className="font-semibold">Suggested daily targets per rep (editable in the plan editor):</span> {result.goals.daily_doors} doors · {result.goals.daily_calls} calls · {result.goals.daily_leads} leads · {result.goals.daily_followups} follow-ups. <span className="text-muted-foreground">{result.goals.basis_note}</span></p>
        <div className="space-y-1 text-[11px] text-muted-foreground">{result.disclaimers.map((line) => <p key={line}>{line}</p>)}<p>Progress after publishing shows in the existing acknowledgements and target-versus-actual scorecards; an acknowledgement is not recorded activity.</p></div>
      </div>}
    </CollapseSection>
  );
}
