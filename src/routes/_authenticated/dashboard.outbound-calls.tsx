import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PhoneOutgoing, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useCompany } from "@/lib/company";
import { getOutbound, evaluateCampaign, reviewCampaign, startLiveCampaign, ownerTestCall } from "@/lib/outbound.functions";
import { REASON_LABEL, OUTBOUND_VOICE_TERMS, type Reason } from "@/lib/outbound";
import { PHONE_AGENT_TERMS, money } from "@/lib/phone-agents";

export const Route = createFileRoute("/_authenticated/dashboard/outbound-calls")({
  head: () => ({ meta: [
    { title: "Jackie Outbound — First on the Door Calls — StormBuddy" },
    { name: "description", content: "Consent-gated AI outbound storm call campaigns with preview, dry run and approvals." },
    { property: "og:title", content: "First on the Door Calls — StormBuddy" },
    { property: "og:description", content: "Consent-gated outbound storm calling, off by default." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: OutboundPage,
});
const db = supabase as any;
const e164 = (s: string) => { const d = s.replace(/\D/g, ""); return d.length === 10 ? `+1${d}` : d.length === 11 && d[0] === "1" ? `+${d}` : null; };
const reasonText = (r: string[]) => r.map((x) => REASON_LABEL[x as Reason] ?? x).join(" · ");

function OutboundPage() {
  const { active } = useCompany();
  const qc = useQueryClient();
  const key = ["outbound", active.companyId];
  const q = useQuery({ queryKey: key, queryFn: () => getOutbound({ data: { companyId: active.companyId } }) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const isOwner = active.role === "owner";
  const [c, setC] = useState({ name: "", storm_since: "", min_hail_inches: "1", caller_id: "", script: "", max_calls: "25", max_spend: "25" });
  const [con, setCon] = useState({ phone: "", signer: "", text: "I agree that [Company] may call this number using AI-generated or prerecorded voice about storm damage inspections. Consent is not a condition of purchase. I can reply STOP or say \"stop calling\" at any time.", method: "e_signature", evidence: "", captured: "", state: "TX", own: false });
  const [dnc, setDnc] = useState("");
  const [preview, setPreview] = useState<Record<string, any>>({});
  const [test, setTest] = useState({ consentId: "", callerId: "", confirm: "" });

  if (q.isPending) return <div className="p-6 text-muted-foreground">Loading…</div>;
  if (q.error) return <div className="p-6 text-destructive">{(q.error as Error).message}</div>;
  const d = q.data!;
  const ownConsents = d.consents.filter((x: any) => !x.property_id && !x.revoked_at);
  const act = async (p: Promise<any>, ok: string) => { try { const r = await p; if (r?.error) { toast.error(r.error); return r; } toast.success(ok); refresh(); return r; } catch (e) { toast.error((e as Error).message); } };
  const dbAct = async (p: any, ok: string) => { const { error } = await p; if (error) toast.error(error.message); else { toast.success(ok); refresh(); } };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <header><h1 className="flex items-center gap-2 text-2xl font-bold"><PhoneOutgoing className="h-6 w-6" />Jackie Outbound — First on the Door Calls</h1>
        <p className="text-sm text-muted-foreground">AI calls to homeowners after a storm — only to numbers with recorded AI-call consent. A separate product from your Inbound Receptionist: its own number, caller ID, limits, call log and subscription. Leads land in the same CRM.</p>
        <p className="mt-1 text-sm">Jackie Outbound: <b>{d.outboundAgent ? `${d.outboundAgent.status}` : "not set up — StormBuddy sets this up"}</b></p></header>

      <section className="rounded-lg border border-destructive/50 bg-card p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4 text-destructive" />Outbound calling is {d.outboundEnabled && d.legalReviewed ? "allowed by StormBuddy" : "OFF"}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted-foreground">
          <li>Turned on by StormBuddy: <b>{d.outboundEnabled ? "yes" : "no"}</b> · Legal review recorded: <b>{d.legalReviewed ? "yes" : "no"}</b></li>
          <li>HarborShield enrollment and monitoring sign-up are <b>not</b> calling consent. Each number needs its own written AI-call consent.</li>
          <li>Campaigns need StormBuddy approval. Until outbound is on, only previews and dry runs work — nobody is called.</li>
          <li>Draft prices, not billed: First on the Door Voice {money(OUTBOUND_VOICE_TERMS.monthlyCents)}/month, separate from the {money(PHONE_AGENT_TERMS.monthlyCentsPerAgent)}/month incoming phone agent.</li>
        </ul>
      </section>

      {isOwner && <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 className="font-semibold">New campaign (starts as a dry-run draft)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label>Name</Label><Input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></div>
          <div><Label>Storms since</Label><Input type="date" value={c.storm_since} onChange={(e) => setC({ ...c, storm_since: e.target.value })} /></div>
          <div><Label>Minimum hail (inches)</Label><Input value={c.min_hail_inches} onChange={(e) => setC({ ...c, min_hail_inches: e.target.value })} /></div>
          <div><Label>Caller ID (Jackie Outbound number)</Label><select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={c.caller_id} onChange={(e) => setC({ ...c, caller_id: e.target.value })}><option value="">None yet</option>{d.numbers.map((n: any) => <option key={n.phone_number}>{n.phone_number}</option>)}</select></div>
          <div><Label>Max calls</Label><Input value={c.max_calls} onChange={(e) => setC({ ...c, max_calls: e.target.value })} /></div>
          <div><Label>Max spend ($)</Label><Input value={c.max_spend} onChange={(e) => setC({ ...c, max_spend: e.target.value })} /></div>
        </div>
        <div><Label>What the agent says (must say it is an AI and how to opt out)</Label><Textarea rows={2} value={c.script} onChange={(e) => setC({ ...c, script: e.target.value })} /></div>
        <Button disabled={c.name.trim().length < 2 || !d.outboundAgent} onClick={async () => { const { data: u } = await supabase.auth.getUser(); await dbAct(db.from("outbound_campaigns").insert({ company_id: active.companyId, agent_id: d.outboundAgent?.id, created_by: u.user?.id, name: c.name.trim(), storm_since: c.storm_since || null, min_hail_inches: Number(c.min_hail_inches) || 1, caller_id: c.caller_id || null, script: c.script, max_calls: Math.max(1, Math.min(500, Number(c.max_calls) || 25)), max_spend_cents: Math.round((Number(c.max_spend) || 0) * 100) }), "Draft saved"); }}>Save draft</Button>
      </section>}

      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 className="font-semibold">Campaigns</h2>
        {!d.campaigns.length && <p className="text-sm text-muted-foreground">No campaigns yet.</p>}
        {d.campaigns.map((cp: any) => { const rows = d.calls.filter((x: any) => x.campaign_id === cp.id); const pv = preview[cp.id]; return (
          <div key={cp.id} className="rounded-md border border-border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><p><b>{cp.name}</b> <Badge variant="secondary">{cp.status}</Badge> {cp.dry_run && <Badge variant="outline">dry run</Badge>} · caller ID {cp.caller_id ?? "none"} · up to {cp.max_calls} calls / {money(cp.max_spend_cents)} · {cp.call_start_hour}:00–{cp.call_end_hour}:00 local</p>
              <span className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" onClick={async () => { const r = await act(evaluateCampaign({ data: { campaignId: cp.id, mode: "preview" } }), "Preview built"); if (r && !r.error) setPreview({ ...preview, [cp.id]: r }); }}>Preview</Button>
                {["approved", "running"].includes(cp.status) && <Button size="sm" variant="outline" onClick={() => act(evaluateCampaign({ data: { campaignId: cp.id, mode: "dry_run" } }), "Dry run done — nobody was called")}>Dry run</Button>}
                {isOwner && cp.status === "draft" && <Button size="sm" onClick={() => dbAct(db.from("outbound_campaigns").update({ status: "submitted", submitted_at: new Date().toISOString() }).eq("id", cp.id), "Sent to StormBuddy for approval")}>Submit for approval</Button>}
                {isOwner && cp.status === "approved" && <Button size="sm" onClick={() => act(startLiveCampaign({ data: { campaignId: cp.id } }), "Started")}>Start live calling</Button>}
                {isOwner && ["approved", "running"].includes(cp.status) && <Button size="sm" variant="outline" onClick={() => dbAct(db.from("outbound_campaigns").update({ status: "paused" }).eq("id", cp.id), "Paused")}>Pause</Button>}
                {isOwner && !["stopped", "completed"].includes(cp.status) && <Button size="sm" variant="destructive" onClick={() => confirm("Stop this campaign for good?") && dbAct(db.from("outbound_campaigns").update({ status: "stopped" }).eq("id", cp.id), "Stopped")}>Stop</Button>}
                {d.superAdmin && cp.status === "submitted" && <><Button size="sm" onClick={() => act(reviewCampaign({ data: { campaignId: cp.id, action: "approve" } }), "Approved (dry run)")}>Approve</Button><Button size="sm" variant="outline" onClick={() => act(reviewCampaign({ data: { campaignId: cp.id, action: "reject" } }), "Returned to draft")}>Reject</Button></>}
              </span></div>
            {pv && <p className="mt-2 text-xs text-muted-foreground">{pv.rows.length} storm-hit properties · {pv.rows.filter((r: any) => !r.reasons.length).length} eligible{pv.blocks.length ? ` · campaign blocked: ${reasonText(pv.blocks)}` : ""}{pv.liveBlocks?.length ? ` · live calling blocked: ${reasonText(pv.liveBlocks)}` : ""}</p>}
            {pv && <ul className="mt-2 max-h-64 divide-y divide-border overflow-auto text-xs">{pv.rows.map((r: any) => <li key={r.property_id} className="py-1"><b>{r.address}</b> · {r.phone ?? "no consented number"}{r.enrolled ? " · HarborShield enrolled" : ""} · {r.reasons.length ? <span className="text-destructive">{reasonText(r.reasons)}</span> : <span className="text-primary">Eligible</span>}</li>)}</ul>}
            {!!rows.length && <p className="mt-2 text-xs text-muted-foreground">Results: {Object.entries(rows.reduce((m: any, r: any) => ({ ...m, [`${r.mode}:${r.outcome}`]: (m[`${r.mode}:${r.outcome}`] ?? 0) + 1 }), {})).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(" · ")}</p>}
          </div>); })}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-2 rounded-lg border border-border bg-card p-4">
          <h2 className="font-semibold">AI-call consent records</h2>
          <p className="text-xs text-muted-foreground">Record only signed written consent you actually have. Enrollment or a contact form is not enough.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder="Phone" value={con.phone} onChange={(e) => setCon({ ...con, phone: e.target.value })} />
            <Input placeholder="Signer's name" value={con.signer} onChange={(e) => setCon({ ...con, signer: e.target.value })} />
            <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={con.method} onChange={(e) => setCon({ ...con, method: e.target.value })}><option value="e_signature">E-signature</option><option value="written_form">Signed paper form</option><option value="recorded_verbal_with_written_confirmation">Recorded verbal + written confirmation</option></select>
            <Input placeholder="Proof (document ID or link)" value={con.evidence} onChange={(e) => setCon({ ...con, evidence: e.target.value })} />
            <Input type="date" value={con.captured} onChange={(e) => setCon({ ...con, captured: e.target.value })} />
            <Input placeholder="State (TX)" maxLength={2} value={con.state} onChange={(e) => setCon({ ...con, state: e.target.value.toUpperCase() })} />
          </div>
          <Textarea rows={3} value={con.text} onChange={(e) => setCon({ ...con, text: e.target.value })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={con.own} onChange={(e) => setCon({ ...con, own: e.target.checked })} />This is my own number (for a test call)</label>
          <Button size="sm" onClick={async () => { const p = e164(con.phone); if (!p) return void toast.error("Enter a 10-digit US number"); if (!con.captured) return void toast.error("Enter the date consent was given"); const { data: u } = await supabase.auth.getUser(); await dbAct(db.from("outbound_voice_consents").insert({ company_id: active.companyId, phone: p, consent_text: con.text, signer_name: con.signer, method: con.method, evidence_ref: con.evidence, captured_at: con.captured, state: con.state || null, recorded_by: u.user?.id }), "Consent recorded"); }}>Record consent</Button>
          <ul className="divide-y divide-border text-xs">{d.consents.map((x: any) => <li key={x.id} className="flex justify-between gap-2 py-1"><span>{x.phone} · {x.signer_name} · {x.method.replace(/_/g, " ")} · {x.evidence_ref}{x.revoked_at ? " · REVOKED" : ""}</span>{!x.revoked_at && <button className="text-destructive underline" onClick={() => dbAct(db.from("outbound_voice_consents").update({ revoked_at: new Date().toISOString() }).eq("id", x.id), "Consent revoked")}>Revoke</button>}</li>)}</ul>
          <p className="text-xs text-muted-foreground">Linking consent to a monitored property happens when HarborShield sends it with proof; manual records here are for numbers not tied to a property.</p>
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-card p-4">
          <h2 className="font-semibold">Do-not-call list</h2>
          <div className="flex gap-2"><Input placeholder="Phone" value={dnc} onChange={(e) => setDnc(e.target.value)} /><Button size="sm" onClick={async () => { const p = e164(dnc); if (!p) return void toast.error("Enter a 10-digit US number"); const { data: u } = await supabase.auth.getUser(); await dbAct(db.from("outbound_dnc").insert({ company_id: active.companyId, phone: p, source: "internal_dnc", added_by: u.user?.id }), "Added — this number will never be called"); setDnc(""); }}>Add</Button></div>
          <p className="text-xs text-muted-foreground">Callers who tell Jackie "stop calling" are added automatically. National registry checks are not connected yet, so campaigns can't go live.</p>
          <ul className="max-h-40 overflow-auto text-xs">{d.dnc.map((x: any) => <li key={x.id}>{x.phone} · {x.source.replace(/_/g, " ")} · {new Date(x.added_at).toLocaleDateString()}</li>)}</ul>

          {isOwner && <div className="space-y-2 border-t border-border pt-3">
            <h3 className="font-semibold">Test call to your own phone</h3>
            <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={test.consentId} onChange={(e) => setTest({ ...test, consentId: e.target.value })}><option value="">Your consented number…</option>{ownConsents.map((x: any) => <option key={x.id} value={x.id}>{x.phone}</option>)}</select>
            <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={test.callerId} onChange={(e) => setTest({ ...test, callerId: e.target.value })}><option value="">Call from…</option>{d.numbers.map((n: any) => <option key={n.phone_number}>{n.phone_number}</option>)}</select>
            <Input placeholder="Type CALL +1… to confirm" value={test.confirm} onChange={(e) => setTest({ ...test, confirm: e.target.value })} />
            <Button size="sm" disabled={!test.consentId || !test.callerId} onClick={() => act(ownerTestCall({ data: { companyId: active.companyId, ...test } }), "Test call placed")}>Place test call</Button>
            <p className="text-xs text-muted-foreground">Blocked until StormBuddy turns outbound on and legal review is recorded.</p>
          </div>}
        </section>
      </div>

      <section className="rounded-lg border border-border bg-card p-4"><h2 className="mb-2 font-semibold">Activity log</h2>
        {!d.audit.length ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : <ul className="text-xs">{d.audit.map((a: any) => <li key={a.id}>{new Date(a.at).toLocaleString()} · {a.action.replace(/[:_]/g, " ")}</li>)}</ul>}</section>
    </div>
  );
}
