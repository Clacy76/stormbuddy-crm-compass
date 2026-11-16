import { useMemo } from "react";
import { Check, ClipboardList, DoorOpen, EyeOff, ListTodo, Sun } from "lucide-react";
import { PlanScorecards } from "@/components/app/PlanScorecards";
import { SalesMeetingBriefing } from "@/components/app/SalesMeetings";
import { useStored } from "@/components/app/P2";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { BriefItem } from "@/lib/phase2";
import { useCompany } from "@/lib/company";
import { briefingSignal, dateForTimeZone, plansForToday, unreadLeadershipPlans } from "@/lib/daily-plan";
import { useDailyPlanWorkspace } from "@/components/app/DailyPlan";
import { useLang } from "@/components/app/Language";
import { useLocalGreeting } from "@/lib/use-local-greeting";

const TODAY = new Date().toISOString().slice(0, 10);
type Saved = { date: string; items: { id: string; done: boolean }[] };
const roleLabels: Record<string, string> = { owner: "Owner", admin: "Admin", pm: "Production manager", sales_manager: "Sales manager", office: "Office", crew: "Crew", sales: "Sales" };

/** The single daily briefing: CRM review items, assigned leadership plans and the user's own open tasks. */
export function DailyBriefing({ role, newLeads, activeJobs, stormHits, pendingTasks }: { role: string; newLeads: number; activeJobs: number; stormHits: number; pendingTasks: number }) {
  const { active } = useCompany();
  const { lang } = useLang();
  const greeting = useLocalGreeting(lang);
  const planQuery = useDailyPlanWorkspace(active.companyId);
  const workspace = planQuery.data;
  const unreadPlans = useMemo(() => workspace ? unreadLeadershipPlans(workspace.plans, workspace.recipients, workspace.reads, workspace.currentUserId) : [], [workspace]);
  const assignedToday = useMemo(() => {
    if (!workspace) return [];
    const assigned = workspace.plans.filter((plan) => workspace.recipients.some((row) => row.plan_id === plan.id && row.user_id === workspace.currentUserId));
    return plansForToday(assigned, new Date());
  }, [workspace]);
  const briefingPlans = [...unreadPlans, ...assignedToday.filter((plan) => !unreadPlans.some((unread) => unread.id === plan.id))].sort((a, b) => a.plan_date.localeCompare(b.plan_date) || a.start_time.localeCompare(b.start_time)).slice(0, 2);
  const signal = briefingSignal(unreadPlans.length, pendingTasks);
  const items = useMemo<BriefItem[]>(() => {
    const next: BriefItem[] = [];
    if (newLeads > 0) next.push({ id: "leads", text: `${newLeads} new lead${newLeads === 1 ? "" : "s"}`, link: "/dashboard/leads" });
    if (stormHits > 0) next.push({ id: "storm", text: `${stormHits} lead${stormHits === 1 ? "" : "s"} with recent hail matches`, link: "/dashboard/storm" });
    if (activeJobs > 0) next.push({ id: "jobs", text: `${activeJobs} active job${activeJobs === 1 ? "" : "s"} in your ${role === "owner" ? "company" : "assigned work"}`, link: "/dashboard/jobs" });
    return next;
  }, [activeJobs, newLeads, role, stormHits]);
  const [saved, setSaved] = useStored<Saved>("sb-briefing", { date: TODAY, items: [] });
  const [hidden, setHidden] = useStored<boolean>("sb-brief-hidden", false);
  const state: Saved = saved.date === TODAY ? saved : { date: TODAY, items: [] };
  const checked = new Set(state.items.filter((i) => i.done).map((i) => i.id));
  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSaved({ date: TODAY, items: items.map((i) => ({ id: i.id, done: next.has(i.id) })) });
  };
  const done = items.filter((i) => checked.has(i.id)).length;
  const signalClass = signal.tone === "leadership" ? "sb-briefing-leadership" : signal.tone === "tasks" ? "sb-briefing-tasks" : "";
  if (hidden) return <Button size="sm" variant="outline" className={signalClass} onClick={() => setHidden(false)}><Sun className="h-4 w-4 text-ink-primary" />Show today's briefing{unreadPlans.length > 0 ? ` · ${unreadPlans.length} unread plan${unreadPlans.length === 1 ? "" : "s"}` : ""}</Button>;
  return (
    <section aria-label="Daily briefing" className={`overflow-hidden rounded-lg border bg-gradient-to-br from-storm to-card shadow-sm ${signalClass}`}>
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{roleLabels[role] ?? "Team"} · Today</p>
          <h2 className="mt-0.5 font-display text-lg font-bold text-ink"><span translate="no">{greeting}. </span>You have {activeJobs} active {activeJobs === 1 ? "job" : "jobs"} and {newLeads} new {newLeads === 1 ? "lead" : "leads"}.</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {unreadPlans.length > 0 && <Link to="/dashboard/plan" className="sb-briefing-badge sb-briefing-green-badge"><ClipboardList className="h-3.5 w-3.5" />New leadership instructions · {unreadPlans.length} unread</Link>}
            {signal.showPendingBadge && <Link to="/dashboard/calendar" className="sb-briefing-badge sb-briefing-blue-badge"><ListTodo className="h-3.5 w-3.5" />{pendingTasks} pending assigned task{pendingTasks === 1 ? "" : "s"}</Link>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {items.length > 0 && <span className="text-xs font-semibold text-muted-foreground">{done}/{items.length} reviewed</span>}
          <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:bg-primary/10 hover:text-ink-primary" aria-label="Hide daily briefing" title="Hide daily briefing" onClick={() => setHidden(true)}><EyeOff className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="border-b border-border/50 px-4 py-3" aria-label="Daily Team Plan">
        <div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><ClipboardList className="h-4 w-4" />Daily Team Plan</p><Link to="/dashboard/plan" className="text-xs font-semibold text-ink-primary hover:underline">Open Plan</Link></div>
        {planQuery.isPending ? <p className="mt-2 text-sm text-muted-foreground">Loading assigned plan…</p> : planQuery.isError ? <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-destructive">Plan could not be loaded.</p><Button size="sm" variant="outline" onClick={() => void planQuery.refetch()}>Try again</Button></div> : briefingPlans.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No unread or current leadership plan assigned to you.</p> : <ul className="mt-2 space-y-2">{briefingPlans.map((plan) => {
          const unread = unreadPlans.some((row) => row.id === plan.id);
          return <li key={plan.id} className="rounded-md border border-border/60 bg-card/60 px-3 py-2 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><Link to="/dashboard/plan" className="min-w-0 flex-1"><span className="block font-semibold text-ink-primary">{plan.title}</span><span className="block text-xs text-muted-foreground">{plan.plan_date} · {plan.start_time.slice(0, 5)}–{plan.end_time.slice(0, 5)} {plan.timezone} · {plan.meeting_location}</span><span className="mt-1 block text-xs font-medium text-ink-primary">Where to knock: {plan.target_area}</span><span className="block text-[11px] text-muted-foreground">{plan.territory?.source ?? "Manual area entry"}{plan.territory?.source_date ? ` · ${plan.territory.source_date}` : " · no observation date claimed"}</span></Link><span className={`text-xs font-bold ${unread ? "sb-briefing-unread-label" : "text-muted-foreground"}`}>{unread ? "● Unread · open to read" : "Read · open plan"}</span></div>{plan.target_lat !== null && plan.target_lng !== null && <Link to="/dashboard/storm" search={{ lat: plan.target_lat, lng: plan.target_lng, zoom: 13 }} className="mt-2 inline-flex text-xs font-semibold text-ink-primary hover:underline">Open assigned area on map</Link>}</li>;
        })}</ul>}
        {!planQuery.isPending && !planQuery.isError && briefingPlans.length > 0 && <p className="mt-2 text-[11px] text-muted-foreground">Opening marks the current version read. Use Got it on the Plan page to acknowledge separately.</p>}
      </div>
      <SalesMeetingBriefing companyId={active.companyId} />
      <details className="border-b border-border/50 px-4 py-3">
        <summary className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><DoorOpen className="h-4 w-4" />My daily Report Card</summary>
        <div className="mt-3"><PlanScorecards companyId={active.companyId} date={dateForTimeZone(new Date(), assignedToday[0]?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC")} timezone={assignedToday[0]?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC"} /></div>
      </details>
      {items.length === 0 ? <p className="px-4 py-4 text-sm text-muted-foreground">No saved leads, active jobs or recent storm matches need review yet.</p> : <ul>{items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 border-b border-border/40 px-4 py-2.5 text-sm last:border-0">
          <button aria-label={`Mark reviewed: ${i.text}`} aria-pressed={checked.has(i.id)} onClick={() => toggle(i.id)} className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${checked.has(i.id) ? "border-kpi-green bg-kpi-green text-primary-foreground" : "border-input bg-card"}`}>{checked.has(i.id) && <Check className="h-3.5 w-3.5" />}</button>
          <Link to={i.link} className={`font-medium text-ink-primary hover:underline ${checked.has(i.id) ? "line-through opacity-60" : ""}`}>{i.text}</Link>
        </li>
      ))}</ul>}
      <p className="border-t border-border/60 bg-muted/20 px-4 py-2 text-[11px] text-muted-foreground">Review checkmarks stay on this device. Plan reads and Got it acknowledgements are saved separately in your company account.</p>
    </section>
  );
}
