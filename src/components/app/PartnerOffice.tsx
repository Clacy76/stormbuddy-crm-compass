import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Bot, Camera, Check, Clock, FileText, FolderOpen, Inbox, Lock, PackageCheck, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CollapseSection } from "@/components/app/CollapseSection";
import { MetricRow } from "@/components/app/CrmUi";
import { PageHead, Panel } from "@/components/app/P2";
import { PartnerOfficeShell } from "@/components/app/PartnerOfficeShell";
import { BrandMark, InsurerPermissionForm, InvoiceEditor, Invoices, LetterEditor, LogoPicker, useLocalLogo, type Brand, type OfficeCtx } from "@/components/app/PartnerOfficeBilling";
import { approvedItems, supplementTotal } from "@/lib/macy-rules";
import { avgPitchDegrees, fmtPitch, fmtSqft, fmtSquares, sqftFromM2, squares, squaresWithWaste } from "@/lib/roof-math";
import { applyAction, canOpen, demoOffice, illustrativeShareCents, officeCounts, sharedWork, REFERRAL_RATES, STATUS_LABEL, viewsFor, visibleWork, type OfficeAction, type OfficeProfile, type OfficeState, type PartnerView, type Persona, type Work } from "@/lib/partner-office";

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const cents = (n: number) => usd(n / 100);
const when = (t: number) => new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const dueText = (w: Work, now: number) => {
  const h = Math.round((w.dueAt - now) / 3600_000);
  if (w.status === "delivered") return "Delivered";
  return h < 0 ? "Past due" : h < 72 ? `Due in ${h} h` : `Due in ${Math.round(h / 24)} days`;
};
const selectCls = "h-9 max-w-full rounded-md border border-input bg-background px-2 text-sm text-foreground";

type Ctx = OfficeCtx;

export function PartnerOffice({ view: asked, jobId, contractorId }: { view: PartnerView; jobId: string | undefined; contractorId: string | undefined }) {
  const [now] = useState(() => Date.now());
  const [state, setState] = useState(() => demoOffice(now));
  const [profile, setProfile] = useState<OfficeProfile>({ name: "Veristra (Demo)", logo: "VD", business: "Supplement and estimate partner office — fictional business information.", specialties: "Supplements, residential estimates, commercial takeoffs", area: "Example service area: Texas and Oklahoma", contact: "Office team · office@example.com · (202) 555-0148", turnaround: "Supplement: 48 hours · estimate: 3 business days", pricing: "Illustrative only: supplement $250 · estimate $400 · commercial takeoff quoted per job" });
  const [logoUrl, setLogo] = useLocalLogo();
  const brand: Brand = { profile, logoUrl };
  const [persona, setPersona] = useState<Persona>({ kind: "manager" });
  const act = (a: OfficeAction, ok: string) => {
    const r = applyAction(state, persona, a, Date.now());
    if (r.error) { toast.error(r.error); return false; }
    setState(r.state); toast.success(`${ok} (demo only)`); return true;
  };
  const views = viewsFor(persona);
  const view = views.includes(asked) ? asked : "queue";
  const ctx: Ctx = { state, persona, now, act };
  const job = jobId ? visibleWork(state, persona).find((w) => w.id === jobId) : undefined;
  const picked = persona.kind === "manager" ? "manager" : `${persona.kind}:${persona.id}`;

  const controls = <label className="flex min-w-0 items-center gap-2 text-xs font-medium"><span className="shrink-0">View as</span>
    <select aria-label="View the demo as" className={`${selectCls} min-w-0`} value={picked} onChange={(e) => { const [kind, id = ""] = e.target.value.split(":"); setPersona(kind === "writer" ? { kind, id } : kind === "contractor" ? { kind, id } : { kind: "manager" }); }}>
      <option value="manager">Supplementer: office manager</option>
      {state.writers.map((w) => <option key={w.id} value={`writer:${w.id}`}>Supplementer: {w.name}</option>)}
      {state.contractors.filter((c) => c.state === "active").map((c) => <option key={c.id} value={`contractor:${c.id}`}>Contractor: {c.company}</option>)}
    </select></label>;

  // Billing and letters need the manager's view and a job that contractor still shares.
  const desk = job && persona.kind === "manager" && canOpen(state, persona, job) && (view === "invoices" || view === "documents") ? view : null;

  return <PartnerOfficeShell view={jobId ? desk ?? "queue" : view} views={views} controls={controls}>
    {jobId ? (job && desk === "invoices" ? <InvoiceEditor key={job.id} ctx={ctx} w={job} brand={brand} /> : job && desk === "documents" ? <LetterEditor key={job.id} ctx={ctx} w={job} brand={brand} /> : job ? <JobOffice key={job.id} ctx={ctx} w={job} /> : <Locked text="This job isn't part of the view you picked." />)
      : view === "profile" ? <Profile brand={brand} setLogo={setLogo} save={setProfile} ctx={ctx} /> : view === "home" ? <Home ctx={ctx} /> : view === "contractors" ? <Contractors ctx={ctx} /> : view === "writers" ? <Writers ctx={ctx} />
      : view === "documents" ? <Documents ctx={ctx} contractorId={contractorId} /> : view === "invoices" ? <Invoices ctx={ctx} /> : view === "referrals" ? <Referrals ctx={ctx} /> : <Queue ctx={ctx} contractorId={contractorId} />}
  </PartnerOfficeShell>;
}

const Head = ({ title, sub }: { title: string; sub: string }) => <PageHead title={title} sub={sub} />;
const company = (s: OfficeState, id: string) => s.contractors.find((c) => c.id === id)?.company ?? "";
const writerName = (s: OfficeState, id: string | null) => s.writers.find((w) => w.id === id)?.name ?? "Not assigned";
const StatusBadge = ({ w }: { w: Work }) => <Badge variant={w.status === "requested" || w.status === "needs_info" ? "outline" : "secondary"}>{STATUS_LABEL[w.status]}</Badge>;

function Locked({ text }: { text: string }) {
  return <Card><CardContent className="flex flex-wrap items-center gap-3 p-6"><Lock className="h-5 w-5 text-muted-foreground" /><p className="mr-auto text-sm">{text}</p><Button variant="outline" size="sm" asChild><Link to="/partner-office" search={{ view: "queue" }}>Back to Work Queue</Link></Button></CardContent></Card>;
}

function WorkList({ ctx, rows, empty }: { ctx: Ctx; rows: Work[]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return <ul className="divide-y divide-border">{rows.map((w) => {
    const open = canOpen(ctx.state, ctx.persona, w);
    return <li key={w.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0"><p className="font-semibold text-ink">{w.type} <span className="font-mono text-xs font-normal text-muted-foreground">{w.id}</span></p>
        <p className="text-sm text-muted-foreground">{open ? `${w.customer} · ${w.address}` : "Job details hidden until the contractor shares this job"}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{company(ctx.state, w.contractorId)} · {open ? `${writerName(ctx.state, w.writerId)} · ` : ""}{w.turnaround} turnaround · {dueText(w, ctx.now)}</p></div>
      <div className="flex flex-wrap items-center gap-2"><StatusBadge w={w} />{open ? <Button size="sm" variant="outline" asChild><Link to="/partner-office" search={{ job: w.id }} aria-label={`Open ${w.id}`}>Open</Link></Button> : <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" />Not shared</span>}</div>
    </li>; })}</ul>;
}

function Home({ ctx }: { ctx: Ctx }) {
  const n = officeCounts(ctx.state, ctx.now);
  const attention = ctx.state.work.filter((w) => w.status !== "delivered" && w.status !== "declined" && w.status !== "cancelled").sort((a, b) => a.dueAt - b.dueAt);
  const subs = ctx.state.referrals.filter((r) => r.status === "Active subscription").length;
  const alerts = [["Granite Peak Roofing (Demo)", "Reminder to accept the invitation"], ["Bluebird Exteriors (Demo)", "Reminder to share job PO-1004"], ["Lone Pine Roofing (Demo)", "Delivered work is ready to review"]] as const;
  return <div className="space-y-5">
    <Head title="Veristra Partner Office" sub="Supplements, estimates and takeoffs from the contractors who chose to work with you." />
    <MetricRow items={[{ label: "New requests", value: n.requests, icon: Inbox }, { label: "Waiting on documents", value: n.waiting, icon: FolderOpen }, { label: "Due within 48 h", value: n.due, icon: Clock }, { label: "Delivered", value: n.delivered, icon: PackageCheck }]} />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Panel title="Open work, soonest first"><WorkList ctx={ctx} rows={attention} empty="No open work." /></Panel>
      <div className="space-y-4">
        <Panel title="Onboarding alerts" action={<Badge variant="outline">Preview · not sent</Badge>}>
          <ul className="space-y-2 text-sm">{alerts.map(([who, what]) => <li key={who}><p className="font-medium">{what}</p><p className="text-xs text-muted-foreground">Would go to {who}</p></li>)}</ul>
        </Panel>
        <Panel title="Referral subscriptions" action={<Badge variant="outline">Illustration</Badge>}>
          <p className="text-sm">{subs} active in this example. Kept separate from job work and invoices.</p>
          <Button className="mt-3" size="sm" variant="outline" asChild><Link to="/partner-office" search={{ view: "referrals" }}>See referrals</Link></Button>
        </Panel>
      </div>
    </div>
  </div>;
}

function Profile({ brand, setLogo, save, ctx }: { brand: Brand; setLogo: (url: string) => void; save: (p: OfficeProfile) => void; ctx: Ctx }) {
  const { profile } = brand;
  const [draft, setDraft] = useState(profile);
  const labels: Record<keyof OfficeProfile, string> = { name: "Company name", logo: "Initials when there is no logo", business: "Business information", specialties: "Specialties", area: "Service area", contact: "Business contact", turnaround: "Turnaround", pricing: "Illustrative pricing" };
  return <div className="space-y-5">
    <Head title="My Profile" sub="Your partner company profile. Example branding only; changes stay in this demo until reload." />
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Company profile"><LogoPicker brand={brand} setLogo={setLogo} /><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(draft); toast.success("Profile updated (demo only)"); }}>
        {(Object.keys(labels) as (keyof OfficeProfile)[]).map((k) => <label key={k} className="block text-xs font-medium">{labels[k]}<Input className="mt-1" required={k === "name" || k === "logo"} maxLength={k === "logo" ? 4 : 300} value={draft[k]} onChange={(e) => setDraft((p) => ({ ...p, [k]: e.target.value }))} /></label>)}
        <Button type="submit" size="sm">Update demo profile</Button>
      </form></Panel>
      <div className="space-y-4"><Panel title="Profile preview" action={<Badge variant="outline">Example only</Badge>}>
        <div className="mb-4 flex items-center gap-3"><BrandMark brand={brand} /><p className="font-display text-xl font-bold text-ink">{profile.name}</p></div>
        <dl className="space-y-3 text-sm">{(Object.keys(labels) as (keyof OfficeProfile)[]).filter((k) => k !== "name" && k !== "logo").map((k) => <div key={k}><dt className="text-xs text-muted-foreground">{labels[k]}</dt><dd className="break-words">{profile[k]}</dd></div>)}</dl>
        <p className="mt-4 text-xs text-muted-foreground">No actual Veristra logo is used. Pricing and turnaround are fictional, not commitments. Your logo and contact details also appear on invoices and letters.</p>
      </Panel><Panel title="Connected contractors"><ul className="space-y-2">{ctx.state.contractors.map((c) => <li key={c.id}><Link className="text-sm font-medium text-primary underline" to="/partner-office" search={{ view: "queue", contractor: c.id }}>{c.company}</Link><span className="ml-2 text-xs text-muted-foreground">{c.state} · {sharedWork(ctx.state, ctx.persona, c.id).length} shared jobs</span></li>)}</ul></Panel></div>
    </div>
  </div>;
}

function Contractors({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState({ company: "", contact: "", email: "" });
  const [preview, setPreview] = useState<typeof f | null>(null);
  const field = (k: keyof typeof f, label: string, placeholder: string, type = "text") => <label className="text-xs font-medium">{label}<Input className="mt-1 h-9" type={type} maxLength={120} placeholder={placeholder} value={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} /></label>;
  return <div className="space-y-5">
    <Head title="My Contractors" sub="Each contractor creates its own account and decides which jobs you can open. An invitation gives you no access." />
    <Panel title="Your contractors">
      <ul className="divide-y divide-border">{ctx.state.contractors.map((c) => {
        const shared = ctx.state.work.filter((w) => w.contractorId === c.id && canOpen(ctx.state, ctx.persona, w)).length;
        return <li key={c.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><p className="font-semibold text-ink">{c.company}</p><p className="break-words text-xs text-muted-foreground">{c.contact} · {c.email} · {c.since}</p><p className="text-xs text-muted-foreground">{shared} {shared === 1 ? "job" : "jobs"} shared with you</p></div>
          <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" asChild><Link to="/partner-office" search={{ view: "queue", contractor: c.id }} aria-label={`View shared jobs for ${c.company}`}>Shared jobs</Link></Button><Button size="sm" variant="outline" asChild><Link to="/partner-office" search={{ view: "documents", contractor: c.id }} aria-label={`Documents and messages for ${c.company}`}>Documents & Messages</Link></Button><Badge variant={c.state === "active" ? "secondary" : "outline"} className="capitalize">{c.state}</Badge>
            {c.state === "pending" && <Button size="sm" variant="outline" onClick={() => ctx.act({ type: "contractorState", id: c.id, value: "active" }, `${c.company} joined`)}>Simulate joining</Button>}
            {c.state === "active" && <Button size="sm" variant="ghost" onClick={() => ctx.act({ type: "contractorState", id: c.id, value: "deactivated" }, "Contractor deactivated, job access closed")}>Deactivate</Button>}</div></li>; })}</ul>
    </Panel>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Invite a contractor">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ctx.act({ type: "invite", ...f }, "Invitation preview added")) { setPreview(f); setF({ company: "", contact: "", email: "" }); } }}>
          {field("company", "Company name", "Sample Roofing Co")}{field("contact", "Authorized business contact", "Owner or office manager")}{field("email", "Business email", "owner@example.com", "email")}
          <Button type="submit" size="sm">Preview invitation</Button>
          <p className="text-xs text-muted-foreground">Sending is off in this preview. Invite one business at a time; contact lists can't be uploaded.</p>
        </form>
        {preview && <div className="mt-3 rounded-md border border-border bg-muted/40 p-3 text-sm" role="status"><p className="text-xs font-semibold text-muted-foreground">Preview, not sent to {preview.email}</p><p className="mt-1">Hello {preview.contact}, Veristra invites {preview.company} to connect on StormBuddy. You create your own account and choose each job you share. You can stop sharing at any time.</p></div>}
      </Panel>
      <Panel title="Your referral link" action={<Badge variant="outline">Example only</Badge>}>
        <p className="break-all rounded-md border border-border bg-muted/40 p-3 font-mono text-sm">stormbuddy.example/join?ref=VERISTRA-DEMO</p>
        <p className="mt-2 text-sm text-muted-foreground">Code <strong className="text-foreground">VERISTRA-DEMO</strong>. This address doesn't work yet. A referral records who introduced the contractor and never opens its jobs.</p>
      </Panel>
    </div>
  </div>;
}

function Queue({ ctx, contractorId }: { ctx: Ctx; contractorId: string | undefined }) {
  const [filter, setFilter] = useState("all");
  const all = contractorId ? sharedWork(ctx.state, ctx.persona, contractorId) : visibleWork(ctx.state, ctx.persona);
  const rows = filter === "all" ? all : all.filter((w) => w.status === filter);
  const sub = ctx.persona.kind === "manager" ? "Every request sent to your office. Details open only for jobs the contractor shared." : ctx.persona.kind === "writer" ? "Only the work assigned to you." : "Your own requests. You control what the office can open.";
  return <div className="space-y-5">
    <Head title="Work Queue" sub={contractorId ? `${company(ctx.state, contractorId)} · Permitted shared jobs only.` : sub} />
    {contractorId && <Button variant="outline" size="sm" asChild><Link to="/partner-office" search={{ view: "documents", contractor: contractorId }}>Documents & Messages for this contractor</Link></Button>}
    <Panel title={`${rows.length} ${rows.length === 1 ? "request" : "requests"}`} action={<select aria-label="Filter by status" className={selectCls} value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All statuses</option>{(["requested", "accepted", "needs_info", "delivered", "declined"] as const).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>}>
      <WorkList ctx={ctx} rows={rows} empty="Nothing here with that status." />
    </Panel>
  </div>;
}

function Writers({ ctx }: { ctx: Ctx }) {
  return <div className="space-y-5">
    <Head title="My Writers" sub="Your own staff. Each writer opens only assigned jobs, never a contractor's whole account." />
    <Panel title="Writers"><ul className="divide-y divide-border">{ctx.state.writers.map((w) => {
      const mine = visibleWork(ctx.state, { kind: "writer", id: w.id });
      return <li key={w.id} className="py-3"><p className="font-semibold text-ink">{w.name}</p><p className="text-sm text-muted-foreground">{w.focus}</p><p className="mt-1 text-xs text-muted-foreground">{mine.length ? `Assigned: ${mine.map((x) => x.id).join(", ")}` : "No assigned work"}</p></li>; })}</ul></Panel>
    <p className="text-xs text-muted-foreground">Use "View as" at the top to see exactly what a writer sees. Inviting staff isn't part of this preview.</p>
  </div>;
}

function Documents({ ctx, contractorId }: { ctx: Ctx; contractorId: string | undefined }) {
  const rows = sharedWork(ctx.state, ctx.persona, contractorId);
  return <div className="space-y-5">
    <Head title="Documents & Messages" sub="Files and notes from shared jobs only. File names are examples, so there is nothing to download." />
    {rows.length === 0 && <p className="text-sm text-muted-foreground">No shared jobs in this view.</p>}
    {rows.map((w) => <Panel key={w.id} title={`${w.id} · ${w.customer}`} action={<div className="flex flex-wrap gap-2">{ctx.persona.kind === "manager" && <Button size="sm" asChild><Link to="/partner-office" search={{ view: "documents", job: w.id }} aria-label={`Draft correspondence for ${w.id}`}>Draft correspondence</Link></Button>}<Button size="sm" variant="outline" asChild><Link to="/partner-office" search={{ job: w.id }}>Open {w.id}</Link></Button></div>}>
      <div className="grid gap-4 md:grid-cols-2"><DocList w={w} /><Notes w={w} /></div>{ctx.persona.kind === "contractor" && <InsurerPermissionForm ctx={ctx} w={w} />}</Panel>)}
  </div>;
}
const DocList = ({ w }: { w: Work }) => w.documents.length ? <ul className="space-y-2 text-sm">{w.documents.map((d) => <li key={d.name} className="flex items-start gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-ink-primary" /><span className="min-w-0"><span className="block break-words font-medium">{d.name}</span><span className="text-xs text-muted-foreground">{d.kind} · from {d.from}</span></span></li>)}</ul> : <p className="text-sm text-muted-foreground">No files listed.</p>;
const Notes = ({ w }: { w: Work }) => w.notes.length ? <ul className="space-y-2 text-sm">{w.notes.map((n, i) => <li key={i}><p>{n.text}</p><p className="text-xs text-muted-foreground">{n.who} · {when(n.at)}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">No notes yet.</p>;

function Referrals({ ctx }: { ctx: Ctx }) {
  const [tier, setTier] = useState<keyof typeof REFERRAL_RATES>("referral");
  const active = ctx.state.referrals.filter((r) => r.status === "Active subscription");
  return <div className="space-y-5">
    <Head title="Referrals & Earnings" sub="An illustration for discussion. No rate, price or payout has been agreed." />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel title="Referred contractors" action={<Badge variant="outline">Fictional</Badge>}><ul className="divide-y divide-border">{ctx.state.referrals.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="font-semibold text-ink">{r.company}</p><p className="text-xs text-muted-foreground">Example subscription collected: {cents(r.collectedCents)}</p></div><Badge variant={r.status === "Active subscription" ? "secondary" : "outline"}>{r.status}</Badge></li>)}</ul></Panel>
      <Panel title="Example month">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Example rate"><Button size="sm" aria-pressed={tier === "referral"} variant={tier === "referral" ? "default" : "outline"} onClick={() => setTier("referral")}>Referral 20%</Button><Button size="sm" aria-pressed={tier === "distribution"} variant={tier === "distribution" ? "default" : "outline"} onClick={() => setTier("distribution")}>Distribution 25%</Button></div>
        <p className="mt-4 font-display text-3xl font-extrabold text-ink" aria-live="polite">{cents(illustrativeShareCents(ctx.state.referrals, tier))}</p>
        <p className="text-sm text-muted-foreground">{REFERRAL_RATES[tier]}% of {cents(active.reduce((t, r) => t + r.collectedCents, 0))} collected from {active.length} active subscriptions.</p>
        <p className="mt-3 text-xs text-muted-foreground">{tier === "distribution" ? "25% applies only if an active distribution agreement is made later. " : ""}Only StormBuddy subscription money counts. Insurance claim proceeds and job fees never do.</p>
      </Panel>
    </div>
  </div>;
}

function JobOffice({ ctx, w }: { ctx: Ctx; w: Work }) {
  const { state, persona, act } = ctx;
  const mine = persona.kind === "contractor";
  const manager = persona.kind === "manager";
  const [quote, setQuote] = useState(w.quoteCents ? String(w.quoteCents / 100) : "");
  const [missing, setMissing] = useState("");
  const [note, setNote] = useState("");
  if (!canOpen(state, persona, w)) return <div className="space-y-4"><Locked text={`${company(state, w.contractorId)} hasn't shared ${w.id} with your office. Only the contractor can open it.`} /></div>;
  const closed = w.status === "declined" || w.status === "cancelled";
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" asChild><Link to="/partner-office" search={{ view: "queue" }}>← Work Queue</Link></Button><Button size="sm" variant="outline" asChild><Link to="/partner-office" search={{ view: "documents", contractor: w.contractorId }}>Documents & Messages</Link></Button><StatusBadge w={w} /><span className="text-sm text-muted-foreground">{dueText(w, ctx.now)} · {w.turnaround} turnaround</span></div>
    <Head title={`${w.type} · ${w.customer}`} sub={`${w.id} · ${w.address} · ${company(state, w.contractorId)}`} />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4"><EvidencePanel ctx={ctx} w={w} /></div>
      <div className="min-w-0 space-y-4">
        <Panel title="Next step">
          <div className="space-y-3 text-sm">
            {w.missing.length > 0 && <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3"><p className="flex items-center gap-1 font-semibold"><AlertTriangle className="h-4 w-4" />Still needed</p><ul className="ml-5 list-disc text-xs">{w.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
            {w.status === "requested" && (manager ? <div className="flex gap-2"><Button size="sm" onClick={() => act({ type: "accept", id: w.id }, "Request accepted")}><Check />Accept</Button><Button size="sm" variant="ghost" onClick={() => act({ type: "decline", id: w.id }, "Request declined")}><X />Decline</Button></div> : <p>The office hasn't accepted this yet.</p>)}
            {w.status === "accepted" && !mine && <>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (act({ type: "needInfo", id: w.id, item: missing }, "Sent back for information")) setMissing(""); }}><Input aria-label="What is missing" className="h-9" maxLength={120} placeholder="What is missing?" value={missing} onChange={(e) => setMissing(e.target.value)} /><Button size="sm" variant="outline" type="submit">Send back</Button></form>
              <Button size="sm" className="w-full" onClick={() => act({ type: "deliver", id: w.id }, "Delivered for review")}><PackageCheck />Deliver for contractor review</Button></>}
            {w.status === "accepted" && mine && <p>The office is working on this{w.revisions ? ` (revision ${w.revisions})` : ""}.</p>}
            {w.status === "needs_info" && <Button size="sm" className="w-full" onClick={() => act({ type: "filesReceived", id: w.id }, "Marked as received")}>Simulate receiving it</Button>}
            {w.review === "awaiting" && (mine ? <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => act({ type: "approveDelivery", id: w.id }, "Work approved")}><Check />Approve work</Button><Button size="sm" variant="outline" onClick={() => act({ type: "revise", id: w.id }, "Revision requested")}>Request revision</Button></div> : <p>Waiting for the contractor to review.</p>)}
            {w.review === "approved" && <p className="flex items-center gap-1 font-medium"><ShieldCheck className="h-4 w-4" />Contractor approved this work.</p>}
            {closed && <p>This request is closed.</p>}
            <p className="text-xs text-muted-foreground">The contractor decides what is submitted. The office doesn't submit or negotiate claims, and no result is promised.</p>
          </div>
        </Panel>
        <Panel title="Writer and quote">
          <div className="space-y-3 text-sm">
            {manager && !closed ? <label className="block text-xs font-medium">Assigned writer<select className={`${selectCls} mt-1 w-full`} value={w.writerId ?? ""} onChange={(e) => e.target.value && act({ type: "assign", id: w.id, writerId: e.target.value }, "Writer assigned")}><option value="">Pick a writer…</option>{state.writers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label> : <p>{writerName(state, w.writerId)}</p>}
            <p className="flex justify-between gap-2"><span>Quote</span><strong>{w.quoteCents ? cents(w.quoteCents) : "None yet"}</strong></p>
            <p className="text-xs text-muted-foreground">{{ none: "No quote prepared.", awaiting: "Waiting for contractor approval.", approved: "Approved by the contractor.", changes: "Contractor asked for a different quote." }[w.quote]}</p>
            {manager && !closed && w.status !== "delivered" && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act({ type: "quote", id: w.id, cents: Math.round(Number(quote) * 100) }, "Quote ready for approval"); }}><Input aria-label="Quote in dollars" className="h-9" type="number" min={1} step="0.01" value={quote} onChange={(e) => setQuote(e.target.value)} /><Button size="sm" variant="outline" type="submit">{w.quoteCents ? "Revise quote" : "Prepare quote"}</Button></form>}
            {mine && w.quote === "awaiting" && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => act({ type: "approveQuote", id: w.id }, "Quote approved")}>Approve quote</Button><Button size="sm" variant="outline" onClick={() => act({ type: "changeQuote", id: w.id }, "Different quote requested")}>Ask for changes</Button></div>}
            {manager && w.quote === "approved" && <Button size="sm" variant="outline" className="w-full" asChild><Link to="/partner-office" search={{ view: "invoices", job: w.id }}><FileText />{w.invoice ? "Open service invoice" : "Draft service invoice"}</Link></Button>}
            <p className="text-xs text-muted-foreground">The office invoices the contractor directly. StormBuddy doesn't hold or move this money. Amounts are examples.</p>
          </div>
        </Panel>
        <Panel title="Job sharing">
          <p className="text-sm">{w.consent === "granted" ? "Shared with this office, for this job only." : w.consent === "withdrawn" ? "Sharing stopped. The office can't open this job." : "Not shared yet."}</p>
          {mine ? <Button className="mt-3" size="sm" variant="outline" onClick={() => act({ type: "consent", id: w.id, value: w.consent === "granted" ? "withdrawn" : "granted" }, w.consent === "granted" ? "Sharing stopped" : "Job shared")}>{w.consent === "granted" ? "Stop sharing this job" : "Share this job"}</Button> : <p className="mt-1 text-xs text-muted-foreground">Only the contractor can change this.</p>}
        </Panel>
        <Panel title="Notes">
          <Notes w={w} />
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (act({ type: "note", id: w.id, text: note }, "Note added, not sent to anyone")) setNote(""); }}><Input aria-label="Add a demo note" className="h-9" maxLength={300} placeholder="Add a demo note" value={note} onChange={(e) => setNote(e.target.value)} /><Button size="sm" variant="outline" type="submit">Add</Button></form>
        </Panel>
        <Panel title="Activity"><ol className="space-y-2 text-xs">{[...w.audit].reverse().map((a, i) => <li key={i}><span className="font-medium">{a.event}</span><span className="block text-muted-foreground">{a.who} · {when(a.at)}</span></li>)}</ol></Panel>
      </div>
    </div>
  </div>;
}

const Section = ({ title, badge, children }: { title: string; badge?: string; children: React.ReactNode }) => <CollapseSection title={title} className="rounded-lg border border-border bg-card p-4" actions={badge ? <Badge variant="outline">{badge}</Badge> : undefined}><div className="mt-3 text-sm">{children}</div></CollapseSection>;
const None = ({ what }: { what: string }) => <p className="text-muted-foreground">{what} not shared for this job.</p>;
const Fact = ({ k, v }: { k: string; v: string }) => <div className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="font-display text-lg font-bold text-ink">{v}</p></div>;

function EvidencePanel({ ctx, w }: { ctx: Ctx; w: Work }) {
  const { segments, wastePct = 10, measuredOn, health, photos, carrier, analysis } = w.evidence;
  const sqft = segments ? sqftFromM2(segments.reduce((t, s) => t + s.areaM2, 0)) : 0;
  const mine = ctx.persona.kind === "contractor";
  const kept = analysis ? approvedItems(analysis.items, w.decisions) : [];
  return <>
    <Section title="Job scope"><p>{w.scope}</p></Section>
    <Section title="Measurements · BuddyScope" badge="Demo evidence">{segments ? <>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4"><Fact k="Roof area" v={`${fmtSqft(sqft)} sq ft`} /><Fact k="Squares" v={fmtSquares(squares(sqft))} /><Fact k={`With ${wastePct}% waste`} v={fmtSquares(squaresWithWaste(sqft, wastePct))} /><Fact k="Average pitch" v={fmtPitch(avgPitchDegrees(segments))} /></div>
      <table className="mt-3 w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Slope</th><th className="py-1">Pitch</th><th className="py-1 text-right">Area</th></tr></thead><tbody>{segments.map((s, i) => <tr key={i} className="border-t border-border"><td className="py-1">Slope {i + 1}</td><td>{fmtPitch(s.pitchDegrees)}</td><td className="text-right">{fmtSqft(sqftFromM2(s.areaM2))} sq ft</td></tr>)}</tbody></table>
      <p className="mt-2 text-xs text-muted-foreground">Invented slopes dated {measuredOn}, calculated with StormBuddy's own roof math. No address lookup was made.</p></> : <None what="Measurements" />}</Section>
    <Section title="Property Health Report" badge="Demo evidence">{health ? <dl className="grid gap-3 sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Overall roof condition</dt><dd className="font-semibold">{health.condition}</dd></div><div><dt className="text-xs text-muted-foreground">Inspected</dt><dd>{health.date} · {health.inspector}</dd></div><div><dt className="text-xs text-muted-foreground">Visible damage</dt><dd><ul className="ml-4 list-disc">{health.damage.map((d) => <li key={d}>{d}</li>)}</ul></dd></div><div><dt className="text-xs text-muted-foreground">Recommended work</dt><dd>{health.recommended}</dd></div></dl> : <None what="A Property Health Report was" />}</Section>
    <Section title={`Photos (${photos.length})`} badge="Demo evidence">{photos.length ? <ul className="grid gap-2 sm:grid-cols-3">{photos.map((p) => <li key={p.name} className="rounded-md border border-border p-3"><Camera className="h-5 w-5 text-muted-foreground" aria-hidden="true" /><p className="mt-2 font-medium">{p.name}</p><p className="text-xs text-muted-foreground">{p.shows}</p></li>)}</ul> : <None what="Photos were" />}{photos.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Photo log entries only. The demo contains no real property images.</p>}</Section>
    <Section title="Carrier estimate" badge="Demo evidence">{carrier ? <div className="overflow-x-auto"><p className="mb-2 text-xs text-muted-foreground">{carrier.name}</p><table className="w-full text-sm"><tbody>{carrier.lines.map((l) => <tr key={l.item} className="border-t border-border"><td className="py-1.5 pr-2">{l.item}</td><td className="whitespace-nowrap pr-2">{l.qty} {l.unit}</td><td className="text-right">{usd(l.qty * l.unitPrice)}</td></tr>)}<tr className="border-t border-border font-bold"><td className="py-1.5" colSpan={2}>Carrier total</td><td className="text-right">{usd(supplementTotal(carrier.lines.map((l) => ({ quantity: l.qty, unitPrice: l.unitPrice }))))}</td></tr></tbody></table></div> : <None what="A carrier estimate was" />}</Section>
    <Section title="Stormy and Macy analysis" badge="Written for demo">{analysis ? <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Example of the existing supplement review. No AI was run. {mine ? "Approve or reject each line." : "Only the contractor approves lines."}</p>
      {analysis.items.map((it, i) => { const d = w.decisions[String(i)]; return <div key={it.description} className="rounded-md border border-border p-3">
        <div className="flex flex-wrap items-start gap-2"><div className="min-w-0 flex-1"><strong>{it.category} · {it.description}</strong><p className="text-xs text-muted-foreground">{it.quantity ?? "Quantity needed"} {it.unit} × {it.unitPrice != null ? usd(it.unitPrice) : "price needed"}</p></div><Badge variant={it.evidence === "supported" ? "secondary" : "outline"}>{it.evidence === "supported" ? "Proof shown" : it.evidence === "partial" ? "Partial proof" : "Proof missing"}</Badge>{d && <Badge variant="outline" className="capitalize">{d}</Badge>}</div>
        <p className="mt-1">{it.reason}</p>{it.evidenceNeeded && <p className="mt-1 text-xs text-destructive">Needed: {it.evidenceNeeded}</p>}{it.codeReference && <p className="mt-1 text-xs text-muted-foreground">Code: {it.codeReference} (not verified; confirm with the local building department)</p>}
        {mine && <div className="mt-2 flex gap-2"><Button size="sm" variant={d === "approved" ? "default" : "outline"} onClick={() => ctx.act({ type: "decide", id: w.id, index: i, value: "approved" }, "Line approved")}><Check />Approve</Button><Button size="sm" variant={d === "rejected" ? "secondary" : "ghost"} onClick={() => ctx.act({ type: "decide", id: w.id, index: i, value: "rejected" }, "Line rejected")}><X />Reject</Button></div>}</div>; })}
      <p className="flex items-center gap-2 font-medium"><Bot className="h-4 w-4" />{kept.length} of {analysis.items.length} lines approved by the contractor · {usd(supplementTotal(kept))}</p>
      {analysis.missingEvidence.length > 0 && <p className="text-xs text-muted-foreground">Still missing: {analysis.missingEvidence.join("; ")}</p>}
    </div> : <None what="An analysis was" />}</Section>
  </>;
}
