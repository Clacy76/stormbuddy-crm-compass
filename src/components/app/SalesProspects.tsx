import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Building2, CalendarDays, FileUp, Globe, Mail, MailX, Pencil, Phone, Plus, Search, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useCrm } from "@/components/app/CrmContext";
import { MetricRow } from "@/components/app/CrmUi";
import { LeadCsvImport } from "@/components/app/LeadCsvImport";
import { LeadIdentityActions } from "@/components/app/LeadIdentityActions";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";
import { useMembers } from "@/lib/members";
import { addPersonalLeadReminder } from "@/lib/screenshot-lead.functions";
import { searchBusinessPlaces, type BusinessPlace } from "@/lib/sales-places.functions";
import {
  EMAIL_OUTCOMES, EMAIL_STATUSES, EMAIL_STATUS_LABEL, PROSPECT_CATEGORIES, PROSPECT_SOURCES, SALES_STAGES, SALES_STAGE_TONE,
  canEmailProspect, filterProspects, prospectLocation, prospectRecord, recordEmailOutcome, salesStageOf, statusForSalesStage,
  type EmailOutcome, type EmailStatus, type Prospect, type ProspectInput, type SalesStage,
} from "@/lib/sales-prospects";

const today = () => new Date().toISOString().slice(0, 10);
const fieldCls = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

function ProspectForm({ open, onOpenChange, initial, title, onSave }: { open: boolean; onOpenChange: (v: boolean) => void; initial: ProspectInput; title: string; onSave: (input: ProspectInput) => Promise<boolean> }) {
  const [draft, setDraft] = useState<ProspectInput>(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setDraft(initial); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: Partial<ProspectInput>) => setDraft((d) => ({ ...d, ...patch }));
  const text = (id: keyof ProspectInput, label: string, props: { type?: string; required?: boolean; placeholder?: string } = {}) => (
    <div><Label htmlFor={`pf-${id}`}>{label}</Label><Input id={`pf-${id}`} value={(draft[id] as string | undefined) ?? ""} onChange={(e) => set({ [id]: e.target.value })} disabled={busy} {...props} /></div>
  );
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>A business prospect. Only the company name is required; no street address, map lookup or homeowner details are used.</DialogDescription></DialogHeader>
        <form id="prospect-form" className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); if (!draft.company.trim()) return; setBusy(true); const ok = await onSave(draft); setBusy(false); if (ok) onOpenChange(false); }}>
          {text("company", "Company name", { required: true, placeholder: "Business or organization" })}
          <div className="grid gap-3 sm:grid-cols-2">{text("contactName", "Contact name")}{text("contactTitle", "Title")}</div>
          <div className="grid gap-3 sm:grid-cols-2">{text("email", "Business email", { type: "email" })}{text("phone", "Business phone", { type: "tel" })}</div>
          {text("website", "Website", { placeholder: "example.com" })}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_6rem_7rem]">{text("city", "City")}{text("state", "State")}{text("zip", "ZIP")}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label htmlFor="pf-category">Company category</Label><select id="pf-category" className={fieldCls} value={draft.category ?? ""} onChange={(e) => set({ category: e.target.value })} disabled={busy}><option value="">Not set</option>{PROSPECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div><Label htmlFor="pf-source">Source</Label><Input id="pf-source" list="pf-sources" value={draft.source ?? ""} onChange={(e) => set({ source: e.target.value })} disabled={busy} /><datalist id="pf-sources">{PROSPECT_SOURCES.map((s) => <option key={s} value={s} />)}</datalist></div>
          </div>
          {text("campaign", "Campaign tag (optional)")}
        </form>
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" form="prospect-form" disabled={busy || !draft.company.trim()}>{busy ? "Saving…" : "Save prospect"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One explicit public business search per press; each result is saved only when the user chooses it. */
function BusinessSearch({ open, onOpenChange, saved, onSave }: { open: boolean; onOpenChange: (v: boolean) => void; saved: Prospect[]; onSave: (place: BusinessPlace, category: string) => Promise<boolean> }) {
  const { active } = useCompany();
  const search = useServerFn(searchBusinessPlaces);
  const [query, setQuery] = useState("roofing contractor");
  const [area, setArea] = useState("");
  const [category, setCategory] = useState<string>(PROSPECT_CATEGORIES[0]);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ configured: boolean; results: BusinessPlace[]; error?: string } | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const run = async () => {
    setBusy(true);
    try { setState(await search({ data: { companyId: active.companyId, query, area } })); }
    catch (e) { setState({ configured: true, results: [], error: e instanceof Error ? e.message : "The search could not be run" }); }
    setBusy(false);
  };
  const known = (p: BusinessPlace) => added.includes(p.placeId) || saved.some((s) => s.placeId === p.placeId);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>Find businesses</DialogTitle><DialogDescription>Public business listings from Google Places. Each press of Search runs one lookup of up to 20 listings through Storm Buddy's Google Maps connection, which is usage-metered. Listings show a public phone and website only, never a named contact or email, and nothing is saved or contacted until you choose Save.</DialogDescription></DialogHeader>
        <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); void run(); }}>
          <div><Label htmlFor="bs-q">Business name or type</Label><Input id="bs-q" value={query} onChange={(e) => setQuery(e.target.value)} required minLength={2} maxLength={80} /></div>
          <div><Label htmlFor="bs-a">City, state or ZIP</Label><Input id="bs-a" value={area} onChange={(e) => setArea(e.target.value)} required minLength={2} maxLength={80} placeholder="Dallas, TX" /></div>
          <Button type="submit" disabled={busy}><Search />{busy ? "Searching…" : "Search"}</Button>
        </form>
        <div className="max-w-xs"><Label htmlFor="bs-c">Save results as</Label><select id="bs-c" className={fieldCls} value={category} onChange={(e) => setCategory(e.target.value)}>{PROSPECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
        {state && !state.configured && <p role="status" className="rounded-md border border-border bg-muted p-3 text-sm">Public business search is not set up for this workspace. Use saved prospects, Add prospect or Import list instead.</p>}
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        {state?.configured && !state.error && !state.results.length && <p className="text-sm text-muted-foreground">No listings found for that search.</p>}
        {!!state?.results.length && <ul className="space-y-2">{state.results.map((p) => (
          <li key={p.placeId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border p-2 text-sm">
            <div className="min-w-0"><p className="truncate font-semibold">{p.name}{p.status && p.status !== "OPERATIONAL" ? <Badge className="ml-2" variant="warning">{p.status.replaceAll("_", " ").toLowerCase()}</Badge> : null}</p><p className="truncate text-xs text-muted-foreground">{[p.type, p.address, p.phone, p.website.replace(/^https?:\/\//, "")].filter(Boolean).join(" · ")}</p></div>
            <Button size="sm" variant="outline" disabled={known(p)} onClick={async () => { if (await onSave(p, category)) setAdded((a) => [...a, p.placeId]); }}>{known(p) ? "Saved" : "Save"}</Button>
          </li>))}</ul>}
        {!!state?.results.length && <p className="text-xs text-muted-foreground">Source: Google Places public listings, shown as returned. Confirm details with the business before relying on them.</p>}
      </DialogContent>
    </Dialog>
  );
}

/** The leads screen for the internal sales workspace: same records, team, assignment and importer, relabeled for business prospects. */
export function ProspectList() {
  const { leads, setLeads, meta, assign, saveRecord, adoptLead } = useCrm();
  const { displayName } = useCompany();
  const perms = usePerms();
  const { members } = useMembers();
  const navigate = useNavigate();
  const rows = leads as Prospect[];
  const canCreate = perms("leads", "create") !== "none";
  const canReassign = perms("leads", "edit") === "team" || perms("leads", "edit") === "company";
  const [f, setF] = useState({ q: "", area: "", category: "all", stage: "all", email: "all", campaign: "" });
  const [addOpen, setAddOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const view = useMemo(() => filterProspects(rows, f).sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : a.name.localeCompare(b.name))), [rows, f]);
  const add = async (input: ProspectInput, id = `P-${Date.now()}`) => {
    const record = prospectRecord(input, { id, rep: displayName || "You", today: today() });
    if (!(await saveRecord("leads", record.id, record))) return false;
    adoptLead(record); toast.success(`${record.name} saved`); return true;
  };
  const setStage = (id: string, stage: SalesStage) => setLeads((p) => p.map((x) => (x.id === id ? { ...x, salesStage: stage, status: statusForSalesStage(stage) } : x)));
  const count = (s: SalesStage) => rows.filter((r) => salesStageOf(r) === s).length;
  return (
    <div className="space-y-4">
      <div><h1 className="font-display text-xl font-bold">Business Prospects</h1><p className="text-sm text-muted-foreground">Storm Buddy's internal sales workspace. These are companies, not homeowners: no property lookup, storm monitoring, homeowner invitations, jobs or proposals are started from here.</p></div>
      <MetricRow items={[{ label: "Total prospects", value: rows.length, icon: Users }, { label: "New", value: count("New"), icon: Plus }, { label: "Demo or trial", value: count("Demo") + count("Trial"), icon: Building2 }, { label: "Won", value: count("Won"), icon: Trophy }]} />
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" aria-label="Search company or contact" placeholder="Search company, contact, rep…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
        <Input className="w-40" aria-label="Filter by area" placeholder="City, state or ZIP" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
        <Select value={f.category} onValueChange={(v) => setF({ ...f, category: v })}><SelectTrigger className="w-48" aria-label="Category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{PROSPECT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}<SelectItem value="Not set">Not set</SelectItem></SelectContent></Select>
        <Select value={f.stage} onValueChange={(v) => setF({ ...f, stage: v })}><SelectTrigger className="w-36" aria-label="Stage"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All stages</SelectItem>{SALES_STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
        <Select value={f.email} onValueChange={(v) => setF({ ...f, email: v })}><SelectTrigger className="w-40" aria-label="Email status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Any email status</SelectItem>{EMAIL_STATUSES.map((s) => <SelectItem key={s} value={s}>{EMAIL_STATUS_LABEL[s]}</SelectItem>)}</SelectContent></Select>
        <Input className="w-36" aria-label="Filter by campaign tag" placeholder="Campaign tag" value={f.campaign} onChange={(e) => setF({ ...f, campaign: e.target.value })} />
      </div>
      {canCreate && <div className="flex flex-wrap gap-2">
        <Button onClick={() => setAddOpen(true)}><Plus />Add prospect</Button>
        <Button variant="outline" onClick={() => setCsvOpen(true)}><FileUp />Import list</Button>
        <Button variant="outline" onClick={() => setFindOpen(true)}><Globe />Find businesses</Button>
      </div>}
      <Card className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>Company</TableHead><TableHead>Contact</TableHead><TableHead>Location</TableHead><TableHead>Category</TableHead><TableHead>Source</TableHead><TableHead>Stage</TableHead><TableHead>Email</TableHead><TableHead>Rep</TableHead><TableHead>Added</TableHead></TableRow></TableHeader>
          <TableBody>
            {view.map((r) => { const stage = salesStageOf(r); return (
              <TableRow key={r.id} className="cursor-pointer" onClick={() => navigate({ to: "/dashboard/leads/$leadId", params: { leadId: r.id } })}>
                <TableCell className="font-medium"><Link to="/dashboard/leads/$leadId" params={{ leadId: r.id }} className="text-primary hover:underline" onClick={(e) => e.stopPropagation()}>{r.name}</Link>{r.website ? <p className="text-xs text-muted-foreground">{r.website}</p> : null}</TableCell>
                <TableCell className="text-sm">{r.contactName || <span className="text-muted-foreground">—</span>}{r.contactTitle ? <p className="text-xs text-muted-foreground">{r.contactTitle}</p> : null}</TableCell>
                <TableCell className="text-sm">{prospectLocation(r) || <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="text-sm">{r.companyCategory ?? <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="text-sm">{r.source}{r.campaign ? <p className="text-xs text-muted-foreground">{r.campaign}</p> : null}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Select value={stage} onValueChange={(v) => setStage(r.id, v as SalesStage)}>
                    <SelectTrigger className="h-7 w-32 border-0 p-0 shadow-none" aria-label={`Stage for ${r.name}`}><Badge variant={SALES_STAGE_TONE[stage]}>{stage}</Badge></SelectTrigger>
                    <SelectContent>{SALES_STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-sm">{r.emailStatus && r.emailStatus !== "ok" ? <Badge variant="danger">{EMAIL_STATUS_LABEL[r.emailStatus]}</Badge> : r.email ? "OK" : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="text-sm" onClick={(e) => e.stopPropagation()}>{canReassign ? (
                  <select aria-label={`Assign ${r.name}`} className="rounded border border-input bg-background px-1 py-0.5 text-xs" value={meta[`leads:${r.id}`]?.owner_id ?? ""} onChange={async (e) => {
                    const m = members.find((x) => x.user_id === e.target.value);
                    if (await assign("leads", r.id, { owner_id: e.target.value })) { setLeads((p) => p.map((x) => (x.id === r.id ? { ...x, rep: m?.name ?? x.rep } : x))); toast.success(`Assigned to ${m?.name}`); }
                  }}><option value="" disabled>{r.rep}</option>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select>) : r.rep}</TableCell>
                <TableCell className="text-sm">{r.created}</TableCell>
              </TableRow>); })}
            {!view.length && <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">{rows.length ? "No prospects match." : "No prospects yet. Add one, import a list or find businesses."}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
      <p className="text-xs text-muted-foreground">Prospects are saved to the internal sales workspace only. Filters search saved prospects; they do not run a lookup.</p>
      <ProspectForm open={addOpen} onOpenChange={setAddOpen} title="Add prospect" initial={{ company: "", source: "Referral" }} onSave={(input) => add(input)} />
      <LeadCsvImport open={csvOpen} onOpenChange={setCsvOpen} mode="business" />
      <BusinessSearch open={findOpen} onOpenChange={setFindOpen} saved={rows} onSave={(p, category) => add({ company: p.name, phone: p.phone, website: p.website, city: p.city, state: p.state, zip: p.zip, country: p.country, category, source: "Public search", placeId: p.placeId }, `P-G-${p.placeId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60)}`)} />
    </div>
  );
}

/** One prospect: contact, stage, rep, email outcomes, notes, follow-up reminders and the shared calendar. */
export function ProspectDetail({ leadId }: { leadId: string }) {
  const { leads, setLeads, loaded, saveRecord, deleteLead, adoptLead } = useCrm();
  const { active } = useCompany();
  const perms = usePerms();
  const navigate = useNavigate();
  const addReminder = useServerFn(addPersonalLeadReminder);
  const p = (leads as Prospect[]).find((l) => l.id === leadId);
  const canEdit = perms("leads", "edit") !== "none";
  const [editOpen, setEditOpen] = useState(false);
  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState<EmailOutcome>("Sent");
  const [detail, setDetail] = useState("");
  const [due, setDue] = useState("");
  const [dueNote, setDueNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [reminders, setReminders] = useState<{ id: string; due_date: string; note: string }[]>([]);
  const loadReminders = async () => {
    const { data } = await supabase.from("personal_lead_reminders").select("id, due_date, note").eq("company_id", active.companyId).eq("lead_rec_id", leadId).eq("status", "open").order("due_date");
    setReminders(data ?? []);
  };
  useEffect(() => { void loadReminders(); }, [active.companyId, leadId]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = <Link to="/dashboard/leads" className="inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" />Back to prospects</Link>;
  if (!p) return <div className="space-y-3">{back}<p className="text-sm text-muted-foreground">{loaded ? "This prospect wasn't found, or you don't have access to it." : "Loading…"}</p></div>;
  const update = (next: Prospect) => setLeads((rows) => rows.map((x) => (x.id === p.id ? next : x)));
  const stage = salesStageOf(p);
  const log = [...(p.noteLog ?? (p.notes ? [{ at: "", text: p.notes }] : []))].reverse();
  const location = prospectLocation(p);
  const row = (label: string, value: React.ReactNode) => <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words">{value || "—"}</dd></div>;
  return (
    <div className="space-y-4">
      {back}
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0"><h1 className="truncate font-display text-xl font-bold">{p.name}</h1><p className="text-sm text-muted-foreground">{[p.companyCategory, location].filter(Boolean).join(" · ") || "Business prospect"}</p></div>
          <Badge variant={SALES_STAGE_TONE[stage]}>{stage}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && <Select value={stage} onValueChange={(v) => update({ ...p, salesStage: v as SalesStage, status: statusForSalesStage(v as SalesStage) })}><SelectTrigger className="h-9 w-40" aria-label="Stage"><SelectValue /></SelectTrigger><SelectContent>{SALES_STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>}
          {p.phone ? <Button asChild size="sm" variant="outline"><a href={`tel:${p.phone}`}><Phone />Call</a></Button> : null}
          {canEmailProspect(p) ? <Button asChild size="sm" variant="outline"><a href={`mailto:${p.email}`}><Mail />Email</a></Button> : p.email ? <Badge variant="danger"><MailX className="mr-1 h-3 w-3" />{EMAIL_STATUS_LABEL[p.emailStatus ?? "ok"]} — do not email</Badge> : null}
          {canEdit && <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}><Pencil />Edit prospect</Button>}
          <LeadIdentityActions name={p.name} address={location || "No location saved"} canEdit={false} canDelete={perms("leads", "delete") !== "none"} onSaveContact={async () => false} onDelete={async () => { const ok = await deleteLead(p.id); if (ok) { toast.success("Prospect deleted"); await navigate({ to: "/dashboard/leads" }); } return ok; }} />
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 text-sm"><h2 className="mb-2 font-semibold">Company & contact</h2>
          <dl className="space-y-1.5">
            {row("Contact", [p.contactName, p.contactTitle].filter(Boolean).join(" · "))}
            {row("Email", p.email)}{row("Phone", p.phone)}
            {row("Website", p.website ? <a className="text-primary underline" href={`https://${p.website}`} target="_blank" rel="noopener noreferrer">{p.website}</a> : "")}
            {row("Location", location)}{row("Category", p.companyCategory)}{row("Source", [p.source, p.externalId ? `ID ${p.externalId}` : ""].filter(Boolean).join(" · "))}
            {row("Campaign", p.campaign)}{row("Assigned rep", p.rep)}{row("Added", p.created)}
          </dl>
        </Card>
        <Card className="space-y-3 p-4 text-sm"><h2 className="font-semibold">Email outcomes</h2>
          <p className="text-xs text-muted-foreground">Record what actually happened after you emailed this prospect yourself. Nothing is sent from here. Bounced and opted-out prospects lose the Email button and can be filtered on the list.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div><Label htmlFor="po-status">Email status</Label><select id="po-status" className={fieldCls} disabled={!canEdit} value={p.emailStatus ?? "ok"} onChange={(e) => update({ ...p, emailStatus: e.target.value as EmailStatus })}>{EMAIL_STATUSES.map((s) => <option key={s} value={s}>{EMAIL_STATUS_LABEL[s]}</option>)}</select></div>
            <div><Label htmlFor="po-outcome">Outcome to record</Label><select id="po-outcome" className={fieldCls} disabled={!canEdit} value={outcome} onChange={(e) => setOutcome(e.target.value as EmailOutcome)}>{EMAIL_OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}</select></div>
          </div>
          <Input aria-label="Outcome detail" placeholder="Detail (optional)" value={detail} disabled={!canEdit} onChange={(e) => setDetail(e.target.value)} maxLength={300} />
          {canEdit && <Button size="sm" onClick={() => { update(recordEmailOutcome(p, outcome, detail, new Date().toISOString())); setDetail(""); toast.success("Outcome recorded"); }}>Record outcome</Button>}
        </Card>
        <Card className="space-y-2 p-4 text-sm"><h2 className="font-semibold">Notes & activity</h2>
          {log.length ? <ul className="max-h-64 space-y-2 overflow-y-auto">{log.map((n, i) => <li key={i} className="rounded-md border bg-muted/40 p-2"><p className="text-xs text-muted-foreground">{n.at ? new Date(n.at).toLocaleString() : "Earlier note"}</p><p className="whitespace-pre-wrap">{n.text}</p></li>)}</ul> : <p className="text-muted-foreground">No notes yet.</p>}
          <Textarea aria-label="New note" rows={3} disabled={!canEdit} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Call summary, objections, next step…" />
          {canEdit && <Button size="sm" disabled={!note.trim()} onClick={() => { update({ ...p, noteLog: [...(p.noteLog ?? (p.notes ? [{ at: "", text: p.notes }] : [])), { at: new Date().toISOString(), text: note.trim() }] }); setNote(""); toast.success("Note saved"); }}>Save note</Button>}
        </Card>
        <Card className="space-y-2 p-4 text-sm"><h2 className="font-semibold">Follow-up</h2>
          {reminders.length ? <ul className="space-y-1">{reminders.map((r) => <li key={r.id} className="rounded-md border bg-muted/40 px-2 py-1"><b>{r.due_date}</b> · {r.note}</li>)}</ul> : <p className="text-muted-foreground">No open reminders of yours for this prospect.</p>}
          {canEdit && <form className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto]" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true);
            try { await addReminder({ data: { companyId: active.companyId, leadId: p.id, dueDate: due, note: dueNote.trim() || "Follow up" } }); setDue(""); setDueNote(""); toast.success("Reminder saved"); await loadReminders(); if (stage === "New" || stage === "Contacted") { const next = { ...p, salesStage: "Follow-up" as SalesStage, status: statusForSalesStage("Follow-up") }; if (await saveRecord("leads", p.id, next)) adoptLead(next); } }
            catch (err) { toast.error(err instanceof Error ? err.message : "The reminder could not be saved"); }
            setBusy(false);
          }}>
            <Input aria-label="Follow-up date" type="date" required min={today()} value={due} onChange={(e) => setDue(e.target.value)} />
            <Input aria-label="Follow-up note" placeholder="What to do" value={dueNote} onChange={(e) => setDueNote(e.target.value)} maxLength={500} />
            <Button type="submit" size="sm" disabled={busy || !due}>Add reminder</Button>
          </form>}
          <Link to="/dashboard/calendar" search={{ new: true, lead: p.id, category: "Consultation" }} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><CalendarDays className="h-3.5 w-3.5" />Schedule a demo or call on the calendar</Link>
        </Card>
      </div>
      <ProspectForm open={editOpen} onOpenChange={setEditOpen} title="Edit prospect" initial={{ company: p.name, contactName: p.contactName ?? "", contactTitle: p.contactTitle ?? "", email: p.email ?? "", phone: p.phone ?? "", website: p.website ?? "", city: p.city ?? "", state: p.state ?? "", zip: p.zip ?? "", country: p.country ?? "", category: p.companyCategory ?? "", source: p.source, campaign: p.campaign ?? "" }} onSave={async (input) => {
        const base = prospectRecord({ ...input, stage, ...(p.externalId ? { externalId: p.externalId } : {}), ...(p.placeId ? { placeId: p.placeId } : {}) }, { id: p.id, rep: p.rep, today: p.created });
        const next: Prospect = { ...base, ...(p.noteLog ? { noteLog: p.noteLog } : {}), ...(p.notes ? { notes: p.notes } : {}), ...(p.emailStatus ? { emailStatus: p.emailStatus } : {}), ...(p.importSource ? { importSource: p.importSource } : {}), ...(p.importBatch ? { importBatch: p.importBatch } : {}) };
        if (!(await saveRecord("leads", p.id, next))) return false;
        adoptLead(next); toast.success("Prospect saved"); return true;
      }} />
    </div>
  );
}
