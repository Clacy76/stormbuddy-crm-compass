import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, Check, ClipboardList, EyeOff, MapPin, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";
import { CollapseSection } from "@/components/app/CollapseSection";
import { useStored } from "@/components/app/P2";
import { useCompany } from "@/lib/company";
import { canShowTeamInviteAction } from "@/lib/team-invites";
import { acknowledgeDailyPlan, getDailyPlanWorkspace, saveDailyPlan } from "@/lib/daily-plan.functions";
import { acknowledgementProgress, dateForTimeZone, parsePlanList, plansForToday, validateDailyPlan, type DailyPlan, type DailyPlanInput, type DailyPlanStatus, type DailyPlanWorkspace } from "@/lib/daily-plan";

function useWorkspace(companyId: string) {
  const load = useServerFn(getDailyPlanWorkspace);
  return useQuery({ queryKey: ["daily-plan-workspace", companyId], queryFn: () => load({ data: { companyId } }), staleTime: 20_000 });
}

export function DailyPlanAction({ displayedRole }: { displayedRole?: string }) {
  const { active } = useCompany();
  if (!canShowTeamInviteAction(active.role, displayedRole ?? active.role)) return null;
  return <>
    <Button asChild size="sm" variant="outline" className="sm-only"><Link to="/dashboard/plan" aria-label="Open daily team Plan"><CalendarDays className="h-4 w-4" />Plan</Link></Button>
    <Link to="/dashboard/plan" className="wb-only wb-plan-action" aria-label="Open daily team Plan">
      <svg viewBox="0 0 46 40" className="wb-plan-svg" aria-hidden="true"><path d="M12 5h22a4 4 0 0 1 4 4v27H8V9a4 4 0 0 1 4-4Z" fill="currentColor" opacity=".16"/><path d="M12 5h22a4 4 0 0 1 4 4v27H8V9a4 4 0 0 1 4-4Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M16 2h14v7H16z" fill="currentColor" opacity=".65"/><path d="M14 17h18M14 23h18M14 29h11" stroke="currentColor" strokeWidth="2"/><path d="M31 26v9m-4.5-4.5h9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg>
      <span>Plan</span>
    </Link>
  </>;
}

export function DailyPlanSummary() {
  const { active } = useCompany();
  const workspace = useWorkspace(active.companyId);
  const [hidden, setHidden] = useStored<boolean>(`sb-plan-hidden-${active.companyId}`, false);
  const today = useMemo(() => plansForToday(workspace.data?.plans ?? [], new Date()), [workspace.data?.plans]);
  if (hidden) return <Button size="sm" variant="outline" onClick={() => setHidden(false)}><ClipboardList className="h-4 w-4" />Show today's plan</Button>;
  return <section aria-label="Today's team plan" className="rounded-lg border border-border bg-card">
    <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
      <div className="flex items-center gap-2"><ClipboardList className="h-4 w-4 text-ink-primary" /><h2 className="font-display text-sm font-bold">{workspace.data?.canManage ? "Today's Plan" : "My plan"}</h2><Badge variant="outline">{today.length} today</Badge></div>
      <div className="flex items-center gap-1"><Button asChild size="sm" variant="ghost"><Link to="/dashboard/plan">Open</Link></Button><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Hide today's plan" onClick={() => setHidden(true)}><EyeOff className="h-4 w-4" /></Button></div>
    </div>
    <div className="px-4 py-3 text-sm">
      {workspace.isPending ? <p className="text-muted-foreground">Loading plan…</p> : workspace.isError ? <div className="flex items-center justify-between gap-3"><p className="text-destructive">Plan could not be loaded.</p><Button size="sm" variant="outline" onClick={() => void workspace.refetch()}>Try again</Button></div> : today.length === 0 ? <p className="text-muted-foreground">{workspace.data?.canManage ? "No published plan is dated today. Open Plan to draft or publish one." : "No published assignment for you today."}</p> : <ul className="space-y-2">{today.map((plan) => {
        const progress = acknowledgementProgress(plan.id, workspace.data?.recipients ?? [], workspace.data?.acknowledgements ?? []);
        return <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2"><div><Link to="/dashboard/plan" className="font-medium text-ink-primary hover:underline">{plan.title}</Link><p className="text-xs text-muted-foreground">{plan.start_time}–{plan.end_time} · {plan.meeting_location}</p></div>{workspace.data?.canManage && <span className="text-xs font-medium">{progress.acknowledged}/{progress.assigned} acknowledged</span>}</li>;
      })}</ul>}
    </div>
  </section>;
}

function blankPlan(): DailyPlanInput {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return { title: "Daily team plan", plan_date: dateForTimeZone(new Date(), timezone), start_time: "08:00", end_time: "17:00", timezone, meeting_location: "", target_area: "", target_lat: null, target_lng: null, instructions: "", checklist: [], materials: [], audience_type: "company", team_id: null, member_ids: [] };
}

function fromPlan(plan: DailyPlan, memberIds: string[]): DailyPlanInput {
  return { title: plan.title, plan_date: plan.plan_date, start_time: plan.start_time.slice(0, 5), end_time: plan.end_time.slice(0, 5), timezone: plan.timezone, meeting_location: plan.meeting_location, target_area: plan.target_area, target_lat: plan.target_lat, target_lng: plan.target_lng, instructions: plan.instructions, checklist: plan.checklist, materials: plan.materials, audience_type: plan.audience_type, team_id: plan.team_id, member_ids: memberIds };
}

function PlanEditor({ companyId, workspace, editing, onDone }: { companyId: string; workspace: DailyPlanWorkspace; editing: DailyPlan | null; onDone: () => void }) {
  const [form, setForm] = useState<DailyPlanInput>(() => editing ? fromPlan(editing, workspace.recipients.filter((recipient) => recipient.plan_id === editing.id).map((recipient) => recipient.user_id)) : blankPlan());
  const [checklistText, setChecklistText] = useState(() => editing?.checklist.join("\n") ?? "");
  const [materialsText, setMaterialsText] = useState(() => editing?.materials.join("\n") ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<DailyPlanStatus | null>(null);
  const save = useServerFn(saveDailyPlan);
  const set = <K extends keyof DailyPlanInput>(key: K, value: DailyPlanInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (status: DailyPlanStatus) => {
    const plan = { ...form, checklist: parsePlanList(checklistText), materials: parsePlanList(materialsText) };
    const errors = validateDailyPlan(plan);
    if (errors.length) { setError(errors.join(" ")); return; }
    setError(""); setBusy(status);
    try {
      const result = await save({ data: { companyId, planId: editing?.id ?? null, status, plan } });
      toast.success(result.message); onDone();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Plan could not be saved"); }
    finally { setBusy(null); }
  };
  const published = editing?.status === "published";
  return <section className="rounded-lg border border-border bg-card p-4" aria-label={editing ? "Edit daily plan" : "Create daily plan"}>
    <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-display text-lg font-bold">{editing ? "Edit Plan" : "New Plan"}</h2><p className="text-xs text-muted-foreground">Save a private draft or explicitly publish to the selected teammates.</p></div>{editing && <Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button>}</div>
    <CollapseSection title="Schedule & place" className="border-t border-border py-3">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2"><Label htmlFor="plan-title">Plan name</Label><Input id="plan-title" value={form.title} onChange={(event) => set("title", event.target.value)} /></div>
        <div><Label htmlFor="plan-date">Plan date</Label><Input id="plan-date" type="date" value={form.plan_date} onChange={(event) => set("plan_date", event.target.value)} /></div>
        <div><Label htmlFor="plan-timezone">Timezone</Label><Input id="plan-timezone" value={form.timezone} onChange={(event) => set("timezone", event.target.value)} placeholder="America/Chicago" /></div>
        <div><Label htmlFor="plan-start">Start time</Label><Input id="plan-start" type="time" value={form.start_time} onChange={(event) => set("start_time", event.target.value)} /></div>
        <div><Label htmlFor="plan-end">End time</Label><Input id="plan-end" type="time" value={form.end_time} onChange={(event) => set("end_time", event.target.value)} /></div>
        <div className="md:col-span-2"><Label htmlFor="plan-meeting">Meeting location</Label><Input id="plan-meeting" value={form.meeting_location} onChange={(event) => set("meeting_location", event.target.value)} placeholder="Office, shop or agreed meeting place" /></div>
        <div className="md:col-span-2"><Label htmlFor="plan-target">Target knocking area or address</Label><AddressAutocomplete id="plan-target" value={form.target_area} onChange={(value) => setForm((current) => ({ ...current, target_area: value, target_lat: null, target_lng: null }))} onPick={(suggestion) => setForm((current) => ({ ...current, target_area: suggestion.label, target_lat: Number.isFinite(suggestion.lat) ? suggestion.lat : null, target_lng: Number.isFinite(suggestion.lng) ? suggestion.lng : null }))} placeholder="Neighborhood, street or address" /><p className="mt-1 text-xs text-muted-foreground">Pick an existing address suggestion to attach map coordinates. Typed area names remain text-only; nothing is geocoded automatically.</p></div>
      </div>
    </CollapseSection>
    <CollapseSection title="Instructions, checklist & materials" className="border-t border-border py-3">
      <div className="grid gap-3">
        <div><Label htmlFor="plan-instructions">Clear instructions</Label><textarea id="plan-instructions" className="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.instructions} onChange={(event) => set("instructions", event.target.value)} placeholder="Where to start, safety expectations, goals and check-in steps" /></div>
        <div className="grid gap-3 md:grid-cols-2"><div><Label htmlFor="plan-checklist">Checklist · one item per line</Label><textarea id="plan-checklist" className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={checklistText} onChange={(event) => setChecklistText(event.target.value)} /></div><div><Label htmlFor="plan-materials">Materials to bring · one item per line</Label><textarea id="plan-materials" className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={materialsText} onChange={(event) => setMaterialsText(event.target.value)} /></div></div>
      </div>
    </CollapseSection>
    <CollapseSection title="Assign teammates" className="border-t border-border py-3">
      <div className="grid gap-3 md:grid-cols-2">
        <div><Label htmlFor="plan-audience">Audience</Label><select id="plan-audience" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.audience_type} onChange={(event) => set("audience_type", event.target.value as DailyPlanInput["audience_type"])}><option value="company">Whole company</option><option value="team">Selected team</option><option value="members">Selected teammates</option></select></div>
        {form.audience_type === "team" && <div><Label htmlFor="plan-team">Team</Label><select id="plan-team" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.team_id ?? ""} onChange={(event) => set("team_id", event.target.value || null)}><option value="">Choose a team</option>{workspace.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></div>}
      </div>
      {form.audience_type === "members" && <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-md border border-border p-3">{workspace.members.map((member) => <label key={member.user_id} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={form.member_ids.includes(member.user_id)} onChange={(event) => set("member_ids", event.target.checked ? [...form.member_ids, member.user_id] : form.member_ids.filter((id) => id !== member.user_id))} />{member.name}<span className="text-xs text-muted-foreground">{member.role}</span></label>)}</div>}
      <p className="mt-2 text-xs text-muted-foreground">Company and team recipients are resolved from current membership when you publish or update. Removed recipients lose access to the plan.</p>
    </CollapseSection>
    {error && <p role="alert" className="mt-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
    <div className="mt-4 flex flex-wrap justify-end gap-2">
      {!published && <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void submit("draft")}>{busy === "draft" ? "Saving…" : "Save draft"}</Button>}
      <Button type="button" disabled={busy !== null} onClick={() => void submit("published")}><CalendarDays className="h-4 w-4" />{busy === "published" ? "Publishing…" : published ? "Update published Plan" : "Publish Plan"}</Button>
    </div>
  </section>;
}

function PlanCard({ plan, workspace, onEdit, onAcknowledge, ackBusy }: { plan: DailyPlan; workspace: DailyPlanWorkspace; onEdit?: () => void; onAcknowledge: () => void; ackBusy: boolean }) {
  const acknowledgement = workspace.acknowledgements.find((row) => row.plan_id === plan.id && row.user_id === workspace.currentUserId);
  const recipients = workspace.recipients.filter((row) => row.plan_id === plan.id);
  const progress = acknowledgementProgress(plan.id, workspace.recipients, workspace.acknowledgements);
  const memberName = (id: string) => workspace.members.find((member) => member.user_id === id)?.name ?? "Former or unavailable member";
  return <article className="rounded-lg border border-border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-display text-lg font-bold">{plan.title}</h3><Badge variant={plan.status === "published" ? "default" : "outline"}>{plan.status}</Badge>{plan.plan_date === dateForTimeZone(new Date(), plan.timezone) && <Badge variant="outline">Today</Badge>}</div><p className="mt-1 text-sm font-medium">{new Date(`${plan.plan_date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })} · {plan.start_time.slice(0, 5)}–{plan.end_time.slice(0, 5)}</p><p className="text-xs text-muted-foreground">{plan.timezone}</p></div>{onEdit && <Button size="sm" variant="outline" onClick={onEdit}><Pencil className="h-4 w-4" />Edit</Button>}</div>
    <div className="mt-3 grid gap-2 text-sm md:grid-cols-2"><p><span className="font-semibold">Meet:</span> {plan.meeting_location}</p><p><span className="font-semibold">Target:</span> {plan.target_area}</p></div>
    {plan.target_lat !== null && plan.target_lng !== null && <Link to="/dashboard/storm" search={{ lat: plan.target_lat, lng: plan.target_lng, zoom: 13 }} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-ink-primary hover:underline"><MapPin className="h-3.5 w-3.5" />Open saved target on map</Link>}
    <details className="mt-3 rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Instructions</summary><p className="mt-2 whitespace-pre-wrap text-sm">{plan.instructions}</p></details>
    <details className="mt-2 rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Checklist & materials</summary><div className="mt-2 grid gap-3 md:grid-cols-2"><div><p className="text-xs font-semibold uppercase text-muted-foreground">Checklist</p>{plan.checklist.length ? <ul className="mt-1 list-disc pl-5 text-sm">{plan.checklist.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="text-sm text-muted-foreground">No checklist items.</p>}</div><div><p className="text-xs font-semibold uppercase text-muted-foreground">Bring</p>{plan.materials.length ? <ul className="mt-1 list-disc pl-5 text-sm">{plan.materials.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="text-sm text-muted-foreground">No materials listed.</p>}</div></div></details>
    {workspace.canManage ? <div className="mt-3 rounded-md bg-muted/40 p-3 text-sm"><p className="font-semibold">{plan.status === "published" ? `${progress.acknowledged}/${progress.assigned} acknowledged` : "Draft recipients"}</p>{recipients.length ? <details className="mt-1"><summary className="cursor-pointer text-xs text-muted-foreground">View recipients and responses</summary><ul className="mt-2 space-y-1 text-xs">{recipients.map((recipient) => { const ack = workspace.acknowledgements.find((row) => row.plan_id === plan.id && row.user_id === recipient.user_id); return <li key={recipient.user_id} className="flex justify-between gap-3"><span>{memberName(recipient.user_id)}</span><span>{ack ? `Acknowledged ${new Date(ack.acknowledged_at).toLocaleString()}` : "Not acknowledged"}</span></li>; })}</ul></details> : <p className="mt-1 text-xs text-muted-foreground">Recipients will be resolved when published.</p>}</div> : <div className="mt-3">{acknowledgement ? <p className="inline-flex items-center gap-2 text-sm font-medium text-kpi-green"><Check className="h-4 w-4" />Acknowledged {new Date(acknowledgement.acknowledged_at).toLocaleString()}</p> : <Button size="sm" disabled={ackBusy} onClick={onAcknowledge}><Check className="h-4 w-4" />{ackBusy ? "Saving…" : "Acknowledge Plan"}</Button>}</div>}
  </article>;
}

export function DailyPlanPage() {
  const { active } = useCompany();
  const workspace = useWorkspace(active.companyId);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<DailyPlan | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [ackBusy, setAckBusy] = useState<string | null>(null);
  const acknowledge = useServerFn(acknowledgeDailyPlan);
  const reload = async () => { await queryClient.invalidateQueries({ queryKey: ["daily-plan-workspace", active.companyId] }); };
  const acknowledgePlan = async (planId: string) => {
    setAckBusy(planId);
    try { await acknowledge({ data: { companyId: active.companyId, planId } }); toast.success("Plan acknowledged"); await reload(); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "Acknowledgement failed"); }
    finally { setAckBusy(null); }
  };
  return <div className="mx-auto max-w-5xl space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-display text-2xl font-bold">{workspace.data?.canManage ? "Daily team Plan" : "My plan"}</h1><p className="text-sm text-muted-foreground">{workspace.data?.canManage ? "One published set of marching orders for the right teammates." : "Your published assignments, instructions and acknowledgements."}</p></div>{workspace.data?.canManage && !editorOpen && <Button onClick={() => { setEditing(null); setEditorOpen(true); }}><Plus className="h-4 w-4" />New Plan</Button>}</div>
    <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">Updates appear in the dashboard and company notification bell. This workflow does not depend on invitation email and sends no email.</p>
    {workspace.isPending ? <p className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">Loading plans…</p> : workspace.isError ? <div role="alert" className="rounded-lg border border-destructive/30 bg-card p-6"><p className="text-sm text-destructive">Daily plans could not be loaded.</p><Button className="mt-3" variant="outline" onClick={() => void workspace.refetch()}>Try again</Button></div> : workspace.data && <>
      {workspace.data.canManage && editorOpen && <PlanEditor key={editing?.id ?? "new"} companyId={active.companyId} workspace={workspace.data} editing={editing} onDone={() => { setEditorOpen(false); setEditing(null); void reload(); }} />}
      {workspace.data.plans.length === 0 ? <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center"><ClipboardList className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-display text-lg font-bold">{workspace.data.canManage ? "No daily plans yet" : "No assignments yet"}</h2><p className="mt-1 text-sm text-muted-foreground">{workspace.data.canManage ? "Create a draft, choose the audience, then publish when ready." : "Your owner or administrator has not published a plan assigned to you."}</p></div> : <div className="space-y-3">{workspace.data.plans.map((plan) => <PlanCard key={plan.id} plan={plan} workspace={workspace.data!} {...(workspace.data.canManage ? { onEdit: () => { setEditing(plan); setEditorOpen(true); } } : {})} onAcknowledge={() => void acknowledgePlan(plan.id)} ackBusy={ackBusy === plan.id} />)}</div>}
    </>}
  </div>;
}
