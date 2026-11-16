import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, Inbox, Mail, MessageSquare, Phone, Plus, Search, Siren, Smartphone, StickyNote, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSupport } from "@/components/app/SupportContext";
import { AskStormBuddy } from "@/components/app/AskStormBuddy";
import { simulateAnswer } from "@/lib/assistant";
import { agents, kb, type Priority, type Ticket, type TicketStatus } from "@/lib/demo-data";
import { useCompany } from "@/lib/company";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { SupportInbox } from "@/components/app/SupportInbox";
import { createSupportTicket, getSupportInbox, replySupportTicket } from "@/lib/support.functions";

export const Route = createFileRoute("/_authenticated/dashboard/support")({
  head: () => ({ meta: [
    { title: "Customer Support — StormBuddy" },
    { name: "description", content: "Real company support requests and Super Admin replies, with simulated tickets only in isolated partner sandboxes." },
    { property: "og:title", content: "Customer Support — StormBuddy" },
    { property: "og:description", content: "Real company support requests and Super Admin replies, with simulated tickets only in isolated partner sandboxes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Support,
});

const priorities: Priority[] = ["Urgent", "High", "Normal", "Low"];
const statuses: TicketStatus[] = ["Open", "Pending", "Resolved"];
const pTone = { Urgent: "danger", High: "warning", Normal: "info", Low: "secondary" } as const;
const sTone = { Open: "info", Pending: "warning", Resolved: "success" } as const;
const chIcon = { Email: Mail, Chat: MessageSquare, Phone: Phone, "In-app": Smartphone };

function Support() {
  const { active } = useCompany();
  if (!active.isSandbox) return <LiveSupport />;
  return <SupportSandbox />;
}

function LiveSupport() {
  const { active } = useCompany();
  const queryClient = useQueryClient();
  const inbox = useQuery({ queryKey: ["company-support", active.companyId], queryFn: () => getSupportInbox({ data: { companyId: active.companyId } }) });
  const create = useServerFn(createSupportTicket);
  const reply = useServerFn(replySupportTicket);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["company-support", active.companyId] });
  return <div className="space-y-4"><div><h1 className="font-display text-2xl font-bold">StormBuddy support</h1><p className="text-sm text-muted-foreground">Create a saved request and follow replies from authorized support staff. No email is sent.</p></div>
    {inbox.isPending ? <p className="text-sm text-muted-foreground">Loading support requests…</p> : inbox.isError ? <div role="alert" className="rounded-lg border border-destructive/30 bg-card p-5"><p className="text-sm text-destructive">{inbox.error instanceof Error ? inbox.error.message : "Support could not be loaded"}</p><Button className="mt-3" variant="outline" onClick={() => void inbox.refetch()}>Try again</Button></div> : inbox.data && <SupportInbox tickets={inbox.data.tickets} messages={inbox.data.messages} userId={inbox.data.userId} staff={inbox.data.staff} onCreate={async (values) => { await create({ data: { companyId: active.companyId, ...values } }); await refresh(); }} onReply={async (ticketId, values) => { await reply({ data: { ticketId, ...values } }); await refresh(); }} />}
  </div>;
}

function SupportSandbox() {
  const { tickets, setTickets, addTicket } = useSupport();
  const [pf, setPf] = useState<"all" | Priority>("all");
  const [sf, setSf] = useState<"all" | TicketStatus>("all");
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState<string | null>(tickets[0]?.id ?? null);
  const [mobileThread, setMobileThread] = useState(false);
  const [intake, setIntake] = useState(false);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [kbq, setKbq] = useState("");

  const list = useMemo(() => tickets.filter((t) => (pf === "all" || t.priority === pf) && (sf === "all" || t.status === sf) && `${t.subject} ${t.customer} ${t.company} ${t.id}`.toLowerCase().includes(q.toLowerCase())), [tickets, pf, sf, q]);
  const sel = tickets.find((t) => t.id === selId) ?? null;
  const update = (id: string, patch: Partial<Ticket>) => setTickets((p) => p.map((t) => (t.id === id ? { ...t, ...patch, updated: "just now" } : t)));
  const counts = { open: tickets.filter((t) => t.status === "Open").length, urgent: tickets.filter((t) => t.priority === "Urgent" && t.status !== "Resolved").length, unassigned: tickets.filter((t) => t.assignee === "Unassigned").length };

  const send = () => {
    if (!sel || !reply.trim()) return;
    update(sel.id, { messages: [...sel.messages, { from: internal ? "note" : "agent", author: "You", text: reply, time: "now" }], status: internal ? sel.status : "Pending" });
    setReply("");
    toast.success(internal ? "Internal note added" : "Reply added to thread", { description: internal ? undefined : "Demo only — no email or message was sent." });
  };
  const escalate = (t: Ticket) => {
    update(t.id, { priority: "Urgent", assignee: "Nina (Support Lead)", status: "Open", messages: [...t.messages, { from: "note", author: "System", text: "Escalated to a human support lead (demo).", time: "now" }] });
    toast.warning(`${t.id} escalated to Nina (Support Lead)`, { description: "Simulated — no real person is notified." });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Open tickets", counts.open, Inbox], ["Urgent", counts.urgent, Siren], ["Unassigned", counts.unassigned, StickyNote], ["Median first reply", "14m", MessageSquare]].map(([l, v, I]) => {
          const Icon = I as typeof Inbox;
          return <Card key={l as string}><CardContent className="flex items-center gap-3 p-4"><Icon className="h-5 w-5 text-ink-primary" /><div><p className="text-xs text-muted-foreground">{l as string}</p><p className="font-display text-xl font-bold text-ink">{v as string}</p></div></CardContent></Card>;
        })}
      </div>

      <Tabs defaultValue="inbox">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList><TabsTrigger value="inbox">Inbox</TabsTrigger><TabsTrigger value="ask">Ask StormBuddy</TabsTrigger><TabsTrigger value="kb">Knowledge base</TabsTrigger></TabsList>
          <Button variant="hero" onClick={() => setIntake(true)}><Plus /> New ticket</Button>
        </div>

        <TabsContent value="inbox" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
            {/* list */}
            <Card className={`${mobileThread ? "hidden lg:block" : ""}`}>
              <div className="space-y-2 border-b border-border p-3">
                <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search tickets" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <div className="flex flex-wrap gap-1">
                  {(["all", ...priorities] as const).map((p) => <button key={p} onClick={() => setPf(p)} className={`rounded-full px-2.5 py-1 text-xs ${pf === p ? "bg-navy text-navy-foreground" : "bg-muted text-muted-foreground"}`}>{p === "all" ? "All priorities" : p}</button>)}
                </div>
                <Select value={sf} onValueChange={(v) => setSf(v as typeof sf)}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{statuses.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
              </div>
              <ul className="max-h-[560px] divide-y divide-border overflow-y-auto">
                {list.map((t) => { const I = chIcon[t.channel]; return (
                  <li key={t.id}>
                    <button onClick={() => { setSelId(t.id); setMobileThread(true); }} className={`w-full p-3 text-left transition-colors hover:bg-muted ${selId === t.id ? "border-l-4 border-primary bg-primary/5" : "border-l-4 border-transparent"}`}>
                      <div className="flex items-center justify-between text-xs text-muted-foreground"><span className="flex items-center gap-1"><I className="h-3 w-3" />{t.id} · {t.company}</span><span>{t.updated}</span></div>
                      <p className="mt-1 truncate text-sm font-semibold">{t.subject}</p>
                      <div className="mt-1.5 flex gap-1"><Badge variant={pTone[t.priority]}>{t.priority}</Badge><Badge variant={sTone[t.status]}>{t.status}</Badge><span className="ml-auto truncate text-xs text-muted-foreground">{t.assignee}</span></div>
                    </button>
                  </li>
                ); })}
                {!list.length && <li className="p-6 text-center text-sm text-muted-foreground">No tickets match these filters.</li>}
              </ul>
            </Card>

            {/* thread */}
            <Card className={`${mobileThread ? "" : "hidden lg:block"}`}>
              {!sel ? <CardContent className="p-10 text-center text-muted-foreground">Select a ticket</CardContent> : (
                <div className="flex h-full flex-col">
                  <div className="space-y-3 border-b border-border p-4">
                    <button className="flex items-center gap-1 text-sm text-ink-primary lg:hidden" onClick={() => setMobileThread(false)}><ArrowLeft className="h-4 w-4" />Inbox</button>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><p className="text-xs text-muted-foreground">{sel.id} · {sel.category} · via {sel.channel}</p><h2 className="text-lg font-bold text-ink">{sel.subject}</h2><p className="text-sm text-muted-foreground">{sel.customer} · {sel.company}</p></div>
                      <Button variant="destructive" onClick={() => escalate(sel)}><Siren /> Escalate to human</Button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <Ctl label="Status" value={sel.status} opts={statuses} onChange={(v) => update(sel.id, { status: v as TicketStatus })} />
                      <Ctl label="Priority" value={sel.priority} opts={priorities} onChange={(v) => update(sel.id, { priority: v as Priority })} />
                      <Ctl label="Assignee" value={sel.assignee} opts={agents} onChange={(v) => { update(sel.id, { assignee: v }); toast(`Assigned to ${v}`); }} />
                    </div>
                  </div>
                  <div className="max-h-[380px] flex-1 space-y-3 overflow-y-auto bg-muted/40 p-4">
                    {sel.messages.map((m, i) => (
                      <div key={i} className={`flex ${m.from === "customer" ? "" : "justify-end"}`}>
                        <div className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${m.from === "customer" ? "bg-card border border-border" : m.from === "note" ? "border border-dashed border-warning bg-warning/15" : "bg-navy text-navy-foreground"}`}>
                          <p className="mb-0.5 text-[11px] opacity-70">{m.from === "note" ? "Internal note · " : ""}{m.author} · {m.time}</p>{m.text}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 border-t border-border p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button onClick={() => setInternal(false)} className={`rounded-md px-2.5 py-1 text-xs ${!internal ? "bg-primary text-primary-foreground" : "bg-muted"}`}>Reply</button>
                      <button onClick={() => setInternal(true)} className={`rounded-md px-2.5 py-1 text-xs ${internal ? "bg-warning text-warning-foreground" : "bg-muted"}`}>Internal note</button>
                      <Button size="sm" variant="ghost" className="ml-auto text-ink-primary" onClick={() => setReply(simulateAnswer(sel.subject + " " + (sel.messages[0]?.text ?? "")))}><Wand2 /> Draft with Ask StormBuddy (simulated)</Button>
                    </div>
                    <Textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={internal ? "Add a private note for the team…" : `Reply to ${sel.customer}…`} />
                    <div className="flex justify-between gap-2">
                      <Button variant="outline" onClick={() => { update(sel.id, { status: "Resolved" }); toast.success(`${sel.id} resolved`); }}>Mark resolved</Button>
                      <Button variant="hero" onClick={send} disabled={!reply.trim()}>{internal ? "Add note" : "Send reply"}</Button>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="ask" className="mt-4">
          <Card className="mx-auto max-w-2xl overflow-hidden">
            <CardHeader className="bg-storm text-navy-foreground"><CardTitle>Ask StormBuddy</CardTitle><p className="text-xs text-navy-foreground/70">Simulated, rule-based demo assistant. Not connected to an AI model or your account data.</p></CardHeader>
            <AskStormBuddy {...(sel ? { context: `${sel.id}, ${sel.category}` } : {})} onEscalate={(qq) => {
              const t = addTicket({ subject: qq || "Escalated from Ask StormBuddy", customer: "You (demo user)", company: "Demo Roofing Co.", channel: "In-app", priority: "High", status: "Open", assignee: "Nina (Support Lead)", category: "General", messages: [{ from: "customer", author: "You", text: qq || "Need a human.", time: "now" }] });
              setSelId(t.id); toast.warning(`Escalated as ${t.id}`, { description: "Added to the inbox. No real agent is notified." });
            }} />
          </Card>
        </TabsContent>

        <TabsContent value="kb" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-ink-primary" />Knowledge base</CardTitle><Input placeholder="Search articles" value={kbq} onChange={(e) => setKbq(e.target.value)} className="max-w-sm" /></CardHeader>
            <CardContent>
              <Accordion type="single" collapsible>
                {kb.filter((k) => (k.q + k.a).toLowerCase().includes(kbq.toLowerCase())).map((k) => (
                  <AccordionItem key={k.q} value={k.q}><AccordionTrigger><span className="text-left">{k.q} <Badge variant="secondary" className="ml-2">{k.cat}</Badge></span></AccordionTrigger><AccordionContent>{k.a}</AccordionContent></AccordionItem>
                ))}
              </Accordion>
              <p className="mt-3 text-xs text-muted-foreground">Sample articles. Pricing references are illustrative — confirm latest terms.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={intake} onOpenChange={setIntake}>
        <DialogContent>
          <DialogHeader><DialogTitle>New support ticket</DialogTitle></DialogHeader>
          <form id="intake" className="grid gap-3" onSubmit={(e) => {
            e.preventDefault(); const f = new FormData(e.currentTarget);
            const t = addTicket({ subject: String(f.get("subject")), customer: String(f.get("customer")), company: String(f.get("company") || "—"), channel: f.get("channel") as Ticket["channel"], priority: f.get("priority") as Priority, status: "Open", assignee: "Unassigned", category: String(f.get("category")), messages: [{ from: "customer", author: String(f.get("customer")), text: String(f.get("body")), time: "now" }] });
            setSelId(t.id); setIntake(false); toast.success(`Ticket ${t.id} created (demo)`);
          }}>
            <div className="grid grid-cols-2 gap-3"><div><Label htmlFor="c">Customer</Label><Input id="c" name="customer" required /></div><div><Label htmlFor="co">Company</Label><Input id="co" name="company" /></div></div>
            <div><Label htmlFor="su">Subject</Label><Input id="su" name="subject" required /></div>
            <div className="grid grid-cols-3 gap-3">
              <NativeSel name="priority" label="Priority" opts={priorities} def="Normal" />
              <NativeSel name="channel" label="Channel" opts={["Email", "Chat", "Phone", "In-app"]} def="Phone" />
              <NativeSel name="category" label="Category" opts={["General", "Billing & Seats", "Material Ordering", "Storm Center", "Proposals & E-sign", "Supplements", "White-label"]} def="General" />
            </div>
            <div><Label htmlFor="bo">Details</Label><Textarea id="bo" name="body" rows={4} required /></div>
          </form>
          <DialogFooter><Button type="submit" form="intake" variant="hero">Create ticket</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Ctl({ label, value, opts, onChange }: { label: string; value: string; opts: readonly string[]; onChange: (v: string) => void }) {
  return (
    <div><p className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={onChange}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger><SelectContent>{opts.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select>
    </div>
  );
}
function NativeSel({ name, label, opts, def }: { name: string; label: string; opts: readonly string[]; def: string }) {
  return <div><Label htmlFor={name}>{label}</Label><select id={name} name={name} defaultValue={def} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm">{opts.map((o) => <option key={o}>{o}</option>)}</select></div>;
}
