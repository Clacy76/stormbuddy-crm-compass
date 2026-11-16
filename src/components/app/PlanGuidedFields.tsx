import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ListChecks, MapPin, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCompany } from "@/lib/company";
import { KnockFinder, type KnockSelection } from "@/components/app/KnockFinder";
import { useStormWatch } from "@/components/app/StormWatch";
import { emptyPlanTerritory, isValidTimeZone, type DailyPlanGoals, type DailyPlanInput, type DailyPlanMember } from "@/lib/daily-plan";
import { getActivityTargetBasis } from "@/lib/plan-scorecard.functions";
import { estimateDailyTargets } from "@/lib/plan-scorecard";
import type { OwnerTask } from "@/lib/stormy-finance";

type GoalKey = keyof Pick<DailyPlanGoals, "weekly_leads" | "daily_doors" | "daily_calls" | "daily_leads" | "daily_followups" | "daily_territories">;

export function TerritoryAndGoals({ form, setForm }: { form: DailyPlanInput; setForm: <K extends keyof DailyPlanInput>(key: K, value: DailyPlanInput[K]) => void }) {
  const loadBasis = useServerFn(getActivityTargetBasis);
  const { active } = useCompany();
  const { home } = useStormWatch();
  const basis = useQuery({ queryKey: ["activity-target-basis", active.companyId, form.plan_date, form.timezone], enabled: isValidTimeZone(form.timezone) && !!form.plan_date, queryFn: () => loadBasis({ data: { companyId: active.companyId, date: form.plan_date, timezone: form.timezone } }), staleTime: 60_000 });
  const choose = (selection: KnockSelection) => setFormMany(setForm, {
    territory: { id: selection.id, label: selection.place, source: "Where to Knock · NOAA MRMS radar hail estimate", source_date: selection.day, kind: "storm_zone" },
    target_area: selection.place, target_lat: selection.lat, target_lng: selection.lng,
  });
  const goal = (key: GoalKey, value: number) => setForm("goals", { ...form.goals, [key]: value, basis: "editable_assumptions", basis_note: "Editable assumptions — manually set or adjusted targets; not forecasts or conversion facts." });
  const goalInput = (key: GoalKey, label: string) => <div><Label htmlFor={`goal-${key}`}>{label}</Label><Input id={`goal-${key}`} type="number" min={0} max={100000} step={1} value={form.goals[key]} onChange={(event) => goal(key, Number(event.target.value))} /></div>;
  return <>
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4" />Choose from the existing Storm Intelligence & Canvassing Center</p>
      <KnockFinder home={home} onZones={() => undefined} onGo={(lat, lng) => window.open(`/dashboard/storm?lat=${lat}&lng=${lng}&zoom=12`, "_blank", "noopener,noreferrer")} onSelect={choose} />
      <p className="text-xs text-muted-foreground">Where to Knock uses NOAA MRMS radar estimates with storm/source dates. Selection is a planning aid, not proof of damage, insurance eligibility, service coverage or household outcomes. No boundary is inferred.</p>
      <div className="rounded-md bg-muted/30 p-3 text-xs">
        <p><span className="font-semibold">Selected area:</span> {form.target_area || "None selected"}</p>
        <p className="mt-1"><span className="font-semibold">Source:</span> {form.territory.source}{form.territory.source_date ? ` · source/storm date ${form.territory.source_date}` : " · no observation date claimed"}{form.territory.id ? "" : " · manual area entry"}</p>
        {form.target_lat !== null && form.target_lng !== null && <Link to="/dashboard/storm" search={{ lat: form.target_lat, lng: form.target_lng, zoom: 13 }} className="mt-2 inline-flex items-center gap-1 font-medium text-ink-primary hover:underline"><MapPin className="h-3.5 w-3.5" />Open selected area on map</Link>}
      </div>
    </div>
    <div className="mt-5 space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><Target className="h-4 w-4" />Weekly goal & daily activity targets</p><Button type="button" size="sm" variant="outline" disabled={!basis.data?.activeDays} onClick={() => basis.data && setForm("goals", estimateDailyTargets(basis.data))}>Use stored activity averages</Button></div>
      <p className="text-xs text-muted-foreground">{basis.isPending ? "Checking stored activity…" : basis.isError ? "Stored metrics could not be loaded; use explicit editable assumptions." : basis.data?.activeDays ? `${basis.data.visibility}. ${basis.data.activeDays} active person-days with records from ${basis.data.from} through ${basis.data.to}.` : "No stored door/call/lead/follow-up activity basis is available. Enter editable assumptions; no conversion rate is assumed."}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">{goalInput("weekly_leads", "Weekly lead goal")}{goalInput("daily_doors", "Daily doors")}{goalInput("daily_calls", "Daily calls")}{goalInput("daily_leads", "Daily leads")}{goalInput("daily_followups", "Daily follow-ups")}{goalInput("daily_territories", "Daily areas")}</div>
      <div><Label htmlFor="goal-basis-note">Target basis / assumptions</Label><textarea id="goal-basis-note" className="min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.goals.basis_note} onChange={(event) => setForm("goals", { ...form.goals, basis_note: event.target.value })} /><p className="mt-1 text-xs text-muted-foreground">{form.goals.basis === "stored_metrics" ? "Stored historical activity starting point; editable and not a forecast." : "Editable assumptions, not measured conversion facts."}</p></div>
    </div>
  </>;
}

function setFormMany(setForm: <K extends keyof DailyPlanInput>(key: K, value: DailyPlanInput[K]) => void, values: Pick<DailyPlanInput, "territory" | "target_area" | "target_lat" | "target_lng">) {
  setForm("territory", values.territory); setForm("target_area", values.target_area); setForm("target_lat", values.target_lat); setForm("target_lng", values.target_lng);
}

export function FollowupAssignments({ tasks, members, assignments, onChange }: { tasks: OwnerTask[]; members: DailyPlanMember[]; assignments: Record<string, string>; onChange: (taskId: string, assignee: string) => void }) {
  const due = tasks.filter((task) => task.status === "Open").sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  if (!due.length) return <p className="text-sm text-muted-foreground">No open follow-up tasks are recorded. Create tasks in the existing task list when follow-up work is needed.</p>;
  return <div className="max-h-72 space-y-2 overflow-y-auto">{due.slice(0, 30).map((task) => <div key={task.id} className="grid gap-2 rounded-md border border-border p-2 md:grid-cols-[1fr_220px] md:items-center"><div><p className="text-sm font-semibold">{task.title}</p><p className="text-xs text-muted-foreground">{task.due ? `Due ${task.due}` : "No due date"} · existing CRM task</p></div><div><Label htmlFor={`followup-${task.id}`}>Assigned worker</Label><select id={`followup-${task.id}`} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={assignments[task.id] ?? task.assignee} onChange={(event) => onChange(task.id, event.target.value)}><option value="">Unassigned</option>{!members.some((member) => member.name === task.assignee) && task.assignee && <option value={task.assignee}>{task.assignee}</option>}{members.map((member) => <option key={member.user_id} value={member.name}>{member.name} · {member.role}</option>)}</select></div></div>)}</div>;
}

export function GuidedReview({ territory, followups, schedule, materials, goals }: { territory: boolean; followups: boolean; schedule: boolean; materials: boolean; goals: boolean }) {
  const rows = [["Territory selected", territory], ["Due follow-ups reviewed & assigned", followups], ["Meeting & schedule complete", schedule], ["Tools/materials listed", materials], ["Goals & target basis entered", goals]] as const;
  return <div className="rounded-md border border-border bg-muted/20 p-3"><p className="flex items-center gap-2 text-sm font-semibold"><ListChecks className="h-4 w-4" />Draft review checklist</p><ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">{rows.map(([label, done]) => <li key={label} className={done ? "text-kpi-green" : "text-muted-foreground"}>{done ? "✓" : "○"} {label}</li>)}</ul></div>;
}

export function manualTerritoryIfNeeded(form: DailyPlanInput): DailyPlanInput {
  return form.territory.label === form.target_area ? form : { ...form, territory: { ...emptyPlanTerritory(), label: form.target_area } };
}
