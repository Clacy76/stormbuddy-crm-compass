import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FlaskConical, PhoneIncoming, PhoneOutgoing, Play, SkipForward, Bot, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { getPhoneDemo, runDemoCall } from "@/lib/phone-demo.functions";
import { SCENARIOS, OUTCOME_LABEL, type DemoProduct, type Line } from "@/lib/phone-demo";
import { PRODUCT_LABEL } from "@/lib/phone-agents";

export const Route = createFileRoute("/_authenticated/dashboard/phone-demo")({
  head: () => ({ meta: [
    { title: "AI Phone Center Demo — StormBuddy Partner Sandbox" },
    { name: "description", content: "Simulated Inbound Receptionist and Jackie Outbound calls for StormBuddy partner demos. No real calls are placed." },
    { property: "og:title", content: "AI Phone Center Demo — StormBuddy" },
    { property: "og:description", content: "Try simulated inbound and outbound AI phone calls safely." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: PhoneDemo,
});

type Run = Awaited<ReturnType<typeof runDemoCall>>;

function PhoneDemo() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["phone-demo"], queryFn: () => getPhoneDemo(), retry: false });
  const [tab, setTab] = useState<DemoProduct>("inbound");
  const [name, setName] = useState("Sarah");
  const [run, setRun] = useState<Exclude<Run, { error: string }> | null>(null);
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);

  if (q.isPending) return <div className="p-6 text-muted-foreground">Loading demo…</div>;
  if (q.error) return <div className="mx-auto max-w-lg p-8"><ShieldCheck className="mb-3 h-10 w-10 text-muted-foreground" /><h1 className="text-xl font-bold">Partner demo only</h1><p className="my-3 text-muted-foreground">{(q.error as Error).message}</p><Button asChild variant="outline"><Link to="/dashboard">Back</Link></Button></div>;
  const d = q.data!;

  const start = async (id: string) => {
    if (timer.current) window.clearInterval(timer.current);
    setBusy(true); setRun(null); setShown(0);
    try {
      const r = await runDemoCall({ data: { scenarioId: id, inboundName: name } });
      if ("error" in r) { toast.error(r.error); return; }
      setRun(r); setShown(1); qc.invalidateQueries({ queryKey: ["phone-demo"] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const lines: Line[] = run?.result.transcript ?? [];
  const autoplay = () => { if (timer.current) window.clearInterval(timer.current); timer.current = window.setInterval(() => setShown((n) => { if (n >= lines.length) { window.clearInterval(timer.current!); return n; } return n + 1; }), 1400); };
  const askStormy = (who: string) => window.dispatchEvent(new CustomEvent("stormy:ask", { detail: `Find the lead for ${who} and open it` }));
  const list = SCENARIOS.filter((s) => s.product === tab);

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><FlaskConical className="h-6 w-6 text-primary" />AI Phone Center — {d.partner} demo</h1>
        <div className="rounded-lg border-2 border-dashed border-primary bg-primary/10 p-3 text-sm"><b>SIMULATED — no real phone calls are placed.</b> Calls play in your browser. Leads and appointments are sample records in your demo workspace only. {d.usedToday}/{d.limit} simulated calls used today.</div>
      </header>

      <div className="flex gap-2" role="tablist">
        {(["inbound", "outbound"] as const).map((k) => <Button key={k} role="tab" aria-selected={tab === k} variant={tab === k ? "default" : "outline"} onClick={() => { setTab(k); setRun(null); }}>{k === "inbound" ? <PhoneIncoming /> : <PhoneOutgoing />}{PRODUCT_LABEL[k]}</Button>)}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <section className="space-y-3 rounded-lg border border-border bg-card p-4">
          {tab === "inbound" ? <>
            <p className="text-sm text-muted-foreground">Answers incoming calls 24/7, takes details, books inspection requests. Each company picks its receptionist's name. $150/month proposed (draft).</p>
            <div><Label htmlFor="rname">Receptionist name</Label><Input id="rname" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
          </> : <p className="text-sm text-muted-foreground">Jackie Outbound calls homeowners after storms — only with signed AI-call consent, approved campaigns, allowed hours and do-not-call checks. Always named Jackie. $199/month + usage proposed (draft). Live calling is off.</p>}
          <h2 className="font-semibold">Scenarios</h2>
          <ul className="space-y-2">{list.map((s) => (
            <li key={s.id} className="rounded-md border border-border p-3">
              <p className="font-medium">{s.title}</p><p className="text-xs text-muted-foreground">{s.summary}</p>
              <Button size="sm" className="mt-2" disabled={busy || (tab === "inbound" && !name.trim())} onClick={() => void start(s.id)}><Play />Run simulated call</Button>
            </li>))}</ul>
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-card p-4" aria-live="polite">
          <h2 className="font-semibold">Call</h2>
          {!run ? <p className="text-sm text-muted-foreground">Pick a scenario to start a simulated call.</p> : <>
            <div className="flex flex-wrap items-center gap-2 text-sm"><Badge variant="outline">SIMULATED</Badge><Badge>{PRODUCT_LABEL[run.result.product]} · {run.result.agentName}</Badge><span className="text-muted-foreground">with {run.callerName}</span></div>
            {run.result.product === "outbound" && <div className="rounded-md border border-border p-2 text-xs">
              <p className="font-semibold">Pre-dial checks</p>
              <p>Campaign: approved (demo) · Live calling: off — this is a dry run</p>
              {run.result.eligibility.length ? <ul className="list-disc pl-5 text-destructive">{run.result.eligibility.map((e) => <li key={e.reason}>{e.label}</li>)}</ul> : <p className="text-primary">Consent on file, not on do-not-call, inside 9am–7pm local, not called recently.</p>}
            </div>}
            <ol className="max-h-80 space-y-2 overflow-auto">{lines.slice(0, shown).map((l, i) => <li key={i} className={`rounded-lg px-3 py-2 text-sm ${l.who === "agent" ? "bg-muted" : "ml-8 bg-primary/10"}`}><b>{l.who === "agent" ? run.result.agentName : run.callerName}:</b> {l.text}</li>)}</ol>
            {shown < lines.length ? <div className="flex gap-2"><Button size="sm" onClick={() => setShown(shown + 1)}><SkipForward />Next line</Button><Button size="sm" variant="outline" onClick={autoplay}><Play />Auto-play</Button><Button size="sm" variant="ghost" onClick={() => setShown(lines.length)}>Show all</Button></div> :
              <div className="space-y-2 rounded-md border border-primary/40 p-3 text-sm">
                <p><b>Outcome:</b> {OUTCOME_LABEL[run.result.outcome]}</p>
                {run.leadId && <p>Sample lead saved in your demo CRM <span className="text-muted-foreground">({run.leadId})</span>.</p>}
                {run.apptId && <p>Inspection <b>request</b> added to the demo calendar (unconfirmed).</p>}
                {run.result.suppress && <p>Number marked do-not-call (demo log only).</p>}
                {run.hail && <p className="text-xs text-muted-foreground">Sample hail: {run.hail.inches}" on {run.hail.date} — {run.hail.source}.</p>}
                {run.roof && run.leadId && <p className="text-xs text-muted-foreground">Sample BuddyScope report (demo): ~{run.roof.sqft} sq ft, {run.roof.facets} facets.</p>}
                {run.leadId && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => askStormy(run.callerName)}><Bot />Ask Stormy to find this lead</Button><Button size="sm" variant="outline" asChild><Link to="/dashboard/leads">Open Leads</Link></Button></div>}
              </div>}
          </>}
        </section>
      </div>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-2 font-semibold">Demo call log</h2>
        {!d.history.length ? <p className="text-sm text-muted-foreground">No simulated calls yet.</p> :
          <ul className="divide-y divide-border text-sm">{d.history.map((h: any) => <li key={h.id} className="py-1.5"><Badge variant="outline" className="mr-1">SIMULATED</Badge>{PRODUCT_LABEL[h.detail.product as DemoProduct]} ({h.detail.agent}) · {h.detail.title} · <b>{OUTCOME_LABEL[h.detail.outcome as keyof typeof OUTCOME_LABEL]}</b> · {new Date(h.created_at).toLocaleString()}</li>)}</ul>}
      </section>
    </div>
  );
}
