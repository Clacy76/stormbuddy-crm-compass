import { useMemo } from "react";
import { Check } from "lucide-react";
import { useStored } from "@/components/app/P2";
import { Link } from "@tanstack/react-router";
import type { BriefItem } from "@/lib/phase2";

const TODAY = new Date().toISOString().slice(0, 10);
type Saved = { date: string; items: { id: string; done: boolean }[] };

/** A per-user checklist built only from CRM records the signed-in person can actually read. */
export function DailyBriefing({ role, newLeads, activeJobs, stormHits }: { role: string; newLeads: number; activeJobs: number; stormHits: number }) {
  const items = useMemo<BriefItem[]>(() => {
    const next: BriefItem[] = [];
    if (newLeads > 0) next.push({ id: "leads", text: `${newLeads} new lead${newLeads === 1 ? "" : "s"}`, link: "/dashboard/leads" });
    if (stormHits > 0) next.push({ id: "storm", text: `${stormHits} lead${stormHits === 1 ? "" : "s"} with recent hail matches`, link: "/dashboard/storm" });
    if (activeJobs > 0) next.push({ id: "jobs", text: `${activeJobs} active job${activeJobs === 1 ? "" : "s"} in your ${role === "owner" ? "company" : "assigned work"}`, link: "/dashboard/jobs" });
    return next;
  }, [activeJobs, newLeads, role, stormHits]);
  const [saved, setSaved] = useStored<Saved>("sb-briefing", { date: TODAY, items: [] });
  const state: Saved = saved.date === TODAY ? saved : { date: TODAY, items: [] };
  const checked = new Set(state.items.filter((i) => i.done).map((i) => i.id));
  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSaved({ date: TODAY, items: items.map((i) => ({ id: i.id, done: next.has(i.id) })) });
  };
  const done = items.filter((i) => checked.has(i.id)).length;
  return (
    <section className="overflow-hidden rounded-lg border border-ink-primary/20 bg-gradient-to-br from-storm to-card shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{role === "owner" ? "Owner" : role === "pm" ? "Production" : role === "office" ? "Office" : "Sales"} · Today</p>
          <h2 className="mt-0.5 font-display text-lg font-bold text-ink">Good morning. You have {activeJobs} active {activeJobs === 1 ? "job" : "jobs"} and {newLeads} new {newLeads === 1 ? "lead" : "leads"}.</h2></div>
        {items.length > 0 && <span className="shrink-0 text-xs font-semibold text-muted-foreground">{done}/{items.length} reviewed</span>}
      </div>
      {items.length === 0 ? <p className="px-4 py-4 text-sm text-muted-foreground">No saved leads, active jobs or recent storm matches need review yet.</p> : <ul>{items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 border-b border-border/40 px-4 py-2.5 text-sm last:border-0">
          <button aria-label={`Mark reviewed: ${i.text}`} aria-pressed={checked.has(i.id)} onClick={() => toggle(i.id)} className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${checked.has(i.id) ? "border-kpi-green bg-kpi-green text-primary-foreground" : "border-input bg-card"}`}>{checked.has(i.id) && <Check className="h-3.5 w-3.5" />}</button>
          <Link to={i.link} className={`font-medium text-ink-primary hover:underline ${checked.has(i.id) ? "line-through opacity-60" : ""}`}>{i.text}</Link>
        </li>
      ))}</ul>}
      <p className="border-t border-border/60 bg-muted/20 px-4 py-2 text-[11px] text-muted-foreground">Built from your company's saved leads, jobs and storm matches. Your review checklist stays on this device.</p>
    </section>
  );
}
