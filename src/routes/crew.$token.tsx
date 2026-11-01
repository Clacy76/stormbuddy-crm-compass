import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Camera, CheckCircle2, HardHat, Loader2, MessageSquare, Package, PackagePlus, AlertTriangle, Send } from "lucide-react";
import { toast, Toaster } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { crewPost, crewTranslate, getCrewPortal } from "@/lib/crew.functions";
import { LanguageEngine, LanguageToggle } from "@/components/app/Language";
import { requestLabel } from "@/lib/crew";
import { photoToDataUrl } from "@/lib/image-data-url";

export const Route = createFileRoute("/crew/$token")({
  head: () => ({ meta: [
    { title: "Crew portal · StormBuddy" }, { name: "description", content: "Assigned jobs, material orders, messages and progress for your crew." },
    { property: "og:title", content: "Crew portal · StormBuddy" }, { property: "og:description", content: "Assigned jobs, material orders, messages and progress for your crew." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: CrewPortal,
});

type Portal = Awaited<ReturnType<typeof getCrewPortal>>;
type Job = Extract<Portal, { state: "ok" }>["jobs"][number];

function CrewPortal() {
  const { token } = Route.useParams();
  const key = `crew-email-${token.slice(0, 12)}`;
  const [email, setEmail] = useState(""); const [typed, setTyped] = useState("");
  const [data, setData] = useState<Portal | null>(null); const [busy, setBusy] = useState(false);
  const [jobId, setJobId] = useState(""); const [wrong, setWrong] = useState(false);

  const load = useCallback(async (e: string) => {
    setBusy(true);
    try {
      const d = await getCrewPortal({ data: { token, email: e } });
      setData(d);
      if (d.state === "ok") { localStorage.setItem(key, e); setEmail(e); setJobId((j) => j || d.jobs[0]?.id || ""); }
      else if (d.state === "email") { localStorage.removeItem(key); setWrong(!!e); }
    } catch { setData({ state: "invalid" }); }
    setBusy(false);
  }, [token, key]);

  useEffect(() => { const saved = localStorage.getItem(key); if (saved) load(saved); else setData({ state: "email" }); }, [key, load]);

  const shell = (body: React.ReactNode) => (
    <LanguageEngine scope={`crew-${token.slice(0, 12)}`} translate={(texts) => crewTranslate({ data: { token, email: email || typed, texts } })}>
    <div className="min-h-screen bg-muted/40">
      <Toaster richColors position="top-center" />
      <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3"><HardHat className="h-5 w-5 text-primary" /><span className="font-display font-bold">Crew portal</span><span className="ml-auto flex items-center gap-3">{data?.state === "ok" && <span className="text-sm text-muted-foreground" translate="no">{data.crew} · {data.company}</span>}<LanguageToggle /></span></div></header>
      <main className="mx-auto max-w-5xl p-4">{body}</main>
    </div>
    </LanguageEngine>
  );

  if (!data) return shell(<p className="py-20 text-center text-muted-foreground"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>);
  if (data.state === "invalid" || data.state === "revoked" || data.state === "expired") return shell(
    <div className="mx-auto mt-16 max-w-md rounded-xl border border-border bg-card p-6 text-center"><h1 className="font-display text-xl font-bold">This link isn't active</h1><p className="mt-2 text-sm text-muted-foreground">{data.state === "expired" ? "Your invite has expired." : data.state === "revoked" ? "This invite was replaced or turned off." : "We couldn't find this invite."} Ask your contractor to send a new crew portal invite.</p></div>);
  if (data.state === "email") return shell(
    <form className="mx-auto mt-16 max-w-md space-y-3 rounded-xl border border-border bg-card p-6" onSubmit={(e) => { e.preventDefault(); load(typed.trim()); }}>
      <h1 className="font-display text-xl font-bold">Confirm it's you</h1>
      <p className="text-sm text-muted-foreground">Enter the email address your invite was sent to.</p>
      {wrong && <p className="text-sm text-destructive" role="alert">That email doesn't match this invite.</p>}
      <Label htmlFor="crew-email">Email</Label><Input id="crew-email" type="email" required value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="email" />
      <Button className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Open my jobs</Button>
    </form>);

  const jobsList = data.jobs ?? [];
  const job = jobsList.find((j) => j.id === jobId);
  return shell(
    <div className="space-y-4">
      <div><h1 className="font-display text-2xl font-bold">Hi {data.leader || data.crew}</h1><p className="text-sm text-muted-foreground">You can only see jobs {data.company} assigned to your crew.</p></div>
      {!jobsList.length ? <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No jobs assigned yet. Come back to this link when you get a new assignment.</p> : <>
        <div className="flex flex-wrap gap-2">{jobsList.map((j) => <Button key={j.id} variant={j.id === jobId ? "default" : "outline"} onClick={() => setJobId(j.id)}>{j.job} · {j.address || j.label}</Button>)}</div>
        {job && <JobView job={job} token={token} email={email} reload={() => load(email)} />}
      </>}
    </div>);
}

function JobView({ job, token, email, reload }: { job: Job; token: string; email: string; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const post = async (payload: Omit<Parameters<typeof crewPost>[0]["data"], "token" | "email" | "assignmentId">, done?: () => void) => {
    setBusy(true);
    try { await crewPost({ data: { token, email, assignmentId: job.id, ...payload } }); toast.success("Sent to your contractor"); done?.(); reload(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not send"); }
    setBusy(false);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs text-muted-foreground">Job {job.job}</p><h2 className="font-display text-lg font-bold">{job.address}</h2><p className="text-sm">{job.label}</p></div><Badge variant="secondary">{job.progress}% complete</Badge></div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Start</dt><dd>{job.start || "TBD"}</dd></div><div><dt className="text-muted-foreground">Expected completion</dt><dd>{job.end || "TBD"}</dd></div>
            {job.scope && <div className="sm:col-span-2"><dt className="text-muted-foreground">Scope of work</dt><dd className="whitespace-pre-wrap">{job.scope}</dd></div>}
            {job.instructions && <div className="sm:col-span-2"><dt className="text-muted-foreground">Special instructions</dt><dd className="whitespace-pre-wrap">{job.instructions}</dd></div>}
            {job.contact && <div className="sm:col-span-2"><dt className="text-muted-foreground">Contractor contact</dt><dd>{job.contact}</dd></div>}
          </dl>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="flex items-center gap-2 font-semibold"><Package className="h-4 w-4" /> Material order</h3>
          {!job.orders.length && <p className="mt-2 text-sm text-muted-foreground">No material order shared for this job yet.</p>}
          {job.orders.map((o) => (
            <div key={o.id} className="mt-3 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm"><b>{o.po || "Order"}</b><Badge variant={o.submitted ? "default" : "outline"}>{o.statusLabel}</Badge>{o.supplier && <span className="text-muted-foreground">· {o.supplier}</span>}{o.received && <Badge variant="secondary"><CheckCircle2 className="h-3 w-3" /> Received</Badge>}</div>
              <p className="mt-1 text-xs text-muted-foreground">{o.delivery.method} · {o.delivery.date || "date TBD"} {o.delivery.time} · {o.delivery.address || job.address}</p>
              {o.notes && <p className="mt-1 text-xs">Handling: {o.notes}</p>}
              <table className="mt-2 w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th>Material</th><th>Brand / spec</th><th className="text-right">Qty</th></tr></thead>
                <tbody>{o.items.map((i, n) => <tr key={n} className="border-t border-border"><td className="py-1">{i.name}</td><td className="text-xs text-muted-foreground">{[i.brand, i.spec].filter(Boolean).join(" · ")}</td><td className="text-right">{i.qty} {i.unit}</td></tr>)}</tbody></table>
              <DeliveryActions busy={busy} received={!!o.received} onSend={(kind, body, photo, done) => post({ kind, body, photo, orderId: o.id }, done)} />
            </div>
          ))}
        </section>
        <RequestMaterials busy={busy} job={job} onSend={(p, done) => post({ kind: "request", ...p }, done)} />
      </div>
      <Thread job={job} busy={busy} onSend={(p, done) => post(p, done)} />
    </div>
  );
}

function PhotoPick({ value, onChange, id }: { value?: string | undefined; onChange: (v?: string) => void; id: string }) {
  return <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary"><Camera className="h-4 w-4" />{value ? "Photo added ✓" : "Add photo"}
    <input id={id} type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange(await photoToDataUrl(f)); }} /></label>;
}

function DeliveryActions({ busy, received, onSend }: { busy: boolean; received: boolean; onSend: (k: "received" | "issue", body: string, photo: string | undefined, done: () => void) => void }) {
  const [open, setOpen] = useState(false); const [type, setType] = useState("Missing materials"); const [body, setBody] = useState(""); const [photo, setPhoto] = useState<string>();
  return <div className="mt-3 space-y-2">
    <div className="flex flex-wrap gap-2">{!received && <Button size="sm" disabled={busy} onClick={() => onSend("received", "", undefined, () => {})}><CheckCircle2 />Confirm received</Button>}<Button size="sm" variant="outline" onClick={() => setOpen(!open)}><AlertTriangle />Report a problem</Button></div>
    {open && <div className="space-y-2 rounded-md bg-muted/50 p-2">
      <select aria-label="Problem type" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={type} onChange={(e) => setType(e.target.value)}>{["Missing materials", "Damaged materials", "Incorrect product", "Short shipment", "Delivery delay"].map((t) => <option key={t}>{t}</option>)}</select>
      <Textarea placeholder="What's wrong?" value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="flex items-center justify-between"><PhotoPick id="issue-photo" value={photo} onChange={setPhoto} /><Button size="sm" disabled={busy} onClick={() => onSend("issue", `${type}: ${body}`, photo, () => { setOpen(false); setBody(""); setPhoto(undefined); })}>Send report</Button></div>
    </div>}
  </div>;
}

function RequestMaterials({ busy, job, onSend }: { busy: boolean; job: Job; onSend: (p: { item: string; qty: number; unit: string; body: string; photo?: string | undefined }, done: () => void) => void }) {
  const known = job.orders.flatMap((o) => o.items.map((i) => ({ name: i.name, unit: i.unit })));
  const [item, setItem] = useState(""); const [qty, setQty] = useState(""); const [unit, setUnit] = useState(""); const [body, setBody] = useState(""); const [photo, setPhoto] = useState<string>();
  return <section className="rounded-xl border-2 border-primary/40 bg-card p-4">
    <h3 className="flex items-center gap-2 font-semibold"><PackagePlus className="h-4 w-4 text-primary" /> Request more materials</h3>
    <p className="text-xs text-muted-foreground">Your contractor reviews every request. Nothing is ordered automatically.</p>
    <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_90px_100px]" onSubmit={(e) => { e.preventDefault(); onSend({ item, qty: Number(qty), unit, body, photo }, () => { setItem(""); setQty(""); setBody(""); setPhoto(undefined); }); }}>
      <div><Label htmlFor="req-item">Material</Label><Input id="req-item" list="req-items" required value={item} onChange={(e) => { setItem(e.target.value); const k = known.find((x) => x.name === e.target.value); if (k) setUnit(k.unit); }} placeholder="Pick from order or type new" /><datalist id="req-items">{known.map((k) => <option key={k.name} value={k.name} />)}</datalist></div>
      <div><Label htmlFor="req-qty">Quantity</Label><Input id="req-qty" type="number" min="0.1" step="any" required value={qty} onChange={(e) => setQty(e.target.value)} /></div>
      <div><Label htmlFor="req-unit">Unit</Label><Input id="req-unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="bundle" /></div>
      <div className="sm:col-span-3"><Label htmlFor="req-why">Why is it needed?</Label><Textarea id="req-why" value={body} onChange={(e) => setBody(e.target.value)} /></div>
      <div className="flex items-center justify-between sm:col-span-3"><PhotoPick id="req-photo" value={photo} onChange={setPhoto} /><Button disabled={busy}>Submit request</Button></div>
    </form>
    {!!job.requests.length && <ul className="mt-3 space-y-1 text-sm">{job.requests.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-1"><span>{r.qty} {r.unit} {r.item}</span><span className="flex items-center gap-2"><Badge variant="outline">{requestLabel(r.status)}</Badge>{r.review_note && <span className="text-xs text-muted-foreground">{r.review_note}</span>}</span></li>)}</ul>}
  </section>;
}

function Thread({ job, busy, onSend }: { job: Job; busy: boolean; onSend: (p: { kind: "message" | "progress"; body: string; progress?: number; photo?: string | undefined }, done: () => void) => void }) {
  const [body, setBody] = useState(""); const [photo, setPhoto] = useState<string>(); const [prog, setProg] = useState(String(job.progress));
  return <section className="flex h-fit flex-col rounded-xl border border-border bg-card p-4 lg:sticky lg:top-4">
    <h3 className="flex items-center gap-2 font-semibold"><MessageSquare className="h-4 w-4" /> Messages & progress</h3>
    <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
      {!job.messages.length && <p className="text-sm text-muted-foreground">No messages yet.</p>}
      {job.messages.map((m) => <div key={m.id} className={`rounded-lg p-2 text-sm ${m.sender === "crew" ? "ml-6 bg-primary/10" : "mr-6 bg-muted"}`}><p className="text-xs text-muted-foreground">{m.author} · {new Date(m.created_at).toLocaleString()}{m.kind !== "message" && ` · ${m.kind}`}</p><p className="whitespace-pre-wrap">{m.body}</p>{m.photo && <img src={m.photo} alt="Crew upload" className="mt-1 max-h-48 rounded" />}</div>)}
    </div>
    <Textarea className="mt-3" placeholder="Message your contractor…" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Message" />
    <div className="mt-2 flex items-center justify-between"><PhotoPick id="msg-photo" value={photo} onChange={setPhoto} /><Button size="sm" disabled={busy} onClick={() => onSend({ kind: "message", body, photo }, () => { setBody(""); setPhoto(undefined); })}><Send />Send</Button></div>
    <div className="mt-3 flex items-end gap-2 border-t border-border pt-3"><div className="flex-1"><Label htmlFor="prog">Progress update (%)</Label><Input id="prog" type="number" min="0" max="100" value={prog} onChange={(e) => setProg(e.target.value)} /></div><Button size="sm" variant="outline" disabled={busy} onClick={() => onSend({ kind: "progress", body, progress: Number(prog), photo }, () => { setBody(""); setPhoto(undefined); })}>Post progress</Button></div>
  </section>;
}
