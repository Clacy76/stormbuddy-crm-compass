import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCrm } from "@/components/app/CrmContext";
import { jobStages, usd } from "@/lib/demo-data";
import { people, repDeals } from "@/lib/finance-data";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/team")({
  head: () => demoPageMeta("My Team", "Put teammates under you and monitor their jobs and progress."),
  component: TeamPage,
});

const KEY = "sb-pm-team";

function TeamPage() {
  const { jobs } = useCrm();
  const [team, setTeam] = useState<string[]>([]);
  const [pick, setPick] = useState("");
  useEffect(() => { try { const t = JSON.parse(localStorage.getItem(KEY) ?? "[]"); if (Array.isArray(t)) setTeam(t); } catch { /* ignore */ } }, []);
  const save = (t: string[]) => { setTeam(t); localStorage.setItem(KEY, JSON.stringify(t)); };
  const available = people.filter((p) => !team.includes(p.id));
  const members = people.filter((p) => team.includes(p.id));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-xl font-bold text-ink">My Team</h2>
        <p className="mt-1 text-sm text-muted-foreground">Add the people you manage, then follow their jobs and where each one stands.</p>
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-4">
        <div className="min-w-64 flex-1">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">Add a teammate</p>
          <Select value={pick} onValueChange={setPick}>
            <SelectTrigger aria-label="Choose teammate"><SelectValue placeholder={available.length ? "Choose a person" : "Everyone is on your team"} /></SelectTrigger>
            <SelectContent>{available.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} · {p.kind}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Button disabled={!pick} onClick={() => { save([...team, pick]); setPick(""); }}><UserPlus className="h-4 w-4" /> Add to my team</Button>
      </div>

      {members.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No teammates yet. Add someone above to start monitoring their work.</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        {members.map((p) => {
          const crewJobs = p.crew ? jobs.filter((j) => j.crew === p.crew) : [];
          const deals = repDeals.filter((d) => d.rep === p.name);
          return (
            <section key={p.id} className="rounded-lg border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-base font-bold text-ink">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.kind}{p.crew ? ` · ${p.crew}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={p.status === "Active" ? "outline" : "demo"}>{p.status}</Badge>
                  <Button size="icon" variant="ghost" aria-label={`Remove ${p.name}`} onClick={() => save(team.filter((t) => t !== p.id))}><X className="h-4 w-4" /></Button>
                </div>
              </div>
              <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                {crewJobs.map((j) => (
                  <li key={j.id} className="flex items-center justify-between gap-2 rounded bg-muted/50 px-2 py-1.5">
                    <span className="truncate">{j.id} · {j.address}</span>
                    <span className="shrink-0 text-xs font-semibold text-ink-primary">{jobStages[j.stage] ?? `Stage ${j.stage}`}</span>
                  </li>
                ))}
                {deals.map((d) => (
                  <li key={d.jobId} className="flex items-center justify-between gap-2 rounded bg-muted/50 px-2 py-1.5">
                    <span className="truncate">{d.jobId} · {d.customer}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{usd(d.contract)} · {d.status === "Pending" ? "Not sold yet" : "Sold"}</span>
                  </li>
                ))}
                {crewJobs.length === 0 && deals.length === 0 && <li className="text-xs text-muted-foreground">No jobs assigned right now.</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Move jobs between stages on the <Link to="/dashboard/jobs" className="font-semibold text-ink-primary underline">Jobs board</Link>.</p>
    </div>
  );
}
