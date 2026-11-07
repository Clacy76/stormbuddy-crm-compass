import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Phone, Save, CheckCircle2, XCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useCompany } from "@/lib/company";
import { getJackie, saveJackieLine } from "@/lib/jackie.functions";
import { PHONE_AGENT_TERMS, money } from "@/lib/phone-agents";

export const Route = createFileRoute("/_authenticated/dashboard/jackie")({
  head: () => ({ meta: [
    { title: "Inbound Receptionist — StormBuddy" },
    { name: "description", content: "Set up and test Jackie, the AI receptionist that answers your company's incoming calls and logs leads." },
    { property: "og:title", content: "Jackie Phone Receptionist | StormBuddy CRM" },
    { property: "og:description", content: "Incoming-call AI receptionist setup, call log and test steps." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: JackiePage,
});

const Check = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <li className="flex items-start gap-2 text-sm">{ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />}<span>{children}</span></li>
);

function JackiePage() {
  const { active } = useCompany();
  const qc = useQueryClient();
  const read = useServerFn(getJackie), save = useServerFn(saveJackieLine);
  const key = ["jackie", active.companyId];
  const { data, error, isPending, refetch, isFetching } = useQuery({ queryKey: key, queryFn: () => read({ data: { companyId: active.companyId } }) });
  const [phone, setPhone] = useState(""), [biz, setBiz] = useState(active.name), [transfer, setTransfer] = useState(""), [enabled, setEnabled] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { if (data?.line) { setPhone(data.line.phone_number); setBiz(data.line.business_name); setTransfer(data.line.transfer_number ?? ""); setEnabled(data.line.enabled); } }, [data?.line]);
  const origin = "https://newlook.stormbuddy.co"; // Twilio must call the published site
  const isOwner = active.role === "owner";

  if (isPending) return <div className="p-6 text-muted-foreground">Loading Jackie…</div>;
  if (error) return <div className="p-6 text-destructive">{(error as Error).message}</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="flex items-center gap-2 text-2xl font-bold"><Phone className="h-6 w-6" />Inbound Receptionist</h1>
          <p className="text-sm text-muted-foreground">Answers incoming calls, takes name, callback number, address and reason, and saves a lead. Incoming calls only — it never places calls or sends texts. Outgoing storm calls are a separate product, Jackie Outbound.</p></div>
        <Button variant="outline" onClick={() => refetch()} disabled={isFetching}><RefreshCw />Refresh</Button>
      </header>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-2 font-semibold">Your Inbound Receptionist</h2>
        {!data.agents.length ? <p className="text-sm text-muted-foreground">No Inbound Receptionist has been set up for your company yet. StormBuddy sets these up for you.</p> :
          <ul className="space-y-1 text-sm">{data.agents.map((a: any) => <li key={a.id}><b>{a.name}</b> <Badge variant={a.status === "active" ? "default" : "secondary"}>{a.status}</Badge> · {data.numbers.filter((n: any) => n.agent_id === a.id).map((n: any) => n.phone_number + (n.is_primary ? " (main)" : "")).join(", ") || "no number yet"} · limit {a.monthly_minute_cap} min/month{a.allow_overage ? " (keeps answering past limit)" : " (pauses at limit)"}</li>)}</ul>}
        <p className="mt-2 text-xs text-muted-foreground">Proposed add-on, not yet for sale and not billed: {money(PHONE_AGENT_TERMS.monthlyCentsPerAgent)}/month per agent with one local number and {PHONE_AGENT_TERMS.includedInboundMinutesPerAgent} incoming minutes; {money(PHONE_AGENT_TERMS.overageCentsPerMinute)} per extra minute; {money(PHONE_AGENT_TERMS.extraNumberCentsPerMonth)}/month per extra number. Separate from the Stormy AI seat and from Jackie Outbound ($199/month draft, billed and counted separately).</p>
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-3 font-semibold">Readiness</h2>
        <ul className="space-y-2">
          <Check ok={data.authTokenSet}>Twilio Auth Token saved as a secret (used to verify every call really came from Twilio)</Check>
          <Check ok={data.aiSet}>AI service available</Check>
          <Check ok={!!data.line}>Twilio number entered below</Check>
          <Check ok={!!data.line?.enabled}>Jackie turned on for this number</Check>
          <Check ok={!!data.line?.transfer_number}>Transfer number set (optional — without it Jackie promises a callback)</Check>
        </ul>
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-3 font-semibold">Line settings {!isOwner && <Badge variant="outline">Owner only</Badge>}</h2>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
          try { await save({ data: { companyId: active.companyId, phoneNumber: phone, businessName: biz, transferNumber: transfer, enabled } }); toast.success("Jackie settings saved"); qc.invalidateQueries({ queryKey: key }); }
          catch (err) { toast.error((err as Error).message); } finally { setBusy(false); } }}>
          <fieldset disabled={!isOwner} className="contents">
            <div><Label htmlFor="j-phone">Twilio phone number</Label><Input id="j-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(469) 555-0100" /></div>
            <div><Label htmlFor="j-biz">Business name Jackie says</Label><Input id="j-biz" maxLength={120} value={biz} onChange={(e) => setBiz(e.target.value)} /></div>
            <div><Label htmlFor="j-transfer">Transfer calls to (optional)</Label><Input id="j-transfer" value={transfer} onChange={(e) => setTransfer(e.target.value)} placeholder="Office cell" /></div>
            <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />Jackie answers this number</label>
            <div className="md:col-span-2"><Button type="submit" disabled={busy || !isOwner}><Save />Save</Button></div>
          </fieldset>
        </form>
      </section>

      <section className="rounded-lg border border-border bg-card p-4 text-sm">
        <h2 className="mb-2 font-semibold">Addresses to paste into Twilio (phone number → Voice configuration)</h2>
        <p>A call comes in (Webhook, HTTP POST): <code className="break-all rounded bg-muted px-1">{origin}/api/public/jackie/voice</code></p>
        <p className="mt-1">Call status changes: <code className="break-all rounded bg-muted px-1">{origin}/api/public/jackie/status</code></p>
        <p className="mt-2 text-muted-foreground">These work only after the app is published. Changing them replaces whatever answers that number today. Calls use your Twilio minutes and AI usage.</p>
      </section>

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="mb-3 font-semibold">Recent calls</h2>
        {data.calls.length === 0 ? <p className="text-sm text-muted-foreground">No calls yet.</p> : (
          <ul className="space-y-3">{data.calls.map((c: any) => (
            <li key={c.id} className="rounded-md border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{c.collected?.name ?? "Unknown caller"}</span><span className="text-muted-foreground">{c.from_number}</span><Badge variant="outline">{c.status}</Badge>
                {c.lead_rec_id && <Badge>{c.lead_was_duplicate ? "Matched lead" : "New lead"} {c.lead_rec_id}</Badge>}
                {c.duration_seconds != null && <span className="text-muted-foreground">{Math.ceil(c.duration_seconds / 60)} min</span>}
                <span className="ml-auto text-muted-foreground">{new Date(c.created_at).toLocaleString()}</span></div>
              {c.summary && <p className="mt-1">{c.summary}</p>}
              <details className="mt-1"><summary className="cursor-pointer text-muted-foreground">Transcript</summary>
                <div className="mt-1 space-y-1">{(c.transcript ?? []).map((t: any, i: number) => <p key={i}><b>{t.who === "jackie" ? "Jackie" : "Caller"}:</b> {t.text}</p>)}</div></details>
            </li>))}</ul>)}
      </section>
    </div>
  );
}
