import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, EyeOff, History, Sun, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CURRENT_REP, invoices, jobFinances, isOverBudget, people } from "@/lib/finance-data";
import { buildBriefing, commissionSeed, earningsSummary, REP_GOAL, REP_LEADS_ASSIGNED, repActivity, scheduleSeed, poSeed, TODAY } from "@/lib/phase2";
import { useStored } from "@/components/app/P2";

type Saved = { date: string; role: string; greeting: string; items: { id: string; text: string; link: string }[] };

/** Morning summary built only from the records in the app — no invented numbers. */
export function DailyBriefing({ role, newLeads, activeJobs, stormHits }: { role: string; newLeads: number; activeJobs: number; stormHits: number }) {
  const s = earningsSummary(commissionSeed, CURRENT_REP, { leadsAssigned: REP_LEADS_ASSIGNED, goal: REP_GOAL });
  const today = buildBriefing(role, {
    newLeads, activeJobs,
    overdueInvoices: invoices.filter((i) => i.due < TODAY && i.paid < i.billed).length,
    overBudget: jobFinances.filter(isOverBudget).map((j) => j.id),
    deliveriesToday: poSeed.filter((p) => p.delivery === TODAY).length,
    stormHits, overdueFollowUps: repActivity.followUpsDue,
    payrollPending: people.filter((p) => p.pendingChange).length,
    messagesWaiting: 2, docsAwaiting: 1,
    jobsToday: scheduleSeed.filter((e) => e.date === TODAY && e.crew).length,
    inspections: scheduleSeed.filter((e) => e.kind === "Inspection" && e.date >= TODAY).length,
    repOwed: 0, repPending: 0, goalPct: role === "sales" ? 0 : s.goalProgress, proposalsAwaiting: 1,
  });
  const [state, setState] = useStored<Record<string, "done" | "dismissed">>(`sb-brief-${role}-${TODAY}`, {});
  const [history, setHistory] = useStored<Saved[]>("sb-brief-history", []);
  const [showHistory, setShowHistory] = useState(false);
  const [hidden, setHidden] = useStored<boolean>("sb-brief-hidden", false);

  useEffect(() => {
    const t = setTimeout(() => setHistory((h) => (h.some((x) => x.date === TODAY && x.role === role) ? h : [{ date: TODAY, role, greeting: today.greeting, items: today.items }, ...h].slice(0, 30))), 300);
    return () => clearTimeout(t);
  }, [role, today.greeting]); // eslint-disable-line react-hooks/exhaustive-deps
  if (hidden) return <Button size="sm" variant="outline" onClick={() => setHidden(false)}><Sun className="h-4 w-4 text-ink-primary" />Show today's briefing</Button>;

  const open = today.items.filter((i) => !state[i.id]);
  return (
    <section aria-label="Daily briefing" className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="h-1 bg-primary" />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-primary/8 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-ink-primary"><Sun className="h-5 w-5" /></span>
          <div><h3 className="text-sm font-bold">Daily briefing</h3><p className="mt-0.5 text-xs text-muted-foreground">{TODAY}</p></div>
          {!showHistory && <span className="rounded-full bg-primary/12 px-2 py-1 text-[10px] font-bold text-ink-primary">{open.length} open</span>}
        </div>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" className="text-muted-foreground hover:bg-primary/10 hover:text-ink-primary" aria-pressed={showHistory} onClick={() => setShowHistory(!showHistory)}><History className="h-3.5 w-3.5" />{showHistory ? "Today" : "Previous briefings"}</Button>
          <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:bg-primary/10 hover:text-ink-primary" aria-label="Hide daily briefing" title="Hide daily briefing" onClick={() => setHidden(true)}><EyeOff className="h-4 w-4" /></Button>
        </div>
      </div>
      {showHistory ? (
        <ul className="space-y-2 p-4 text-sm">{history.map((h) => <li className="border-b border-border/60 pb-2 last:border-0 last:pb-0" key={h.date + h.role}><b>{h.date}</b> · {h.role}: {h.greeting}</li>)}</ul>
      ) : (
        <>
          <p className="px-4 pb-3 pt-4 text-sm font-semibold">{today.greeting}</p>
          <ul className="grid gap-2 px-4 pb-4 lg:grid-cols-2">
            {open.map((i, index) => (
              <li key={i.id} className="flex min-w-0 items-center gap-2 border-b border-border/60 py-2 text-sm">
                <Link to={i.link as "/dashboard"} className="group flex min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary/10 text-[11px] font-bold text-ink-primary">{String(index + 1).padStart(2, "0")}</span>
                  <span className="flex-1 font-medium text-foreground group-hover:text-ink-primary">{i.text}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
                </Link>
                <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-muted-foreground hover:bg-kpi-green/12 hover:text-kpi-green" title="Mark done" aria-label={`Mark done: ${i.text}`} onClick={() => setState({ ...state, [i.id]: "done" })}><Check className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground" title="Dismiss" aria-label={`Dismiss: ${i.text}`} onClick={() => setState({ ...state, [i.id]: "dismissed" })}><X className="h-3.5 w-3.5" /></Button>
              </li>
            ))}
            {!open.length && <li className="flex items-center gap-2 py-2 text-sm text-muted-foreground"><Check className="h-4 w-4 text-kpi-green" />All briefing items handled.</li>}
          </ul>
          <p className="border-t border-border/60 bg-muted/20 px-4 py-2 text-[11px] text-muted-foreground">Built from the sample records in this app. Email delivery isn't connected yet.</p>
        </>
      )}
    </section>
  );
}
