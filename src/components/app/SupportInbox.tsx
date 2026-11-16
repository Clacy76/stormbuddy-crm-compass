import { useEffect, useMemo, useState } from "react";
import { Inbox, Plus, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SUPPORT_PRIORITIES, SUPPORT_STATUSES, validateSupportReply, validateSupportRequest, visibleSupportMessage, type SupportMessage, type SupportPriority, type SupportStatus, type SupportTicket } from "@/lib/support";

type CreateValues = { subject: string; details: string; category: string; priority: SupportPriority };
type ReplyValues = { body: string; internal: boolean; status: SupportStatus | null };

export function SupportInbox({ tickets, messages, userId, staff, onCreate, onReply }: {
  tickets: SupportTicket[];
  messages: SupportMessage[];
  userId: string;
  staff: boolean;
  onCreate?: ((values: CreateValues) => Promise<void>) | undefined;
  onReply: (ticketId: string, values: ReplyValues) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id ?? null);
  const [filter, setFilter] = useState("active");
  const [intake, setIntake] = useState(false);
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState("General");
  const [priority, setPriority] = useState<SupportPriority>("Normal");
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState<SupportStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selectedId || !tickets.some((ticket) => ticket.id === selectedId)) setSelectedId(tickets[0]?.id ?? null);
  }, [selectedId, tickets]);
  const rows = useMemo(() => tickets.filter((ticket) => filter === "all" || (filter === "active" ? ticket.status !== "Resolved" : ticket.status === filter)), [filter, tickets]);
  const selected = tickets.find((ticket) => ticket.id === selectedId) ?? null;
  const thread = selected ? messages.filter((message) => message.ticket_id === selected.id && visibleSupportMessage(message, userId, staff)) : [];

  const create = async () => {
    if (!onCreate) return;
    const errors = validateSupportRequest(subject, details);
    if (errors.length) { toast.error(errors.join(" ")); return; }
    setBusy(true);
    try {
      await onCreate({ subject, details, category, priority });
      toast.success("Support request saved for review");
      setSubject(""); setDetails(""); setIntake(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Support request could not be saved"); }
    finally { setBusy(false); }
  };

  const send = async () => {
    if (!selected || !validateSupportReply(reply)) { toast.error("Enter a reply up to 8,000 characters"); return; }
    setBusy(true);
    try {
      await onReply(selected.id, { body: reply, internal, status });
      toast.success(internal ? "Internal note saved" : "Reply saved in the support thread");
      setReply(""); setInternal(false); setStatus(null);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Reply could not be saved"); }
    finally { setBusy(false); }
  };

  return <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="flex items-center gap-2 text-base"><Inbox className="h-5 w-5" />Support requests <Badge variant="outline">{tickets.length}</Badge></CardTitle>{onCreate && <Button size="sm" onClick={() => setIntake(true)}><Plus />New request</Button>}</div>
        <select aria-label="Filter support requests" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="active">Open & pending</option><option value="all">All requests</option>{SUPPORT_STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      </CardHeader>
      <CardContent className="p-0"><ul className="max-h-[620px] divide-y divide-border overflow-y-auto">
        {rows.map((ticket) => <li key={ticket.id}><button className={`w-full p-3 text-left hover:bg-muted/60 ${selectedId === ticket.id ? "bg-muted" : ""}`} onClick={() => { setSelectedId(ticket.id); setStatus(null); }}>
          <div className="flex items-start justify-between gap-2"><p className="font-medium">{ticket.subject}</p><Badge variant={ticket.status === "Resolved" ? "outline" : ticket.priority === "Urgent" ? "destructive" : "secondary"}>{ticket.status}</Badge></div>
          <p className="mt-1 text-xs text-muted-foreground">{ticket.company_name ? `${ticket.company_name} · ` : ""}{ticket.category} · {ticket.priority} · {new Date(ticket.updated_at).toLocaleString()}</p>
        </button></li>)}
        {!rows.length && <li className="p-6 text-center text-sm text-muted-foreground">No support requests match this view.</li>}
      </ul></CardContent>
    </Card>

    <Card>
      <CardHeader><CardTitle className="text-base">{selected ? selected.subject : "Select a support request"}</CardTitle>{selected && <p className="text-xs text-muted-foreground">{selected.requester_label ? `${selected.requester_label} · ` : ""}{selected.company_name ?? "Company support"} · created {new Date(selected.created_at).toLocaleString()}</p>}</CardHeader>
      <CardContent className="space-y-4">
        {!selected ? <p className="py-8 text-center text-sm text-muted-foreground">Saved requests and replies will appear here. No sample tickets are shown.</p> : <>
          <div className="max-h-[430px] space-y-3 overflow-y-auto rounded-lg bg-muted/30 p-3">
            {thread.map((message) => <div key={message.id} className={`max-w-[92%] rounded-lg border p-3 text-sm ${message.internal ? "border-dashed border-warning bg-warning/10" : message.author_id === userId ? "ml-auto border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
              <p className="mb-1 text-[11px] text-muted-foreground">{message.internal ? "Internal staff note · " : ""}{message.author_id === userId ? "You" : staff ? "Participant" : "StormBuddy support"} · {new Date(message.created_at).toLocaleString()}</p>
              <p className="whitespace-pre-wrap">{message.body}</p>
            </div>)}
            {!thread.length && <p className="text-sm text-muted-foreground">No visible replies yet.</p>}
          </div>
          <div className="space-y-3 border-t border-border pt-3">
            <Label htmlFor="support-reply">Reply</Label><Textarea id="support-reply" rows={4} maxLength={8000} value={reply} onChange={(event) => setReply(event.target.value)} placeholder={staff ? "Reply to the requester or add an internal note…" : "Add details for StormBuddy support…"} />
            {staff && <div className="flex flex-wrap items-center gap-4"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} />Internal staff note</label><label className="flex items-center gap-2 text-sm">Status after save<select className="h-9 rounded-md border border-input bg-background px-2" value={status ?? ""} onChange={(event) => setStatus((event.target.value || null) as SupportStatus | null)}><option value="">Automatic</option>{SUPPORT_STATUSES.map((item) => <option key={item}>{item}</option>)}</select></label></div>}
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Saved in StormBuddy. No email or external message is sent.</p><Button disabled={busy || !reply.trim()} onClick={() => void send()}><Send />{busy ? "Saving…" : internal ? "Save internal note" : "Save reply"}</Button></div>
          </div>
        </>}
      </CardContent>

      <Dialog open={intake} onOpenChange={setIntake}><DialogContent><DialogHeader><DialogTitle>New support request</DialogTitle></DialogHeader><div className="grid gap-3">
        <div><Label htmlFor="support-subject">Subject</Label><Input id="support-subject" maxLength={160} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="What do you need help with?" /></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="support-category">Area</Label><select id="support-category" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={category} onChange={(event) => setCategory(event.target.value)}>{["General", "Account & invitations", "Material ordering", "Storm Center", "Measurements", "Proposals & e-sign", "Supplements", "Billing"].map((item) => <option key={item}>{item}</option>)}</select></div><div><Label htmlFor="support-priority">Priority</Label><select id="support-priority" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={priority} onChange={(event) => setPriority(event.target.value as SupportPriority)}>{SUPPORT_PRIORITIES.map((item) => <option key={item}>{item}</option>)}</select></div></div>
        <div><Label htmlFor="support-details">Details</Label><Textarea id="support-details" rows={5} maxLength={8000} value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Include the page, what you expected and the exact error. Do not include passwords or access tokens." /></div>
        <p className="flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Your request is visible to your company owners/admins and authorized StormBuddy Super Admins. It is not posted publicly.</p>
      </div><DialogFooter><Button variant="outline" onClick={() => setIntake(false)}>Cancel</Button><Button disabled={busy} onClick={() => void create()}>{busy ? "Saving…" : "Save support request"}</Button></DialogFooter></DialogContent></Dialog>
    </Card>
  </div>;
}
