import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mail, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getBusinessDocumentPdf } from "@/lib/business-document.functions";
import { getCompanyMail, sendCompanyDocumentMail } from "@/lib/company-mail.functions";
import { getMailStatus, sendMail } from "@/lib/mail.functions";
import type { MailAttachment } from "@/lib/mail-format";

type Sender = { id: "company" | "google_mail" | "microsoft_outlook"; email: string; label: string };

/** Opening the review only prepares a PDF, never sends it. */
export function BusinessDocumentEmail({ companyId, kind, id, recipient = "" }: { companyId: string; kind: "estimate" | "invoice" | "document"; id: string; recipient?: string }) {
  const prepare = useServerFn(getBusinessDocumentPdf), status = useServerFn(getMailStatus), send = useServerFn(sendMail);
  const companyMail = useServerFn(getCompanyMail), sendCompany = useServerFn(sendCompanyDocumentMail);
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [pdf, setPdf] = useState<MailAttachment | null>(null);
  const [senders, setSenders] = useState<Sender[]>([]), [senderId, setSenderId] = useState<Sender["id"] | "">(""), [companyNote, setCompanyNote] = useState("");
  const [to, setTo] = useState(recipient), [subject, setSubject] = useState(""), [body, setBody] = useState("Please review the attached document.");
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const sender = senders.find((item) => item.id === senderId) ?? null;
  async function start() {
    setOpen(true); setBusy(true); setError(""); setPdf(null); setSenders([]); setSenderId(""); setCompanyNote("");
    try {
      const [document, mail, company] = await Promise.all([prepare({ data: { companyId, kind, id } }), status(), companyMail({ data: { companyId } })]);
      setPdf(document.attachment); setSubject(document.title); setTo(recipient || document.email);
      const found: Sender[] = [];
      if (company.ready && company.account) found.push({ id: "company", email: company.account.fromEmail, label: "Company email" });
      else if (company.account) setCompanyNote(company.reason ?? "");
      for (const p of mail.providers) if (p.connected && !p.reconnectRequired && !p.sendOnlyReconnect && p.email) found.push({ id: p.connector, email: p.email, label: p.connector === "google_mail" ? "My Gmail" : "My Outlook" });
      setSenders(found); setSenderId(found[0]?.id ?? "");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not prepare the PDF. Nothing was sent."); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (!pdf || !sender || busy) return;
    setBusy(true); setError("");
    const fingerprint = JSON.stringify([companyId, kind, id, sender.id, to, subject, body, pdf]);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() };
    const key = attempt.current.key;
    try {
      const result = sender.id === "company"
        ? await sendCompany({ data: { companyId, document: { kind, id }, to, subject, text: body, attachments: [pdf], idempotencyKey: key } })
        : await send({ data: { companyId, connector: sender.id, document: { kind, id }, to: [to], subject, text: body, attachments: [pdf], idempotencyKey: key } });
      toast.success("duplicate" in result && result.duplicate ? "This email was already accepted; no duplicate sent." : `Email accepted for sending from ${sender.email}. Recipient delivery is not confirmed.`);
      setOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Send unconfirmed. Check the Sent folder before retrying."); }
    finally { setBusy(false); }
  }
  return <><Button size="sm" variant="outline" onClick={() => void start()}><Mail className="h-4 w-4" />Email PDF</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Email saved PDF</DialogTitle></DialogHeader>
      {busy && !pdf && <p role="status">Preparing your saved document…</p>}
      {senders.length > 0 ? <div><Label htmlFor={`doc-from-${id}`}>From</Label>
        <Select value={senderId} onValueChange={(value) => setSenderId(value as Sender["id"])}>
          <SelectTrigger id={`doc-from-${id}`} className="mt-1"><SelectValue placeholder="Choose a sender" /></SelectTrigger>
          <SelectContent>{senders.map((item) => <SelectItem key={item.id} value={item.id}>{item.email} · {item.label}</SelectItem>)}</SelectContent>
        </Select>
      </div> : !busy && <p className="break-words text-sm">From: no sender is ready — set up the company email, or connect your own Gmail or Outlook.</p>}
      {companyNote && <p role="status" className="text-sm text-muted-foreground">Company email: {companyNote}</p>}
      <p className="text-sm text-muted-foreground">Replies go to the address shown in From. This does not request a signature or collect a payment.</p>
      {!busy && (senders.length === 0 || companyNote) && <Button asChild variant="outline"><Link to="/dashboard/email">Open Email settings</Link></Button>}
      {pdf && <div className="flex flex-wrap items-center gap-2 text-sm"><Paperclip className="h-4 w-4" /><span className="break-all">{pdf.name}</span><Button size="sm" variant="outline" onClick={() => { const bytes = Uint8Array.from(atob(pdf.base64), (c) => c.charCodeAt(0)); const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })); window.open(url, "_blank", "noopener"); window.setTimeout(() => URL.revokeObjectURL(url), 60_000); }}>Preview PDF</Button></div>}
      <div><Label htmlFor={`doc-to-${id}`}>To</Label><Input id={`doc-to-${id}`} type="email" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      <div><Label htmlFor={`doc-subject-${id}`}>Subject</Label><Input id={`doc-subject-${id}`} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
      <div><Label htmlFor={`doc-body-${id}`}>Message</Label><Textarea id={`doc-body-${id}`} value={body} onChange={(e) => setBody(e.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy || !pdf || !sender || !to || !subject} onClick={() => void submit()}><Send className="h-4 w-4" />{busy ? "Sending…" : "Confirm and send"}</Button>
    </DialogContent></Dialog></>;
}
