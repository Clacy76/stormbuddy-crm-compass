import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { FileText, PhoneCall, Send, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STATUS_LABEL, STORMY_SKILLS, routeIntent, type SkillStatus } from "@/lib/stormy-skills";
import { receptionistAgent } from "@/lib/ai-agents";
import { useSiteContent } from "@/components/site/SiteContentContext";
import { usd } from "@/lib/demo-data";
import { StormyVoice } from "@/components/app/StormyVoice";
import { StormyAvatarImg } from "@/components/app/StormyAvatarContext";
import { useCompanyRecord } from "@/lib/company-records";
import { openTasks, type TaskList } from "@/lib/stormy-finance";

export const Route = createFileRoute("/_authenticated/dashboard/stormy")({
  head: () => ({ meta: [
    { title: "Stormy AI Assistant — StormBuddy" },
    { name: "description", content: "Stormy is StormBuddy's one AI assistant: storms, leads, proposals, appointments, reports and hand-offs to Macy Supplements." },
    { property: "og:title", content: "Stormy AI Assistant — StormBuddy" },
    { property: "og:description", content: "One assistant for roofers, with clear labels on what it can and cannot do." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: StormyPage,
});

const VARIANT: Record<SkillStatus, "default" | "secondary" | "outline"> = { working: "default", draft: "secondary", handoff: "secondary", planned: "outline" };
const ask = (q: string) => window.dispatchEvent(new CustomEvent("stormy:ask", { detail: q }));

function StormyPage() {
  const { content } = useSiteContent();
  const [q, setQ] = useState("");
  const match = q.trim() ? routeIntent(q) : null;
  return (
    <div className="space-y-6">
      <header className="flex items-start gap-3">
        <StormyAvatarImg className="h-14 w-14 shrink-0 sm:h-16 sm:w-16" />
        <div className="min-w-0">
        <h1 className="font-display text-2xl font-black text-ink">Stormy AI Assistant</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Stormy is your one assistant. Ask in plain words; Stormy only uses what your role allows. Anything that sends a message, orders material, spends money, approves something or can't be undone always stays with you. <Link to="/dashboard/admin" className="underline">Change Stormy's look</Link></p>
        </div>
      </header>

      <StormyVoice />

      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { ask(q); setQ(""); } }}>
        <Input aria-label="Ask Stormy" className="min-w-56 flex-1" placeholder="e.g. Book an inspection for Maria tomorrow at 9" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit"><Send className="mr-1 h-4 w-4" />Ask Stormy</Button>
        {match && <p className="w-full text-xs text-muted-foreground">Stormy will use: <b>{match.label}</b> · {STATUS_LABEL[match.status]}</p>}
      </form>

      <TaskPanel />
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {STORMY_SKILLS.map((s) => (
          <div key={s.id} className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-card">
            <div className="flex items-start justify-between gap-2"><h2 className="font-bold text-ink">{s.label}</h2><Badge variant={VARIANT[s.status]}>{STATUS_LABEL[s.status]}</Badge></div>
            <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>
            {s.limits && <p className="mt-2 text-xs text-muted-foreground">{s.limits}</p>}
            <div className="mt-auto flex flex-wrap gap-2 pt-3">
              {s.status !== "planned" && <Button size="sm" variant="outline" onClick={() => ask(`Help me with ${s.label.toLowerCase()}`)}>Ask Stormy</Button>}
              {s.page && <Button size="sm" variant="ghost" asChild><Link to={s.page as "/dashboard"}>Open page</Link></Button>}
            </div>
          </div>
        ))}
      </section>

      <section className="flex flex-wrap items-start gap-4 rounded-lg border border-border bg-card p-5">
        <FileText className="h-7 w-7 text-ink-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-ink">Stormy Supplements · powered by Macy specialist analysis</h2>
          <p className="mt-1 text-sm text-muted-foreground">Macy stays separate. Stormy can hand a job to Macy, but only you review, pay for and submit a supplement, and only you write to the adjuster.</p>
        </div>
        <Button asChild><Link to="/dashboard/supplements">Open Stormy Supplements</Link></Button>
      </section>

      <section className="flex flex-wrap items-start gap-4 border-y border-border py-5">
        <PhoneCall className="h-7 w-7 text-ink-primary" />
        <div className="min-w-0 flex-1"><h2 className="font-bold text-ink">{receptionistAgent.name} · {receptionistAgent.role}</h2><p className="mt-1 text-sm text-muted-foreground">Separate add-on for incoming calls through Twilio.</p><p className="mt-2 text-xs text-muted-foreground">Not connected yet; minute allowance and usage pricing to be confirmed.</p></div>
        <Badge variant="outline">{usd(content.receptionistPrice)} / month</Badge>
      </section>

      <p className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4" />Every Stormy action is checked against your role and company and recorded in the company activity log.</p>
    </div>
  );
}

function TaskPanel() {
  const [list] = useCompanyRecord<TaskList>("tasks", { tasks: [] });
  const open = openTasks(list, new Date().toISOString().slice(0, 10));
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <p className="font-display text-sm font-bold text-ink">Company tasks</p>
      <p className="text-xs text-muted-foreground">Ask Stormy to add, assign or close tasks.</p>
      {open.length ? (
        <ul className="mt-3 divide-y divide-border text-sm">
          {open.slice(0, 10).map((t) => (
            <li key={t.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="font-medium">{t.title}</span>
              <span className={t.overdue ? "text-destructive" : "text-muted-foreground"}>{t.assignee}{t.due ? ` · due ${t.due}` : ""}{t.overdue ? " · overdue" : ""}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-muted-foreground">No open tasks.</p>}
    </section>
  );
}
