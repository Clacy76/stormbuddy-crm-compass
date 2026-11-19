import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, HardHat, Mail, MessageSquare, Package, Plus, Send, ShieldOff, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useCompany } from "@/lib/company";
import { useCrm } from "@/components/app/CrmContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { sendCrewInvite } from "@/lib/crew.functions";
import { REQUEST_STATUSES, requestLabel, type CrewShare } from "@/lib/crew";
import { usePerms } from "@/lib/dash-role";
import { canManageVendors } from "@/lib/permissions";
import { Restricted } from "@/components/app/P2";

export const Route = createFileRoute("/_authenticated/dashboard/crews")({
  head: () => ({ meta: [
    { title: "Crew Portal & Dispatch — StormBuddy" },
    { name: "description", content: "Invite outside crews to a secure portal with job packages, material orders, messaging and progress updates." },
    { property: "og:title", content: "Crew Portal & Dispatch — StormBuddy" },
    { property: "og:description", content: "Invite outside crews to a secure portal with job packages, material orders, messaging and progress updates." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: CrewsPage,
});

type Crew = Tables<"crews">; type Asg = Tables<"crew_assignments">; type Access = Tables<"crew_access">;
type Msg = Tables<"crew_messages">; type Req = Tables<"crew_material_requests">; type Order = Tables<"material_orders">;
const blankCrew = { name: "", leader: "", email: "", phone: "", trade: "Roofing", service_area: "", crew_size: 4 };

function CrewsPage() {
  const { active, userId } = useCompany();
  const { jobs } = useCrm();
  const canManage = canManageVendors(usePerms());
  const cid = active.companyId;
  const [crews, setCrews] = useState<Crew[]>([]); const [asg, setAsg] = useState<Asg[]>([]); const [access, setAccess] = useState<Access[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]); const [reqs, setReqs] = useState<Req[]>([]); const [orders, setOrders] = useState<Order[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [sel, setSel] = useState(""); const [form, setForm] = useState(blankCrew); const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    if (!canManage) return;
    const [c, a, x, m, r, o] = await Promise.all([
      supabase.from("crews").select("*").eq("company_id", cid).order("name"),
      supabase.from("crew_assignments").select("*").eq("company_id", cid).order("created_at", { ascending: false }),
      supabase.from("crew_access").select("*").eq("company_id", cid).order("created_at", { ascending: false }),
      supabase.from("crew_messages").select("*").eq("company_id", cid).order("created_at"),
      supabase.from("crew_material_requests").select("*").eq("company_id", cid).order("created_at", { ascending: false }),
      supabase.from("material_orders").select("*").eq("company_id", cid).order("created_at", { ascending: false }),
    ]);
    setCrews(c.data ?? []); setAsg(a.data ?? []); setAccess(x.data ?? []); setMsgs(m.data ?? []); setReqs(r.data ?? []); setOrders(o.data ?? []);
    const paths = [...(m.data ?? []).map((v) => v.photo_path), ...(r.data ?? []).map((v) => v.photo_path)].filter((p): p is string => !!p);
    if (paths.length) {
      const { data: s } = await supabase.storage.from("field-photos").createSignedUrls(paths, 3600);
      setPhotos(Object.fromEntries((s ?? []).filter((v) => v.path && v.signedUrl).map((v) => [v.path!, v.signedUrl as string])));
    }
  }, [cid, canManage]);
  useEffect(() => { void load(); }, [load]);

  const crew = crews.find((c) => c.id === sel);
  const addCrew = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabase.from("crews").insert({ ...form, email: form.email.trim().toLowerCase(), company_id: cid, created_by: userId }).select().single();
    if (error) { toast.error(error.code === "23505" ? "A crew with that email already exists" : "Your role can't add crews"); return; }
    toast.success("Crew added"); setForm(blankCrew); setShowAdd(false); await load(); setSel(data.id);
  };
  const pending = reqs.filter((r) => r.status === "submitted" || r.status === "under_review").length;

  if (!canManage) return <Restricted what="crew assignment, portal and approval management (company owner only)" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="flex items-center gap-2 font-display text-xl font-bold"><HardHat className="h-5 w-5 text-primary" />Crew & Vendor Portal</h2><p className="text-sm text-muted-foreground">Company-owner controls for vetted outside crews. Their secure portal shows only their jobs — no StormBuddy seat or dashboard access.</p></div>
        <div className="flex gap-2">{pending > 0 && <Badge variant="destructive">{pending} material request{pending > 1 ? "s" : ""} to review</Badge>}<Button onClick={() => setShowAdd(!showAdd)}><UserPlus />Add crew</Button></div>
      </div>
      {showAdd && <Card><CardContent className="pt-4"><form onSubmit={addCrew} className="grid gap-3 sm:grid-cols-3">
        {([["name", "Crew / company name"], ["leader", "Crew leader"], ["email", "Leader email"], ["phone", "Phone"], ["trade", "Trade specialty"], ["service_area", "Service area"]] as const).map(([k, l]) => <div key={k}><Label htmlFor={`c-${k}`}>{l}</Label><Input id={`c-${k}`} type={k === "email" ? "email" : "text"} required={k === "name" || k === "email"} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></div>)}
        <div><Label htmlFor="c-size">Crew size</Label><Input id="c-size" type="number" min={1} value={form.crew_size} onChange={(e) => setForm({ ...form, crew_size: Number(e.target.value) })} /></div>
        <div className="flex items-end sm:col-span-2"><Button>Save crew</Button></div>
      </form></CardContent></Card>}
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card className="h-fit"><CardHeader><CardTitle className="text-base">Crews & vendors <a href="/dashboard/vendors" className="ml-1 text-xs font-normal text-primary underline">manage</a></CardTitle></CardHeader><CardContent className="space-y-1">
          {!crews.length && <p className="text-sm text-muted-foreground">No crews yet. Add your first outside crew.</p>}
          {crews.filter((c) => c.active).map((c) => { const inv = access.find((a) => a.crew_id === c.id && !a.revoked_at); const n = asg.filter((a) => a.crew_id === c.id).length;
            return <button key={c.id} onClick={() => setSel(c.id)} className={`w-full rounded-md p-2 text-left text-sm ${sel === c.id ? "bg-primary/10" : "hover:bg-muted"}`}><p className="font-semibold">{c.name}</p><p className="text-xs text-muted-foreground">{c.leader || c.email} · {n} job{n === 1 ? "" : "s"} · {inv ? (inv.accepted_at ? "Portal active" : new Date(inv.expires_at) < new Date() ? "Invite expired" : "Invited") : "Not invited"}</p></button>; })}
        </CardContent></Card>
        {crew ? <CrewDetail key={crew.id} crew={crew} cid={cid} userId={userId} jobs={jobs} asg={asg.filter((a) => a.crew_id === crew.id)} access={access.filter((a) => a.crew_id === crew.id)} msgs={msgs} reqs={reqs} orders={orders} photos={photos} reload={load} />
          : <Card><CardContent className="py-16 text-center text-sm text-muted-foreground">Pick a crew to assign jobs, send the portal invite, and see messages, progress and material requests.</CardContent></Card>}
      </div>
    </div>
  );
}

function CrewDetail({ crew, cid, userId, jobs, asg, access, msgs, reqs, orders, photos, reload }: {
  crew: Crew; cid: string; userId: string; jobs: ReturnType<typeof useCrm>["jobs"]; asg: Asg[]; access: Access[]; msgs: Msg[]; reqs: Req[]; orders: Order[]; photos: Record<string, string>; reload: () => Promise<void>;
}) {
  const live = access.find((a) => !a.revoked_at);
  const [link, setLink] = useState(""); const [busy, setBusy] = useState(false);
  const free = jobs.filter((j) => !asg.some((a) => a.job_rec_id === j.id));
  const [jobId, setJobId] = useState(free[0]?.id ?? "");
  const [open, setOpen] = useState(asg[0]?.id ?? "");

  const invite = async () => {
    setBusy(true);
    try { const r = await sendCrewInvite({ data: { crewId: crew.id, origin: window.location.origin } }); setLink(r.link); toast.success(r.emailNote); await reload(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Invite failed"); }
    setBusy(false);
  };
  const revoke = async () => {
    if (!live) return;
    const { error } = await supabase.from("crew_access").update({ revoked_at: new Date().toISOString() }).eq("id", live.id);
    if (error) { toast.error("Your role can't revoke access"); return; } setLink(""); toast.success("Portal access turned off"); reload();
  };
  const assign = async () => {
    const j = jobs.find((x) => x.id === jobId); if (!j) return;
    const { error } = await supabase.from("crew_assignments").insert({ company_id: cid, crew_id: crew.id, job_rec_id: j.id, job_label: `${j.customer} · ${j.type}`, address: j.address, scope: j.type, created_by: userId });
    if (error) { toast.error("Your role can't assign crews"); return; } toast.success(`${crew.name} assigned to ${j.id}`); reload();
  };
  return (
    <div className="space-y-4">
      <Card><CardContent className="space-y-3 pt-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-display text-lg font-bold">{crew.name}</h3><p className="text-sm text-muted-foreground">{crew.leader} · {crew.email}{crew.phone && ` · ${crew.phone}`} · {crew.trade} · {crew.crew_size} people{crew.service_area && ` · ${crew.service_area}`}</p></div>
          <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={invite}><Mail />{live ? "Resend invite" : "Send Crew Portal Invitation"}</Button>{live && <Button size="sm" variant="outline" onClick={revoke}><ShieldOff />Revoke</Button>}</div></div>
        {live && <p className="text-xs text-muted-foreground">Invite to {live.email} · {live.accepted_at ? `opened ${new Date(live.accepted_at).toLocaleDateString()}` : "not opened yet"} · works until {new Date(live.expires_at).toLocaleDateString()}{live.last_used_at && ` · last visit ${new Date(live.last_used_at).toLocaleString()}`}</p>}
        {link && <div className="flex gap-2"><Input readOnly value={link} aria-label="Portal link" /><Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(link); toast.success("Link copied"); }}><Copy />Copy</Button></div>}
        <p className="text-xs text-muted-foreground">The crew must also type the invited email to open the portal. Resending replaces the old link.</p>
        {crew.active && crew.credentials_verified
          ? <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3"><div><Label htmlFor="asg-job">Assign approved crew to job</Label><select id="asg-job" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={jobId} onChange={(e) => setJobId(e.target.value)}>{free.map((j) => <option key={j.id} value={j.id}>{j.id} · {j.customer} · {j.address}</option>)}</select></div><Button size="sm" disabled={!jobId} onClick={assign}><Plus />Assign</Button></div>
          : <p className="border-t border-border pt-3 text-xs text-muted-foreground">This crew is not approved for assignment. Open <a className="text-primary underline" href="/dashboard/vendors">My Vendors</a> to verify its license and insurance and keep it active first.</p>}
      </CardContent></Card>
      {asg.map((a) => <Assignment key={a.id} a={a} open={open === a.id} toggle={() => setOpen(open === a.id ? "" : a.id)} userId={userId} msgs={msgs.filter((m) => m.assignment_id === a.id)} reqs={reqs.filter((r) => r.assignment_id === a.id)} orders={orders.filter((o) => o.job_rec_id === a.job_rec_id)} photos={photos} reload={reload} />)}
    </div>
  );
}

function Assignment({ a, open, toggle, userId, msgs, reqs, orders, photos, reload }: { a: Asg; open: boolean; toggle: () => void; userId: string; msgs: Msg[]; reqs: Req[]; orders: Order[]; photos: Record<string, string>; reload: () => Promise<void> }) {
  const [pkg, setPkg] = useState({ start_date: a.start_date ?? "", end_date: a.end_date ?? "", scope: a.scope, instructions: a.instructions, contact: a.contact });
  const share = (a.share ?? {}) as CrewShare;
  const [reply, setReply] = useState("");
  const savePkg = async (patch: Partial<Asg>) => {
    const { error } = await supabase.from("crew_assignments").update(patch).eq("id", a.id);
    if (error) { toast.error("Your role can't edit this job package"); return; } toast.success("Job package saved"); reload();
  };
  const send = async () => {
    if (!reply.trim()) return;
    const { error } = await supabase.from("crew_messages").insert({ company_id: a.company_id, assignment_id: a.id, sender: "contractor", author: "Office", body: reply, created_by: userId });
    if (error) { toast.error("Your role can't message crews"); return; } setReply(""); reload();
  };
  const setStatus = async (r: Req, status: string, note?: string) => {
    const { error } = await supabase.from("crew_material_requests").update({ status, review_note: note ?? r.review_note, reviewed_by: userId, updated_at: new Date().toISOString() }).eq("id", r.id);
    if (error) { toast.error("Only approvers can change material requests"); return; } reload();
  };
  const toOrder = async (r: Req) => {
    const { data, error } = await supabase.from("material_orders").insert({ company_id: a.company_id, job_rec_id: a.job_rec_id, po: `ADD-${r.id.slice(0, 6).toUpperCase()}`, address: a.address, notes: `Extra materials requested by crew: ${r.reason}`, items: [{ name: r.item, qty: Number(r.qty), unit: r.unit }], created_by: userId }).select().single();
    if (error) { toast.error("Your role can't create orders"); return; }
    await supabase.from("crew_material_requests").update({ order_id: data.id, reviewed_by: userId, updated_at: new Date().toISOString() }).eq("id", r.id);
    toast.success("Draft order created and linked"); reload();
  };
  const markSubmitted = async (o: Order) => {
    const { error } = await supabase.from("material_orders").update({ status: "submitted", updated_at: new Date().toISOString() }).eq("id", o.id);
    if (error) { toast.error("Your role can't change orders"); return; }
    const linked = reqs.filter((r) => r.order_id === o.id && r.status === "approved");
    for (const r of linked) await supabase.from("crew_material_requests").update({ status: "ordered" }).eq("id", r.id);
    reload();
  };
  const open_reqs = reqs.filter((r) => r.status === "submitted" || r.status === "under_review").length;
  const issues = useMemo(() => msgs.filter((m) => m.kind === "issue").length, [msgs]);
  return (
    <Card>
      <button onClick={toggle} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left"><div><p className="font-semibold">{a.job_rec_id} · {a.address}</p><p className="text-xs text-muted-foreground">{a.job_label}</p></div>
        <div className="flex flex-wrap gap-2"><Badge variant="secondary">{a.progress}%</Badge>{open_reqs > 0 && <Badge variant="destructive">{open_reqs} request</Badge>}{issues > 0 && <Badge variant="outline">{issues} delivery issue</Badge>}<Badge variant="outline"><MessageSquare className="h-3 w-3" />{msgs.length}</Badge></div></button>
      {open && <CardContent className="grid gap-4 border-t border-border pt-4 xl:grid-cols-2">
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">Job package shared with crew</h4>
          <div className="grid gap-2 sm:grid-cols-2"><div><Label htmlFor={`s-${a.id}`}>Start</Label><Input id={`s-${a.id}`} type="date" value={pkg.start_date} onChange={(e) => setPkg({ ...pkg, start_date: e.target.value })} /></div><div><Label htmlFor={`e-${a.id}`}>Expected completion</Label><Input id={`e-${a.id}`} type="date" value={pkg.end_date} onChange={(e) => setPkg({ ...pkg, end_date: e.target.value })} /></div></div>
          <div><Label htmlFor={`sc-${a.id}`}>Scope of work / work order</Label><Textarea id={`sc-${a.id}`} value={pkg.scope} onChange={(e) => setPkg({ ...pkg, scope: e.target.value })} /></div>
          <div><Label htmlFor={`in-${a.id}`}>Special instructions</Label><Textarea id={`in-${a.id}`} value={pkg.instructions} onChange={(e) => setPkg({ ...pkg, instructions: e.target.value })} /></div>
          <div><Label htmlFor={`ct-${a.id}`}>Contractor contact</Label><Input id={`ct-${a.id}`} value={pkg.contact} onChange={(e) => setPkg({ ...pkg, contact: e.target.value })} placeholder="Name · phone" /></div>
          <div className="flex flex-wrap gap-3 text-sm">{([["instructions", "Instructions"], ["contact", "Contact"], ["materials", "Material order"], ["supplier", "Supplier name"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-1"><input type="checkbox" checked={k === "supplier" ? !!share[k] : share[k] !== false} onChange={(e) => savePkg({ share: { ...share, [k]: e.target.checked } })} />Share {l}</label>)}</div>
          <Button size="sm" onClick={() => savePkg({ ...pkg, start_date: pkg.start_date || null, end_date: pkg.end_date || null })}>Save package</Button>
          <h4 className="flex items-center gap-2 pt-2 text-sm font-semibold"><Package className="h-4 w-4" />Material orders for {a.job_rec_id}</h4>
          {!orders.length && <p className="text-xs text-muted-foreground">No saved order for this job. Save one from Material Order — it shows here and in the crew portal (prices are never shown to crews).</p>}
          {orders.map((o) => <div key={o.id} className="rounded-md border border-border p-2 text-sm"><div className="flex flex-wrap items-center gap-2"><b>{o.po}</b><Badge variant={o.status === "draft" ? "outline" : "default"}>{o.status === "draft" ? "Draft list" : o.status}</Badge>{o.crew_received_at && <Badge variant="secondary">Crew confirmed received</Badge>}{o.status === "draft" && <Button size="sm" variant="ghost" onClick={() => markSubmitted(o)}>Mark ordered from supplier</Button>}</div><p className="text-xs text-muted-foreground">{((o.items ?? []) as { name: string; qty: number; unit: string }[]).map((i) => `${i.qty} ${i.unit} ${i.name}`).join(", ")}</p></div>)}
          <h4 className="pt-2 text-sm font-semibold">Extra material requests</h4>
          {!reqs.length && <p className="text-xs text-muted-foreground">None.</p>}
          {reqs.map((r) => <div key={r.id} className="space-y-1 rounded-md border border-border p-2 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span><b>{r.qty} {r.unit} {r.item}</b>{r.reason && ` — ${r.reason}`}</span>
            <select aria-label="Request status" className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={r.status} onChange={(e) => setStatus(r, e.target.value)}>{REQUEST_STATUSES.map((s) => <option key={s} value={s}>{requestLabel(s)}</option>)}</select></div>
            {r.photo_path && photos[r.photo_path] && <img src={photos[r.photo_path]} alt="Request photo" className="max-h-32 rounded" />}
            {r.status === "approved" && !r.order_id && <Button size="sm" variant="outline" onClick={() => toOrder(r)}>Create linked order draft</Button>}
            {r.order_id && <p className="text-xs text-muted-foreground">Linked to order {orders.find((o) => o.id === r.order_id)?.po ?? ""}</p>}</div>)}
        </div>
        <div className="flex flex-col">
          <h4 className="text-sm font-semibold">Crew conversation</h4>
          <div className="mt-2 max-h-[28rem] space-y-2 overflow-y-auto">{!msgs.length && <p className="text-xs text-muted-foreground">No messages yet.</p>}
            {msgs.map((m) => <div key={m.id} className={`rounded-lg p-2 text-sm ${m.sender === "contractor" ? "ml-6 bg-primary/10" : "mr-6 bg-muted"}`}><p className="text-xs text-muted-foreground">{m.author} · {new Date(m.created_at).toLocaleString()}{m.kind !== "message" && ` · ${m.kind}`}</p><p className="whitespace-pre-wrap">{m.body}</p>{m.photo_path && photos[m.photo_path] && <img src={photos[m.photo_path]} alt="Crew photo" className="mt-1 max-h-48 rounded" />}</div>)}</div>
          <Textarea className="mt-3" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply to the crew…" aria-label="Reply" />
          <Button size="sm" className="mt-2 self-end" onClick={send}><Send />Send reply</Button>
        </div>
      </CardContent>}
    </Card>
  );
}
