import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Search, Check, PhoneCall } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { aiAgents, receptionistAgent } from "@/lib/ai-agents";
import { useSiteContent } from "@/components/site/SiteContentContext";
import { usd } from "@/lib/demo-data";

export const Route = createFileRoute("/_authenticated/dashboard/agents")({
  head: () => ({ meta: [
    { title: "AI Agents — StormBuddy Demo" },
    { name: "description", content: "Preview StormBuddy's AI agent team for SEO, proposals, leads and daily roofing tasks." },
    { property: "og:title", content: "AI Agents — StormBuddy Demo" },
    { property: "og:description", content: "Preview StormBuddy's AI agent team for roofers." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Agents,
});

function Agents() {
  const { content } = useSiteContent();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"Active" | "All" | "Inactive">("All");
  const [active, setActive] = useState<Record<string, boolean>>(() => Object.fromEntries(aiAgents.map((a, i) => [a.id, i < 8])));
  const list = aiAgents.filter((a) => `${a.name} ${a.role}`.toLowerCase().includes(q.toLowerCase()) && (filter === "All" || (filter === "Active") === active[a.id]));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search agents..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="flex rounded-md border border-border">{(["Active", "All", "Inactive"] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 text-sm ${filter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{f}</button>)}</div>
        <Badge variant="demo">Demo · agents are not connected to an AI model</Badge>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((a) => (
          <div key={a.id} className="rounded-lg border border-border bg-card p-5 shadow-card">
            <div className="flex items-start justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary/10 font-display text-lg font-black text-ink-primary">{a.name[0]}</div>
              <Switch checked={!!active[a.id]} onCheckedChange={(v) => { setActive({ ...active, [a.id]: v }); toast.success(`${a.name} ${v ? "activated" : "paused"} (demo)`); }} aria-label={`Toggle ${a.name}`} />
            </div>
            <h3 className="mt-3 font-bold text-ink">{a.name}</h3>
            <p className="text-xs text-muted-foreground">{a.role}</p>
            <ul className="mt-3 space-y-1 text-xs">{a.duties.map((d) => <li key={d} className="flex gap-1.5"><Check className="h-3.5 w-3.5 text-success" />{d}</li>)}</ul>
            <Badge variant={active[a.id] ? "default" : "outline"} className="mt-3">{active[a.id] ? "Active" : "Inactive"}</Badge>
          </div>
        ))}
      </div>
      <section className="flex flex-wrap items-start gap-4 border-y border-border py-5">
        <PhoneCall className="h-7 w-7 text-ink-primary" />
        <div className="min-w-0 flex-1"><h2 className="font-bold text-ink">{receptionistAgent.name} · {receptionistAgent.role}</h2><p className="mt-1 text-sm text-muted-foreground">Separate add-on for incoming calls, customer intake and inquiry routing through Twilio. Subject to setup and permissions.</p><p className="mt-2 text-xs text-muted-foreground">Demo only · calls not connected; minute allowance and additional usage pricing to be confirmed.</p></div>
        <Badge variant="outline">{usd(content.receptionistPrice)} / month</Badge>
      </section>
    </div>
  );
}
