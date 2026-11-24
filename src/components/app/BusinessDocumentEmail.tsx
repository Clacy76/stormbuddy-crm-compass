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
import { getBusinessDocumentPdf } from "@/lib/business-document.functions";
import { getMailStatus, sendMail } from "@/lib/mail.functions";
import type { MailAttachment } from "@/lib/mail-format";

/** Opening the review only prepares a PDF, never sends it. */
export function BusinessDocumentEmail({ companyId, kind, id, recipient = "" }: { companyId: string; kind: "estimate" | "invoice" | "document"; id: string; recipient?: string }) {
  const prepare = useServerFn(getBusinessDocumentPdf), status = useServerFn(getMailStatus), send = useServerFn(sendMail);
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [pdf, setPdf] = useState<MailAttachment | null>(null), [email, setEmail] = useState("");
  const [to, setTo] = useState(recipient), [subject, setSubject] = useState(""), [body, setBody] = useState("Please review the attached document.");
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  async function start() {
    setOpen(true); setBusy(true); setError(""); setPdf(null); setEmail("");
    try {
      const [document, mail] = await Promise.all([prepare({ data: { companyId, kind, id } }), status()]);
      setPdf(document.attachment); setSubject(document.title); setTo(recipient || document.email);
      const gmail = mail.providers.find((p) => p.connector === "google_mail");
      if (gmail?.connected && !gmail.reconnectRequired && !gmail.sendOnlyReconnect && gmail.email) setEmail(gmail.email);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not prepare the PDF. Nothing was sent."); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (!pdf || !email || busy) return;
    setBusy(true); setError("");
    const fingerprint = JSON.stringify([companyId, kind, id, to, subject, body, pdf]);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() };
    const key = attempt.current.key;
    try {
      const result = await send({ data: { companyId, connector: "google_mail", document: { kind, id }, to: [to], subject, text: body, attachments: [pdf], idempotencyKey: key } });
      toast.success(result.duplicate ? "Gmail already accepted this email; no duplicate sent." : "Gmail accepted this email. Recipient delivery is not confirmed.");
      setOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Send unconfirmed. Check Gmail Sent before retrying."); }
    finally { setBusy(false); }
  }
  return <><Button size="sm" variant="outline" onClick={() => void start()}><Mail className="h-4 w-4" />Email PDF via Gmail</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Email saved PDF</DialogTitle></DialogHeader>
      {busy && !pdf && <p role="status">Preparing your saved document…</p>}
      <p className="break-words text-sm">From: {email || "Gmail not ready — connect or reconnect for send-only access"}</p>
      <p className="text-sm text-muted-foreground">Replies arrive in Gmail. This does not request a signature or collect a payment.</p>
      {!email && <Button asChild variant="outline"><Link to="/dashboard/email">Open Gmail settings</Link></Button>}
      {pdf && <div className="flex flex-wrap items-center gap-2 text-sm"><Paperclip className="h-4 w-4" /><span className="break-all">{pdf.name}</span><Button size="sm" variant="outline" onClick={() => { const bytes = Uint8Array.from(atob(pdf.base64), (c) => c.charCodeAt(0)); const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })); window.open(url, "_blank", "noopener"); window.setTimeout(() => URL.revokeObjectURL(url), 60_000); }}>Preview PDF</Button></div>}
      <div><Label htmlFor={`doc-to-${id}`}>To</Label><Input id={`doc-to-${id}`} type="email" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      <div><Label htmlFor={`doc-subject-${id}`}>Subject</Label><Input id={`doc-subject-${id}`} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
      <div><Label htmlFor={`doc-body-${id}`}>Message</Label><Textarea id={`doc-body-${id}`} value={body} onChange={(e) => setBody(e.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy || !pdf || !email || !to || !subject} onClick={() => void submit()}><Send className="h-4 w-4" />{busy ? "Sending…" : "Confirm and send"}</Button>
    </DialogContent></Dialog></>;
}