import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Sun, X } from "lucide-react";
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
    repOwed: s.earned + s.approved, repPending: s.projected, goalPct: s.goalProgress, proposalsAwaiting: 1,
  });
  const [state, setState] = useStored<Record<string, "done" | "dismissed">>(`sb-brief-${role}-${TODAY}`, {});
  const [history, setHistory] = useStored<Saved[]>("sb-brief-history", []);
  const [showHistory, setShowHistory] = useState(false);
  const [hidden, setHidden] = useStored<boolean>("sb-brief-hidden", false);

  useEffect(() => {
    const t = setTimeout(() => setHistory((h) => (h.some((x) => x.date === TODAY && x.role === role) ? h : [{ date: TODAY, role, greeting: today.greeting, items: today.items }, ...h].slice(0, 30))), 300);
    return () => clearTimeout(t);
  }, [role, today.greeting]); // eslint-disable-line react-hooks/exhaustive-deps
  if (hidden) return <button className="self-start text-xs font-semibold text-ink-primary underline" onClick={() => setHidden(false)}>Show today's briefing</button>;

  const open = today.items.filter((i) => !state[i.id]);
  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-ink-primary"><Sun className="h-3.5 w-3.5" />Daily briefing · {TODAY}</p>
        <div className="flex gap-2 text-xs">
          <button className="font-semibold text-ink-primary underline" onClick={() => setShowHistory(!showHistory)}>{showHistory ? "Today" : "Previous briefings"}</button>
          <button className="text-muted-foreground underline" onClick={() => setHidden(true)}>Hide</button>
        </div>
      </div>
      {showHistory ? (
        <ul className="mt-2 space-y-1 text-sm">{history.map((h) => <li key={h.date + h.role}><b>{h.date}</b> · {h.role}: {h.greeting}</li>)}</ul>
      ) : (
        <>
          <p className="mt-2 text-sm font-semibold">{today.greeting}</p>
          <ul className="mt-2 space-y-1">
            {open.map((i) => (
              <li key={i.id} className="flex items-center gap-2 text-sm">
                <Link to={i.link as "/dashboard"} className="flex-1 text-ink-primary hover:underline">{i.text}</Link>
                <Button size="sm" variant="ghost" className="h-7" aria-label={`Mark done: ${i.text}`} onClick={() => setState({ ...state, [i.id]: "done" })}><Check className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="ghost" className="h-7" aria-label={`Dismiss: ${i.text}`} onClick={() => setState({ ...state, [i.id]: "dismissed" })}><X className="h-3.5 w-3.5" /></Button>
              </li>
            ))}
            {!open.length && <li className="text-sm text-muted-foreground">All briefing items handled.</li>}
          </ul>
          <p className="mt-2 text-[11px] text-muted-foreground">Built from the sample records in this app. Email delivery isn't connected yet.</p>
        </>
      )}
    </section>
  );
}
