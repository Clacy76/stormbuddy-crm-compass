import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CloudHail, ListChecks, MapPin, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCompanyRecord } from "@/lib/company-records";
import { useCompany } from "@/lib/company";
import { getKnockZones } from "@/lib/hail.functions";
import type { KnockList } from "@/components/app/KnockFinder";
import type { KnockZone } from "@/lib/knock-zones";
import { emptyPlanTerritory, isValidTimeZone, type DailyPlanGoals, type DailyPlanInput, type DailyPlanMember, type PlanTerritory } from "@/lib/daily-plan";
import { getActivityTargetBasis } from "@/lib/plan-scorecard.functions";
import { estimateDailyTargets } from "@/lib/plan-scorecard";
import type { OwnerTask } from "@/lib/stormy-finance";

export function TerritoryAndGoals({ form, setForm }: { form: DailyPlanInput; setForm: <K extends keyof DailyPlanInput>(key: K, value: DailyPlanInput[K]) => void }) {
  const [lists] = useCompanyRecord<KnockList[]>("knock_lists", []);
  const [zones, setZones] = useState<KnockZone[]>([]);
  const [zoneState, setZoneState] = useState("");
  const [zoneBusy, setZoneBusy] = useState(false);
  const findZones = useServerFn(getKnockZones);
  const loadBasis = useServerFn(getActivityTargetBasis);
  const basisQuery = useQuery({ queryKey: ["activity-target-basis", form.plan_date, form.timezone], enabled: isValidTimeZone(form.timezone) && !!form.plan_date, queryFn: () => loadBasis({ data: { companyId: "", date: form.plan_date, timezone: form.timezone } }) });
  const companyId = useCompanyRecordCompanyId();
  const basis = useQuery({ queryKey: ["activity-target-basis", companyId, form.plan_date, form.timezone], enabled: !!companyId && isValidTimeZone(form.timezone) && !!form.plan_date, queryFn: () => loadBasis({ data: { companyId, date: form.plan_date, timezone: form.timezone } }), staleTime: 60_000 });
  const choose = (territory: PlanTerritory, lat: number, lng: number) => setFormMany(setForm, { territory, target_area: territory.label, target_lat: lat, target_lng: lng });
  const suggest = async () => {
    if (form.target_lat === null || form.target_lng === null) { setZoneState("Pick a saved area or an address suggestion first; no location is invented."); return; }
    setZoneBusy(true); setZoneState("");
    try { const result = await findZones({ data: { lat: form.target_lat, lng: form.target_lng, miles: 30, claimMonths: 12, warnDays: 120 } }); setZones(result.zones.slice(0, 8)); if (!result.zones.length) setZoneState("No matching NOAA MRMS storm zones were found for these search settings."); }
    catch { setZoneState("Storm-zone suggestions could not be loaded. Your saved areas and manual area entry remain available."); }
    finally { setZoneBusy(false); }
  };
  const goal = (key: keyof Pick<DailyPlanGoals, "weekly_leads" | "daily_doors" | "daily_leads" | "daily_followups" | "daily_territories">, value: number) => setForm("goals", { ...form.goals, [key]: value, basis: "editable_assumptions", basis_note: "Editable assumptions — manually set or adjusted targets; not forecasts or conversion facts." });
  const goalInput = (key: keyof Pick<DailyPlanGoals, "weekly_leads" | "daily_doors" | "daily_leads" | "daily_followups" | "daily_territories">, label: string) => <div><Label htmlFor={`goal-${key}`}>{label}</Label><Input id={`goal-${key}`} type="number" min={0} max={100000} step={1} value={form.goals[key]} onChange={(event) => goal(key, Number(event.target.value))} /></div>;
  return <>
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4" />Real-source territory suggestions</p><Button type="button" size="sm" variant="outline" disabled={zoneBusy} onClick={() => void suggest()}><CloudHail className="h-4 w-4" />{zoneBusy ? "Checking storm data…" : "Suggest storm zones near selected point"}</Button></div>
      {lists.filter((item) => !item.done).length > 0 && <div className="grid gap-2 md:grid-cols-2">{lists.filter((item) => !item.done).slice(0, 8).map((item) => <button type="button" key={item.id} className="rounded-md border border-border p-2 text-left hover:border-primary/50" onClick={() => choose({ id: item.id, label: item.place, source: "Saved canvassing list · NOAA MRMS radar hail estimate", source_date: item.day, kind: "saved_canvass" }, item.lat, item.lng)}><span className="block text-sm font-semibold">{item.place}</span><span className="block text-xs text-muted-foreground">Storm date {item.day} · saved {item.savedAt} · {item.inches.toFixed(2)}" estimated hail</span></button>)}</div>}
      {zones.length > 0 && <div className="grid gap-2 md:grid-cols-2">{zones.map((zone) => <button type="button" key={zone.id} className="rounded-md border border-border p-2 text-left hover:border-primary/50" onClick={() => choose({ id: zone.id, label: `${zone.lat.toFixed(3)}, ${zone.lng.toFixed(3)}`, source: "NOAA MRMS radar hail estimate · grouped storm zone", source_date: zone.day, kind: "storm_zone" }, zone.lat, zone.lng)}><span className="block text-sm font-semibold">{zone.lat.toFixed(3)}, {zone.lng.toFixed(3)}</span><span className="block text-xs text-muted-foreground">Storm date {zone.day} · {zone.inches.toFixed(2)}" estimated hail · {zone.cells} radar cells</span></button>)}</div>}
      {zoneState && <p className="text-xs text-muted-foreground">{zoneState}</p>}
      <p className="text-xs text-muted-foreground">Suggestions use saved canvass points or NOAA MRMS radar estimates with storm/source dates. They are planning aids, not proof of damage, insurance eligibility, service coverage or household outcomes. No boundary is inferred.</p>
      <div className="rounded-md bg-muted/30 p-2 text-xs"><span className="font-semibold">Selected source:</span> {form.territory.source}{form.territory.source_date ? ` · source/storm date ${form.territory.source_date}` : " · no observation date claimed"}{form.territory.id ? "" : " · manual area entry"}</div>
    </div>
    <div className="mt-5 space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><Target className="h-4 w-4" />Weekly goal & daily activity targets</p><Button type="button" size="sm" variant="outline" disabled={!basis.data?.activeDays} onClick={() => basis.data && setForm("goals", estimateDailyTargets(basis.data))}>Use stored activity averages</Button></div>
      <p className="text-xs text-muted-foreground">{basis.isPending ? "Checking stored activity…" : basis.isError ? "Stored metrics could not be loaded; use explicit editable assumptions." : basis.data?.activeDays ? `${basis.data.visibility}. ${basis.data.activeDays} active person-days with records from ${basis.data.from} through ${basis.data.to}.` : "No stored door/lead/follow-up activity basis is available. Enter editable assumptions; no conversion rate is assumed."}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{goalInput("weekly_leads", "Weekly lead goal")}{goalInput("daily_doors", "Daily doors")}{goalInput("daily_leads", "Daily leads")}{goalInput("daily_followups", "Daily follow-ups")}{goalInput("daily_territories", "Daily areas")}</div>
      <div><Label htmlFor="goal-basis-note">Target basis / assumptions</Label><textarea id="goal-basis-note" className="min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.goals.basis_note} onChange={(event) => setForm("goals", { ...form.goals, basis_note: event.target.value })} /><p className="mt-1 text-xs text-muted-foreground">{form.goals.basis === "stored_metrics" ? "Stored historical activity starting point; editable and not a forecast." : "Editable assumptions, not measured conversion facts."}</p></div>
    </div>
  </>;
}

function setFormMany(setForm: <K extends keyof DailyPlanInput>(key: K, value: DailyPlanInput[K]) => void, values: Pick<DailyPlanInput, "territory" | "target_area" | "target_lat" | "target_lng">) {
  setForm("territory", values.territory); setForm("target_area", values.target_area); setForm("target_lat", values.target_lat); setForm("target_lng", values.target_lng);
}

// The parent supplies the company through the existing record hook; this tiny helper keeps the basis tenant-scoped.
function useCompanyRecordCompanyId() {
  const [record] = useCompanyRecord<{ companyId?: string }>("thresholds", {});
  return record.companyId ?? "";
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
