import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getBusinessDocumentPdf } from "@/lib/business-document.functions";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Mail, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { getProposalDeliveryOptions, sendProposalEmail } from "@/lib/proposal-email.functions";
import { MAIL_LABEL, MAX_ATTACHMENT_BYTES, type MailAttachment, type MailConnector } from "@/lib/mail-format";
import { getMailStatus } from "@/lib/mail.functions";
import type { ProposalDeliveryMode } from "@/lib/proposal-delivery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const readFile = (file: File) => new Promise<MailAttachment>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve({ name: file.name, type: file.type, base64: String(reader.result).split(",")[1] ?? "" });
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

type DeliveryResult = {
  ok: boolean; duplicate?: boolean; saved?: boolean; outcome?: string; canFallback?: boolean;
  error?: string | null; actualSender?: string | null; recipient?: string | null; replyTo?: string | null;
  sentAt?: string | null; providerOutcome?: string; providerMessageId?: string | null;
};

export function ProposalEmailComposer({ companyId, proposalId, leadId, leadEmail, initialSubject = "", initialBody = "" }: {
  companyId: string; proposalId: number; leadId: string; leadEmail?: string | undefined; initialSubject?: string; initialBody?: string;
}) {
  const preparePdf = useServerFn(getBusinessDocumentPdf);
  const [savedPdf, setSavedPdf] = useState<MailAttachment | null>(null);
  const [preparingPdf, setPreparingPdf] = useState(false);
  const { data: status } = useQuery({ queryKey: ["mail-status"], queryFn: () => getMailStatus(), staleTime: 30_000 });
  const { data: options, error: optionsError } = useQuery({
    queryKey: ["proposal-delivery-options", companyId],
    queryFn: () => getProposalDeliveryOptions({ data: { companyId } }),
  });
  const [mode, setMode] = useState<ProposalDeliveryMode>("connected_mailbox");
  const [from, setFrom] = useState<MailConnector | "">("");
  const [to, setTo] = useState(leadEmail ?? "");
  const [subject, setSubject] = useState(initialSubject);
  const [text, setText] = useState(initialBody);
  const [files, setFiles] = useState<File[]>([]);
  const [share, setShare] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [canFallback, setCanFallback] = useState(false);
  const [result, setResult] = useState<DeliveryResult | null>(null);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const modePicked = useRef(false);
  const company = options?.company;
  // The company address is the default sender once an owner has set it up and tested it.
  useEffect(() => { if (company?.ready && !modePicked.current) setMode("company_mailbox"); }, [company?.ready]);

  const connected = options?.providers.filter((provider) => provider.connected && provider.email) ?? [];
  const selected = connected.find((provider) => provider.connector === from) ?? connected[0];
  useEffect(() => {
    if (!options) return;
    const first = connected[0];
    if (first) {
      if (mode === "stormbuddy" && !from && !modePicked.current) setMode("connected_mailbox");
      if (!from || !connected.some((provider) => provider.connector === from)) setFrom(first.connector);
    } else setFrom("");
  }, [options, connected.length, from, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const companyName = options?.companyName ?? "Your company";
  const actualFrom = mode === "company_mailbox"
    ? company?.email ? `${companyName} <${company.email}>` : "No company email set up"
    : mode === "connected_mailbox"
    ? selected?.email ? `${companyName} <${selected.email}>` : "No connected mailbox"
    : options?.stormBuddy.actualSender ?? "Storm Buddy sender unavailable";
  const replyTo = mode === "company_mailbox" ? company?.email ?? "Unavailable" : mode === "connected_mailbox" ? selected?.connector === "google_mail" ? selected.email : options?.replyTo ?? selected?.email ?? "Unavailable" : options?.replyTo ?? "Not configured — required";
  const fallbackMissing = [
    ...(!options?.stormBuddy.providerConfigured ? ["the managed email service is not configured"] : []),
    ...(!options?.replyTo ? ["a company owner must verify Reply-To in Settings"] : []),
  ];

  async function send() {
    const size = files.reduce((total, file) => total + file.size, 0);
    if (size > MAX_ATTACHMENT_BYTES) { toast.error("Attachments are larger than 10 MB in total."); return; }
    if (mode === "company_mailbox" && !company?.ready) { setSendError(company?.reason ?? "Company email is not ready."); return; }
    if (mode === "connected_mailbox" && !selected) { setSendError("Connect a mailbox or explicitly choose Storm Buddy delivery."); return; }
    if (mode === "stormbuddy" && files.length) { setSendError("Storm Buddy delivery cannot send attachments. Remove them or use a connected mailbox."); return; }
    setSending(true); setSendError(null); setCanFallback(false);
    try {
      const attachments = [...(savedPdf ? [savedPdf] : []), ...await Promise.all(files.map(readFile))];
      const fingerprint = JSON.stringify([companyId, proposalId, mode, selected?.connector, to, subject, text, attachments.map((file) => [file.name, file.type, file.base64.length])]);
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() };
      const response = await sendProposalEmail({ data: {
        companyId, proposalId, leadId, mode, ...(mode === "connected_mailbox" && selected?.connector ? { connector: selected.connector } : {}),
        to, subject, text, attachments, share, idempotencyKey: attempt.current.key,
      } }) as DeliveryResult;
      setResult(response);
      setCanFallback(!!response.canFallback);
      if (response.ok) {
        toast.success(response.duplicate ? "This delivery was already accepted; no duplicate was sent" : "Proposal email accepted by the selected provider");
        if (!response.saved) toast.warning("The provider accepted the email, but its CRM conversation copy could not be saved. Do not retry.");
        setText(""); setFiles([]); setSavedPdf(null); setSubject("");
      } else {
        const message = response.error || (response.outcome === "sending" ? "This delivery is already being processed. No duplicate was sent." : "Email was not reported as sent.");
        setSendError(message);
        toast.error(message);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Email was not reported as sent.";
      setSendError(message); toast.error(message);
    } finally { setSending(false); }
  }

  if (optionsError) return <p role="alert" className="text-sm text-destructive">Could not load delivery options: {optionsError.message}</p>;
  if (!status || !options) return <p className="text-sm text-muted-foreground">Checking delivery methods…</p>;

  return <div className="space-y-4">
    <div className="grid gap-2 sm:grid-cols-2">
      <div><Label htmlFor="proposal-delivery-mode">Delivery method</Label>
        <select id="proposal-delivery-mode" className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={mode} onChange={(event) => { modePicked.current = true; setMode(event.target.value as ProposalDeliveryMode); setSendError(null); setCanFallback(false); }}>
          {company?.email && <option value="company_mailbox">Company email</option>}
          <option value="connected_mailbox">My connected mailbox</option>
          <option value="stormbuddy">Send via Storm Buddy</option>
        </select>
      </div>
      {mode === "company_mailbox" ? <div className="flex items-end pb-2 text-sm text-muted-foreground">Company address: {company?.email ?? "not set up"}</div> : mode === "connected_mailbox" ? <div><Label htmlFor="proposal-mail-from">Mailbox</Label>
        <select id="proposal-mail-from" className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={selected?.connector ?? ""} onChange={(event) => setFrom(event.target.value as MailConnector)}>
          {connected.map((provider) => <option key={provider.connector} value={provider.connector}>{provider.email} · {MAIL_LABEL[provider.connector]}</option>)}
        </select>
      </div> : <div className="flex items-end pb-2 text-sm text-muted-foreground">Verified sender: {options.stormBuddy.senderAddress}</div>}
    </div>

    <div className="rounded-md border border-border bg-muted/30 p-3 text-sm">
      <p><span className="font-semibold">From:</span> {actualFrom}</p>
      <p className="mt-1"><span className="font-semibold">To:</span> {to || "Add a recipient below"}</p>
      <p className="mt-1"><span className="font-semibold">Reply-To:</span> {replyTo}</p>
      {mode === "connected_mailbox" && selected?.connector === "google_mail" && <p className="mt-2 text-muted-foreground">Replies arrive in Gmail. Storm Buddy does not read or sync your inbox.</p>}
    </div>

    {mode === "company_mailbox" && !company?.ready && <div role="alert" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">{company?.reason ?? "Company email is not ready."} <Link to="/dashboard/email" className="underline">Open Email settings</Link></div>}
    {mode === "connected_mailbox" && !connected.length && <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">No Gmail or Outlook mailbox is connected. <Link to="/dashboard/email" className="underline">Connect a mailbox</Link>, or explicitly review Storm Buddy delivery.</div>}
    {mode === "stormbuddy" && fallbackMissing.length > 0 && <div role="alert" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">
      <p className="font-semibold">Storm Buddy delivery is not ready: {fallbackMissing.join(" and ")}.</p>
      <p className="mt-1">No email can be sent until this is fixed. <Link to="/dashboard/admin" hash="proposal-email" className="underline">Open proposal email settings</Link> or <Link to="/dashboard/email" className="underline">connect a mailbox</Link>.</p>
    </div>}

    <div><Label htmlFor="proposal-mail-to">To</Label><Input id="proposal-mail-to" type="email" value={to} onChange={(event) => setTo(event.target.value)} /></div>
    <div><Label htmlFor="proposal-mail-subject">Subject</Label><Input id="proposal-mail-subject" value={subject} onChange={(event) => setSubject(event.target.value)} /></div>
    <div><Label htmlFor="proposal-mail-body">Message</Label><Textarea id="proposal-mail-body" rows={9} value={text} onChange={(event) => setText(event.target.value)} /><p className="mt-1 text-xs text-muted-foreground">Proposal text and existing HTTPS links are preserved. React Email escapes all customer-provided content.</p></div>
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm" variant="outline" disabled={preparingPdf || mode === "stormbuddy"} onClick={async () => { setPreparingPdf(true); try { const r = await preparePdf({ data: { companyId, kind: "proposal", id: String(proposalId) } }); setSavedPdf(r.attachment); } catch (e) { toast.error(e instanceof Error ? e.message : "Could not prepare PDF"); } finally { setPreparingPdf(false); } }}><Paperclip className="h-4 w-4" />{preparingPdf ? "Preparing…" : savedPdf ? "Refresh saved proposal PDF" : "Attach saved proposal PDF"}</Button>
      {savedPdf && <span className="break-all text-xs">{savedPdf.name} <Button size="sm" variant="ghost" onClick={() => setSavedPdf(null)}>Remove PDF</Button></span>}
      <label className="inline-flex cursor-pointer items-center gap-1 text-sm"><Paperclip className="h-4 w-4" />Attach<input type="file" multiple className="sr-only" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} /></label>
      {files.length > 0 && <span className="text-xs text-muted-foreground">{files.map((file) => file.name).join(", ")}</span>}
      {mode === "stormbuddy" && <span className="text-xs text-muted-foreground">Attachments require the company email or a connected mailbox.</span>}
      {(mode === "company_mailbox" || selected?.connector !== "google_mail") && <label className="inline-flex items-center gap-1 text-sm"><input type="checkbox" checked={share} onChange={(event) => setShare(event.target.checked)} />Share delivery to the lead</label>}
      <Button className="ml-auto" size="sm" disabled={sending || preparingPdf || !to || !subject || !text || (mode === "company_mailbox" && !company?.ready) || (mode === "connected_mailbox" && !selected) || (mode === "stormbuddy" && fallbackMissing.length > 0)} onClick={() => void send()}><Send className="h-4 w-4" />{sending ? "Sending…" : mode === "stormbuddy" ? "Send via Storm Buddy" : "Confirm and send"}</Button>
    </div>

    {sendError && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
      <p className="font-semibold">Email was not reported as sent</p><p className="mt-1">{sendError}</p>
      {canFallback && <div className="mt-3 flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link to="/dashboard/email">Reconnect mailbox</Link></Button><Button size="sm" variant="outline" onClick={() => { modePicked.current = true; setMode("stormbuddy"); setSendError(null); setCanFallback(false); }}><Mail className="h-4 w-4" />Use Storm Buddy instead</Button></div>}
      {!canFallback && <p className="mt-2 text-xs">Do not retry an unconfirmed provider response until you have checked the mailbox's Sent folder.</p>}
    </div>}

    {result?.outcome && <div className="rounded-md border border-border bg-card p-3 text-xs">
      <p className="font-semibold">Recorded delivery outcome: {result.outcome}</p>
      <p className="mt-1">Mode: {mode === "stormbuddy" ? "Storm Buddy" : mode === "company_mailbox" ? "Company email" : "Connected mailbox"} · Provider: {result.providerOutcome ?? "not reported"}</p>
      {result.actualSender && <p className="mt-1">Actual sender: {result.actualSender}</p>}
      {result.recipient && <p className="mt-1">Recipient: {result.recipient}</p>}
      {result.sentAt && <p className="mt-1">Recorded at: {new Date(result.sentAt).toLocaleString()}</p>}
      {result.duplicate && <p className="mt-1">Repeat submission reused this audit record; no second provider request was made.</p>}
    </div>}
  </div>;
}
