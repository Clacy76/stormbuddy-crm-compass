import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, Check, ClipboardList, MapPin, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";
import { CollapseSection } from "@/components/app/CollapseSection";
import { useCompany } from "@/lib/company";
import { acknowledgeDailyPlan, getDailyPlanWorkspace, markDailyPlanRead, saveDailyPlan, saveDailyPlanSeries } from "@/lib/daily-plan.functions";
import { acknowledgementProgress, canEditDailyPlan, currentAcknowledgement, dailyPlanManageScope, dateForTimeZone, emptyPlanGoals, emptyPlanTerritory, mondayForDate, parsePlanList, unreadLeadershipPlans, validateDailyPlan, weekDates, type DailyPlan, type DailyPlanInput, type DailyPlanStatus, type DailyPlanWorkspace } from "@/lib/daily-plan";
import { FollowupAssignments, GuidedReview, manualTerritoryIfNeeded, TerritoryAndGoals } from "@/components/app/PlanGuidedFields";
import { TeamScorecardPanel } from "@/components/app/PlanScorecards";
import { SalesMeetingPanel } from "@/components/app/SalesMeetings";
import { PersonalRoutePanel } from "@/components/app/PersonalRoutePanel";
import { ProspectingPanel } from "@/components/app/PlanProspecting";
import { useCompanyRecord } from "@/lib/company-records";
import { normalizeTasks, type TaskList } from "@/lib/stormy-finance";

export function useDailyPlanWorkspace(companyId: string) {
  const load = useServerFn(getDailyPlanWorkspace);
  return useQuery({ queryKey: ["daily-plan-workspace", companyId], queryFn: () => load({ data: { companyId } }), staleTime: 20_000 });
}

export function DailyPlanAction({ displayedRole }: { displayedRole?: string }) {
  const { active } = useCompany();
  if (dailyPlanManageScope(active.role) === "none" || dailyPlanManageScope(displayedRole ?? active.role) === "none") return null;
  return <>
    <Button asChild size="sm" variant="outline" className="sm-only"><Link to="/dashboard/plan" aria-label="Open Daily Team Plan"><CalendarDays className="h-4 w-4" />Plan</Link></Button>
    <Link to="/dashboard/plan" className="wb-only wb-plan-action" aria-label="Open Daily Team Plan">
      <svg viewBox="0 0 46 40" className="wb-plan-svg" aria-hidden="true"><path d="M12 5h22a4 4 0 0 1 4 4v27H8V9a4 4 0 0 1 4-4Z" fill="currentColor" opacity=".16"/><path d="M12 5h22a4 4 0 0 1 4 4v27H8V9a4 4 0 0 1 4-4Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M16 2h14v7H16z" fill="currentColor" opacity=".65"/><path d="M14 17h18M14 23h18M14 29h11" stroke="currentColor" strokeWidth="2"/><path d="M31 26v9m-4.5-4.5h9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg>
      <span>Plan</span>
    </Link>
  </>;
}

function blankPlan(workspace: DailyPlanWorkspace): DailyPlanInput {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const managed = workspace.manageScope === "managed_teams";
  return { title: "Daily Team Plan", plan_date: dateForTimeZone(new Date(), timezone), start_time: "08:00", end_time: "17:00", timezone, meeting_location: "", target_area: "", target_lat: null, target_lng: null, instructions: "", checklist: [], materials: [], audience_type: managed ? "team" : "company", team_id: managed ? workspace.teams[0]?.id ?? null : null, member_ids: [], series_id: null, week_start: null, territory: emptyPlanTerritory(), goals: emptyPlanGoals() };
}

function fromPlan(plan: DailyPlan, memberIds: string[]): DailyPlanInput {
  return { title: plan.title, plan_date: plan.plan_date, start_time: plan.start_time.slice(0, 5), end_time: plan.end_time.slice(0, 5), timezone: plan.timezone, meeting_location: plan.meeting_location, target_area: plan.target_area, target_lat: plan.target_lat, target_lng: plan.target_lng, instructions: plan.instructions, checklist: plan.checklist, materials: plan.materials, audience_type: plan.audience_type, team_id: plan.team_id, member_ids: memberIds, series_id: plan.series_id, week_start: plan.week_start, territory: { ...emptyPlanTerritory(), ...plan.territory }, goals: { ...emptyPlanGoals(), ...plan.goals } };
}

function PlanEditor({ companyId, workspace, editing, initialMode, prefill, onDone }: { companyId: string; workspace: DailyPlanWorkspace; editing: DailyPlan | null; initialMode: "day" | "week"; prefill?: DailyPlanInput | null; onDone: () => void }) {
  const [form, setForm] = useState<DailyPlanInput>(() => editing ? fromPlan(editing, workspace.recipients.filter((recipient) => recipient.plan_id === editing.id).map((recipient) => recipient.user_id)) : prefill ?? blankPlan(workspace));
  const [mode] = useState<"day" | "week">(editing?.series_id && editing.status === "draft" ? "week" : initialMode);
  const [seriesId] = useState(() => editing?.series_id ?? crypto.randomUUID());
  const [weekdays, setWeekdays] = useState<number[]>(() => editing?.series_id ? workspace.plans.filter((plan) => plan.series_id === editing.series_id).map((plan) => (new Date(`${plan.plan_date}T12:00:00Z`).getUTCDay() + 6) % 7) : [0, 1, 2, 3, 4]);
  const [checklistText, setChecklistText] = useState(() => editing?.checklist.join("\n") ?? "");
  const [materialsText, setMaterialsText] = useState(() => editing?.materials.join("\n") ?? "");
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [taskRecord, setTaskRecord] = useCompanyRecord<TaskList>("tasks", { tasks: [] });
  const tasks = normalizeTasks(taskRecord).tasks;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<DailyPlanStatus | null>(null);
  const save = useServerFn(saveDailyPlan);
  const saveSeries = useServerFn(saveDailyPlanSeries);
  const set = <K extends keyof DailyPlanInput>(key: K, value: DailyPlanInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const dates = mode === "week" ? weekDates(form.plan_date, weekdays) : [];
  const submit = async (status: DailyPlanStatus) => {
    let plan = { ...form, checklist: parsePlanList(checklistText), materials: parsePlanList(materialsText) };
    if (mode === "week") plan = { ...plan, series_id: seriesId, week_start: mondayForDate(form.plan_date), title: form.title.replace(/ · (Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/u, "") };
    plan = manualTerritoryIfNeeded(plan);
    const errors = validateDailyPlan(plan);
    if (mode === "week" && !dates.length) errors.push("Select at least one weekday for the weekly Plan.");
    if (errors.length) { setError(errors.join(" ")); return; }
    setError(""); setBusy(status);
    try {
      const result = mode === "week"
        ? await saveSeries({ data: { companyId, seriesId, status, dates, plan } })
        : await save({ data: { companyId, planId: editing?.id ?? null, status, plan } });
      if (Object.keys(assignments).length) setTaskRecord((current) => ({ tasks: normalizeTasks(current).tasks.map((task) => assignments[task.id] !== undefined ? { ...task, assignee: assignments[task.id]! } : task) }));
      toast.success(result.message); onDone();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Plan could not be saved"); }
    finally { setBusy(null); }
  };
  const published = editing?.status === "published";
  return <section className="rounded-lg border border-border bg-card p-4" aria-label={editing ? "Edit daily plan" : `Create ${mode} plan`}>
    <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-display text-lg font-bold">{editing ? "Edit Plan" : mode === "week" ? "Create plan for the week" : "Create plan for the day"}</h2><p className="text-xs text-muted-foreground">Complete the guided checklist, review a private draft or explicitly publish to selected teammates.</p></div><Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button></div>
    {prefill && !editing && <p role="status" className="mb-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs">Prefilled from a Stormy prospecting recommendation ({prefill.territory.source}, storm date {prefill.territory.source_date}). Review and edit every section. Nothing is saved, published or sent until you choose Save draft or Publish Plan.</p>}
    <CollapseSection title="1. Meeting & schedule" className="border-t border-border py-3">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2"><Label htmlFor="plan-title">Plan name</Label><Input id="plan-title" value={form.title} onChange={(event) => set("title", event.target.value)} /></div>
        <div><Label htmlFor="plan-date">{mode === "week" ? "Date within the planning week" : "Plan date"}</Label><Input id="plan-date" type="date" value={form.plan_date} onChange={(event) => set("plan_date", event.target.value)} />{mode === "week" && <p className="mt-1 text-xs text-muted-foreground">Week starts {mondayForDate(form.plan_date)}; each assignment keeps this timezone and schedule.</p>}</div>
        {mode === "week" && <fieldset className="md:col-span-2"><legend className="text-sm font-medium">Daily assignment dates</legend><div className="mt-2 flex flex-wrap gap-2">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, day) => <label key={label} className="flex min-h-9 items-center gap-2 rounded-md border border-border px-3 text-sm"><input type="checkbox" checked={weekdays.includes(day)} onChange={(event) => setWeekdays((current) => event.target.checked ? [...current, day] : current.filter((value) => value !== day))} />{label}</label>)}</div><p className="mt-2 text-xs text-muted-foreground">{dates.length ? `${dates.length} daily assignments: ${dates.join(", ")}` : "Choose at least one day."}</p></fieldset>}
        <div><Label htmlFor="plan-timezone">Timezone</Label><Input id="plan-timezone" value={form.timezone} onChange={(event) => set("timezone", event.target.value)} placeholder="America/Chicago" /></div>
        <div><Label htmlFor="plan-start">Start time</Label><Input id="plan-start" type="time" value={form.start_time} onChange={(event) => set("start_time", event.target.value)} /></div>
        <div><Label htmlFor="plan-end">End time</Label><Input id="plan-end" type="time" value={form.end_time} onChange={(event) => set("end_time", event.target.value)} /></div>
        <div className="md:col-span-2"><Label htmlFor="plan-meeting">Meeting location</Label><Input id="plan-meeting" value={form.meeting_location} onChange={(event) => set("meeting_location", event.target.value)} placeholder="Office, shop or agreed meeting place" /></div>
        <div className="md:col-span-2"><Label htmlFor="plan-target">Target knocking area or address</Label><AddressAutocomplete id="plan-target" value={form.target_area} onChange={(value) => setForm((current) => ({ ...current, target_area: value, target_lat: null, target_lng: null, territory: { ...emptyPlanTerritory(), label: value } }))} onPick={(suggestion) => setForm((current) => ({ ...current, target_area: suggestion.label, target_lat: Number.isFinite(suggestion.lat) ? suggestion.lat : null, target_lng: Number.isFinite(suggestion.lng) ? suggestion.lng : null, territory: { id: null, label: suggestion.label, source: "Address suggestion · no storm observation claimed", source_date: null, kind: "address" } }))} placeholder="Neighborhood, street or address" /><p className="mt-1 text-xs text-muted-foreground">Pick an existing address suggestion to attach map coordinates. Typed area names remain text-only; nothing is geocoded automatically.</p></div>
      </div>
    </CollapseSection>
    <CollapseSection title="2. Where to Knock, storm source & goals" className="border-t border-border py-3">
      <TerritoryAndGoals form={form} setForm={set} />
    </CollapseSection>
    <CollapseSection title="3. Instructions, tools & materials" className="border-t border-border py-3">
      <div className="grid gap-3">
        <div><Label htmlFor="plan-instructions">Clear instructions</Label><textarea id="plan-instructions" className="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.instructions} onChange={(event) => set("instructions", event.target.value)} placeholder="Where to start, safety expectations, goals and check-in steps" /></div>
        <div className="grid gap-3 md:grid-cols-2"><div><Label htmlFor="plan-checklist">Checklist · one item per line</Label><textarea id="plan-checklist" className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={checklistText} onChange={(event) => setChecklistText(event.target.value)} /></div><div><Label htmlFor="plan-materials">Materials to bring · one item per line</Label><textarea id="plan-materials" className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={materialsText} onChange={(event) => setMaterialsText(event.target.value)} /></div></div>
      </div>
    </CollapseSection>
    <CollapseSection title="4. Assign workers" className="border-t border-border py-3">
      <div className="grid gap-3 md:grid-cols-2">
        <div><Label htmlFor="plan-audience">Audience</Label><select id="plan-audience" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.audience_type} disabled={workspace.manageScope === "managed_teams"} onChange={(event) => set("audience_type", event.target.value as DailyPlanInput["audience_type"])}>{workspace.manageScope === "managed_teams" ? <option value="team">My managed team</option> : <><option value="company">Whole company</option><option value="team">Selected team</option><option value="members">Selected teammates</option></>}</select></div>
        {form.audience_type === "team" && <div><Label htmlFor="plan-team">Team</Label><select id="plan-team" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.team_id ?? ""} onChange={(event) => set("team_id", event.target.value || null)}><option value="">Choose a team</option>{workspace.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></div>}
      </div>
      {form.audience_type === "members" && <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-md border border-border p-3">{workspace.members.map((member) => <label key={member.user_id} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={form.member_ids.includes(member.user_id)} onChange={(event) => set("member_ids", event.target.checked ? [...form.member_ids, member.user_id] : form.member_ids.filter((id) => id !== member.user_id))} />{member.name}<span className="text-xs text-muted-foreground">{member.role}</span></label>)}</div>}
      <p className="mt-2 text-xs text-muted-foreground">{workspace.manageScope === "managed_teams" ? "You can publish only to a team where you are the recorded manager. " : ""}Company and team recipients are resolved from current membership when you publish or update. Removed recipients lose access to the plan.</p>
    </CollapseSection>
    <CollapseSection title="5. Prioritize due follow-ups" className="border-t border-border py-3">
      <FollowupAssignments tasks={tasks} members={workspace.members} assignments={assignments} onChange={(taskId, assignee) => setAssignments((current) => ({ ...current, [taskId]: assignee }))} />
      <p className="mt-2 text-xs text-muted-foreground">Assignments are saved to the existing shared task list only after the Plan is successfully saved or published.</p>
    </CollapseSection>
    <div className="mt-4"><GuidedReview territory={!!form.target_area.trim()} followups={!tasks.some((task) => task.status === "Open") || tasks.filter((task) => task.status === "Open").every((task) => !!(assignments[task.id] ?? task.assignee).trim())} schedule={!!form.meeting_location.trim() && form.end_time > form.start_time && (mode === "day" || dates.length > 0)} materials={parsePlanList(materialsText).length > 0} goals={[form.goals.weekly_leads, form.goals.daily_doors, form.goals.daily_calls, form.goals.daily_leads, form.goals.daily_followups, form.goals.daily_territories].some((value) => value > 0) && !!form.goals.basis_note.trim()} /></div>
    {error && <p role="alert" className="mt-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
    <div className="mt-4 flex flex-wrap justify-end gap-2">
      {!published && <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void submit("draft")}>{busy === "draft" ? "Saving…" : "Save draft"}</Button>}
      <Button type="button" disabled={busy !== null} onClick={() => void submit("published")}><CalendarDays className="h-4 w-4" />{busy === "published" ? "Publishing…" : published ? "Update published Plan" : "Publish Plan"}</Button>
    </div>
  </section>;
}

function PlanCard({ plan, workspace, onEdit, onAcknowledge, ackBusy }: { plan: DailyPlan; workspace: DailyPlanWorkspace; onEdit?: () => void; onAcknowledge: () => void; ackBusy: boolean }) {
  const acknowledgement = currentAcknowledgement(plan, workspace.acknowledgements, workspace.currentUserId);
  const previousAcknowledgement = workspace.acknowledgements.find((row) => row.plan_id === plan.id && row.user_id === workspace.currentUserId);
  const recipients = workspace.recipients.filter((row) => row.plan_id === plan.id);
  const progress = acknowledgementProgress(plan, workspace.recipients, workspace.acknowledgements);
  const editable = canEditDailyPlan(workspace, plan);
  const memberName = (id: string) => workspace.members.find((member) => member.user_id === id)?.name ?? "Former or unavailable member";
  return <article className="rounded-lg border border-border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-display text-lg font-bold">{plan.title}</h3><Badge variant={plan.status === "published" ? "default" : "outline"}>{plan.status}</Badge>{plan.series_id && <Badge variant="outline">Weekly series</Badge>}{plan.plan_date === dateForTimeZone(new Date(), plan.timezone) && <Badge variant="outline">Today</Badge>}</div><p className="mt-1 text-sm font-medium">{new Date(`${plan.plan_date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })} · {plan.start_time.slice(0, 5)}–{plan.end_time.slice(0, 5)}</p><p className="text-xs text-muted-foreground">{plan.timezone}</p></div>{onEdit && <Button size="sm" variant="outline" onClick={onEdit}><Pencil className="h-4 w-4" />Edit</Button>}</div>
    <div className="mt-3 grid gap-2 text-sm md:grid-cols-2"><p><span className="font-semibold">Meet:</span> {plan.meeting_location}</p><p><span className="font-semibold">Target:</span> {plan.target_area}</p></div>
    <p className="mt-2 text-xs text-muted-foreground">Territory source: {plan.territory?.source ?? "Manual area entry"}{plan.territory?.source_date ? ` · ${plan.territory.source_date}` : " · no observation date claimed"}</p>
    <details className="mt-2 rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Goals & target basis</summary><div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-6"><span>Weekly leads: <strong>{plan.goals?.weekly_leads ?? 0}</strong></span><span>Daily doors: <strong>{plan.goals?.daily_doors ?? 0}</strong></span><span>Daily calls: <strong>{plan.goals?.daily_calls ?? 0}</strong></span><span>Daily leads: <strong>{plan.goals?.daily_leads ?? 0}</strong></span><span>Follow-ups: <strong>{plan.goals?.daily_followups ?? 0}</strong></span><span>Areas: <strong>{plan.goals?.daily_territories ?? 0}</strong></span></div><p className="mt-2 text-xs text-muted-foreground">{plan.goals?.basis_note ?? "Legacy plan with no activity targets; no conversion basis is claimed."}</p></details>
    {plan.target_lat !== null && plan.target_lng !== null && <Link to="/dashboard/storm" search={{ lat: plan.target_lat, lng: plan.target_lng, zoom: 13 }} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-ink-primary hover:underline"><MapPin className="h-3.5 w-3.5" />Open saved target on map</Link>}
    <details className="mt-3 rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Instructions</summary><p className="mt-2 whitespace-pre-wrap text-sm">{plan.instructions}</p></details>
    <details className="mt-2 rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Checklist & materials</summary><div className="mt-2 grid gap-3 md:grid-cols-2"><div><p className="text-xs font-semibold uppercase text-muted-foreground">Checklist</p>{plan.checklist.length ? <ul className="mt-1 list-disc pl-5 text-sm">{plan.checklist.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="text-sm text-muted-foreground">No checklist items.</p>}</div><div><p className="text-xs font-semibold uppercase text-muted-foreground">Bring</p>{plan.materials.length ? <ul className="mt-1 list-disc pl-5 text-sm">{plan.materials.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="text-sm text-muted-foreground">No materials listed.</p>}</div></div></details>
    {editable ? <div className="mt-3 rounded-md bg-muted/40 p-3 text-sm"><p className="font-semibold">{plan.status === "published" ? `${progress.acknowledged}/${progress.assigned} acknowledged` : "Draft recipients"}</p>{recipients.length ? <details className="mt-1"><summary className="cursor-pointer text-xs text-muted-foreground">View recipients and responses</summary><ul className="mt-2 space-y-1 text-xs">{recipients.map((recipient) => { const previous = workspace.acknowledgements.find((row) => row.plan_id === plan.id && row.user_id === recipient.user_id); const ack = currentAcknowledgement(plan, workspace.acknowledgements, recipient.user_id); return <li key={recipient.user_id} className="flex justify-between gap-3"><span>{memberName(recipient.user_id)}</span><span>{ack ? `Acknowledged ${new Date(ack.acknowledged_at).toLocaleString()}` : previous ? "Earlier response — updated plan not acknowledged" : "Not acknowledged"}</span></li>; })}</ul></details> : <p className="mt-1 text-xs text-muted-foreground">Recipients will be resolved when published.</p>}</div> : <div className="mt-3">{acknowledgement ? <p className="inline-flex items-center gap-2 text-sm font-medium text-kpi-green"><Check className="h-4 w-4" />Acknowledged {new Date(acknowledgement.acknowledged_at).toLocaleString()}</p> : <div className="space-y-2">{previousAcknowledgement && <p className="text-xs text-muted-foreground">This plan changed after your earlier acknowledgement.</p>}<Button size="sm" disabled={ackBusy} onClick={onAcknowledge}><Check className="h-4 w-4" />{ackBusy ? "Saving…" : "Got it"}</Button></div>}</div>}
  </article>;
}

export function DailyPlanPage() {
  const { active } = useCompany();
  const workspace = useDailyPlanWorkspace(active.companyId);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<DailyPlan | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [createMode, setCreateMode] = useState<"day" | "week">("day");
  const [prefill, setPrefill] = useState<DailyPlanInput | null>(null);
  const search = useSearch({ strict: false }) as { prospect?: string };
  const [ackBusy, setAckBusy] = useState<string | null>(null);
  const acknowledge = useServerFn(acknowledgeDailyPlan);
  const markRead = useServerFn(markDailyPlanRead);
  const markedVersion = useRef("");
  const unreadKey = workspace.data ? unreadLeadershipPlans(workspace.data.plans, workspace.data.recipients, workspace.data.reads, workspace.data.currentUserId).map((plan) => `${plan.id}:${plan.updated_at}`).join("|") : "";
  useEffect(() => {
    if (!unreadKey || markedVersion.current === unreadKey) return;
    markedVersion.current = unreadKey;
    const unread = workspace.data ? unreadLeadershipPlans(workspace.data.plans, workspace.data.recipients, workspace.data.reads, workspace.data.currentUserId) : [];
    void Promise.all(unread.map((plan) => markRead({ data: { companyId: active.companyId, planId: plan.id } })))
      .then(() => queryClient.invalidateQueries({ queryKey: ["daily-plan-workspace", active.companyId] }))
      .catch(() => toast.error("Plan opened, but its read state could not be saved"));
  }, [active.companyId, markRead, queryClient, unreadKey, workspace.data]);
  const reload = async () => { await queryClient.invalidateQueries({ queryKey: ["daily-plan-workspace", active.companyId] }); };
  const acknowledgePlan = async (planId: string) => {
    setAckBusy(planId);
    try { await acknowledge({ data: { companyId: active.companyId, planId } }); toast.success("Plan acknowledged"); await reload(); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "Acknowledgement failed"); }
    finally { setAckBusy(null); }
  };
  const orderedPlans = workspace.data ? [...workspace.data.plans].sort((a, b) => workspace.data.canManage ? b.plan_date.localeCompare(a.plan_date) || a.start_time.localeCompare(b.start_time) : a.plan_date.localeCompare(b.plan_date) || a.start_time.localeCompare(b.start_time)) : [];
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return <div className="mx-auto max-w-5xl space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-display text-2xl font-bold">{workspace.data?.canManage ? "Daily Team Plan" : "My plan"}</h1><p className="text-sm text-muted-foreground">{workspace.data?.canManage ? "Guide territories, follow-ups and goals, then inspect actual team activity." : "Your ordered assignments, instructions, acknowledgements and actual activity."}</p></div>{workspace.data?.canManage && !editorOpen && (workspace.data.manageScope === "company" || workspace.data.teams.length > 0) && <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setEditing(null); setCreateMode("day"); setEditorOpen(true); }}><Plus className="h-4 w-4" />Create plan for the day</Button><Button onClick={() => { setEditing(null); setCreateMode("week"); setEditorOpen(true); }}><CalendarDays className="h-4 w-4" />Create plan for the week</Button></div>}</div>
    <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">Updates appear in Today's Briefing and the company notification bell. Opening marks the current version read; Got it acknowledges separately. No email is sent.</p>
    {workspace.data?.manageScope === "managed_teams" && workspace.data.teams.length === 0 && <p role="status" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">No team currently lists you as its manager. An owner can assign your existing manager role to a team before you publish.</p>}
    <PersonalRoutePanel companyId={active.companyId} />
    {workspace.isPending ? <p className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">Loading plans…</p> : workspace.isError ? <div role="alert" className="rounded-lg border border-destructive/30 bg-card p-6"><p className="text-sm text-destructive">Daily plans could not be loaded.</p><Button className="mt-3" variant="outline" onClick={() => void workspace.refetch()}>Try again</Button></div> : workspace.data && <>
      {workspace.data.canManage && editorOpen && <PlanEditor key={editing?.id ?? (prefill ? `prospect:${prefill.territory.id}:${prefill.member_ids.join(",")}:${prefill.team_id ?? ""}` : createMode)} companyId={active.companyId} workspace={workspace.data} editing={editing} initialMode={createMode} prefill={prefill} onDone={() => { setEditorOpen(false); setEditing(null); setPrefill(null); void reload(); }} />}
      {workspace.data.canManage && <ProspectingPanel companyId={active.companyId} workspace={workspace.data} timezone={browserTimezone} initialDate={search.prospect ?? null} onReview={(draft) => { setEditing(null); setCreateMode("day"); setPrefill(draft); setEditorOpen(true); window.scrollTo({ top: 0 }); }} onOpenExisting={(plan) => { setPrefill(null); setEditing(plan); setEditorOpen(true); window.scrollTo({ top: 0 }); }} />}
      {workspace.data.canManage && <TeamScorecardPanel companyId={active.companyId} timezone={browserTimezone} />}
      {workspace.data.canManage && <SalesMeetingPanel companyId={active.companyId} />}
      {workspace.data.plans.length === 0 ? <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center"><ClipboardList className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-display text-lg font-bold">{workspace.data.canManage ? "No Daily Team Plan yet" : "No assignments yet"}</h2><p className="mt-1 text-sm text-muted-foreground">{workspace.data.canManage ? "Create a draft, choose an authorized audience, then publish when ready." : "Your owner, administrator or team manager has not published a plan assigned to you."}</p></div> : <div className="space-y-3">{orderedPlans.map((plan) => <PlanCard key={plan.id} plan={plan} workspace={workspace.data!} {...(canEditDailyPlan(workspace.data!, plan) ? { onEdit: () => { setEditing(plan); setEditorOpen(true); } } : {})} onAcknowledge={() => void acknowledgePlan(plan.id)} ackBusy={ackBusy === plan.id} />)}</div>}
    </>}
  </div>;
}
