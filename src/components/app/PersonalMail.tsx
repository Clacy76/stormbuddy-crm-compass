import { useEffect, useState, useCallback, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Mail, Paperclip, RefreshCw, Send, Share2, Lock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { checkMailConnection, completeMailConnect, deleteSavedMailboxData, disconnectMail, getMailStatus, saveMailSignature, sendMail, setMailSharing, startMailConnect, syncMail } from "@/lib/mail.functions";
import { MAIL_LABEL, MAX_ATTACHMENT_BYTES, involvesAddress, mailConnectError, type MailAttachment, type MailConnector } from "@/lib/mail-format";
import { openMailOAuthWindow } from "@/lib/mail-oauth-window";
import { ProposalEmailComposer } from "./ProposalEmailComposer";
import { getCompanyMail, sendCompanyLeadMail } from "@/lib/company-mail.functions";
import { defaultLeadMailSender, type LeadMailSender } from "@/lib/company-mail";

const STATUS_KEY = ["mail-status"];
export function useMailStatus() {
  return useQuery({ queryKey: STATUS_KEY, queryFn: () => getMailStatus(), staleTime: 30_000 });
}

export function waitForPopup(popup: Window, connector: string) {
  return new Promise<string | null>((resolve, reject) => {
    const cleanup = () => { window.removeEventListener("message", onMsg); window.clearInterval(poll); };
    const onMsg = (e: MessageEvent) => {
      const t = e.data?.type;
      if (e.origin !== window.location.origin || e.source !== popup || e.data?.connectorId !== connector || (t !== "appUserConnectorOAuthComplete" && t !== "appUserConnectorOAuthFailed")) return;
      cleanup();
      if (t === "appUserConnectorOAuthComplete") resolve(typeof e.data.code === "string" ? e.data.code : null);
      else {
        const code = typeof e.data.error === "string" ? e.data.error.slice(0, 120) : "oauth_failed";
        popup.close();
        reject(new Error(`MAIL_OAUTH:${code}`));
      }
    };
    window.addEventListener("message", onMsg);
    const poll = window.setInterval(() => { if (popup.closed) { cleanup(); reject(new Error("The connection window closed before finishing.")); } }, 500);
  });
}

/** Settings card: Connect Gmail / Connect Outlook, status, reconnect, signature. */
export function MailConnections({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useMailStatus();
  const [busy, setBusy] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<{ connector: MailConnector; message: string; popupBlocked?: boolean } | null>(null);
  const oauthAttempt = useRef<MailConnector | null>(null);
  const [sigs, setSigs] = useState<Record<string, string>>({});
  useEffect(() => { if (data) setSigs(Object.fromEntries(data.providers.map((p) => [p.connector, p.signature]))); }, [data]);

  async function check(c: MailConnector) {
    setBusy(c);
    setConnectError(null);
    try {
      const result = await checkMailConnection({ data: { connector: c } });
      await qc.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success(`${MAIL_LABEL[c]} connection verified${result.email ? ` for ${result.email}` : ""}`);
    } catch (e) {
      const message = e instanceof Error ? e.message.replace(/^RECONNECT: /, "") : "The mailbox connection could not be verified.";
      setConnectError({ connector: c, message });
      toast.error(message);
      await qc.invalidateQueries({ queryKey: STATUS_KEY });
    } finally { setBusy(null); }
  }

  async function connect(c: MailConnector, again: boolean) {
    if (oauthAttempt.current) {
      toast.info("A mailbox connection is already in progress. Finish or close its window before starting another.");
      return;
    }
    oauthAttempt.current = c;
    setBusy(c);
    setConnectError(null);
    // Open synchronously inside the click, before the async authorization request.
    const popup = openMailOAuthWindow();
    if (!popup) {
      const message = "Your browser blocked the secure connection window. Open Email settings in a new tab and try again; no connection was started.";
      setConnectError({ connector: c, message, popupBlocked: true });
      toast.error(message);
      oauthAttempt.current = null;
      setBusy(null);
      return;
    }
    try {
      const { authorizationUrl } = await startMailConnect({ data: { connector: c } });
      const done = waitForPopup(popup, c);
      popup.location.href = authorizationUrl;
      const code = await done;
      if (!code) throw new Error("The mailbox owner's settings don't allow lasting access, so nothing was saved. Ask the account owner to enable offline access.");
      const r = await completeMailConnect({ data: { connector: c, code } });
      await qc.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success(`${again ? "Reconnected" : "Connected"} ${r.email ?? MAIL_LABEL[c]}`);
    } catch (e) {
      popup.close();
      const message = mailConnectError(c, e);
      setConnectError({ connector: c, message });
      toast.error(message);
    }
    finally { oauthAttempt.current = null; setBusy(null); }
  }

  if (isLoading || !data) return <p className="text-sm text-muted-foreground">Checking your mailbox connections…</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Connect Gmail to send documents and PDFs from your own address. Replies arrive in Gmail; Storm Buddy does not read your Gmail inbox. Outlook keeps its separate reply-sync option. <Link to="/privacy" className="text-primary underline">Privacy & Google data use</Link></p>
      {data.providers.map((p) => (
        <div key={p.connector} className="rounded-md border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Mail className="h-4 w-4" /><span className="font-semibold">{MAIL_LABEL[p.connector]}</span>
            {p.connected ? (p.reconnectRequired || p.sendOnlyReconnect ? <Badge variant="destructive">Reconnect for {p.sendOnlyReconnect ? "send-only" : "access"}</Badge> : <Badge>Connected{p.email ? ` · ${p.email}` : ""}</Badge>) : <Badge variant="outline">{p.configured ? "Not connected" : "Setup required"}</Badge>}
            <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {!p.configured && <span className="text-xs text-muted-foreground">Owner must link the existing {p.connector === "google_mail" ? "Gmail" : "Microsoft Outlook"} connector to this CRM</span>}
              <Button size="sm" disabled={!p.configured || busy !== null} title={!p.configured ? "Unavailable until the account owner links the existing connector to this CRM." : undefined} onClick={() => connect(p.connector, p.connected)}>{p.connected ? "Reconnect" : p.connector === "google_mail" ? "Connect Gmail" : "Connect Outlook"}</Button>
              {p.connected && <Button size="sm" variant="outline" disabled={busy === p.connector} onClick={() => void check(p.connector)}>{busy === p.connector ? "Checking…" : "Check connection"}</Button>}
              {p.connected && <Button size="sm" variant="outline" disabled={busy === p.connector} onClick={async () => { setBusy(p.connector); try { await disconnectMail({ data: { connector: p.connector } }); await qc.invalidateQueries({ queryKey: STATUS_KEY }); toast.success("Disconnected. Saved mailbox copies remain until you delete them."); } catch (e) { toast.error(e instanceof Error ? e.message : "The mailbox could not be disconnected. Your saved connection was left unchanged."); } finally { setBusy(null); } }}>Disconnect</Button>}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{p.connector === "google_mail" ? "Works with Gmail and Google Workspace addresses. A business address on Microsoft 365 — including Microsoft 365 bought through GoDaddy — uses Connect Outlook instead." : "Works only with mailboxes hosted by Microsoft (Microsoft 365, including Microsoft 365 bought through GoDaddy, or Outlook.com). An address hosted elsewhere — such as one.com, cPanel, Yahoo, or GoDaddy Workspace Email — can't connect here even if you read it in the Outlook program."}</p>
          {p.connector === "google_mail" && <p className="mt-2 text-sm text-muted-foreground">Authorize sending only. Replies arrive in Gmail. If you connected before this change, reconnect once after the owner completes Google setup. Reconnecting does not automatically remove Google's older permissions; review Storm Buddy access in your Google account separately. Your saved records stay unchanged.</p>}
          <div className="mt-3 border-t pt-3">
            <AlertDialog>
              <AlertDialogTrigger asChild><Button size="sm" variant="ghost" className="h-8 px-0 text-destructive" disabled={busy === p.connector}>Delete saved mailbox data</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Delete StormBuddy’s saved mailbox copies?</AlertDialogTitle><AlertDialogDescription>This deletes saved headers and snippets for {MAIL_LABEL[p.connector]} in this company, including copies shared to leads. It does not delete email from your provider or disconnect the mailbox.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Keep saved copies</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => { setBusy(p.connector); try { const result = await deleteSavedMailboxData({ data: { connector: p.connector, companyId } }); await qc.invalidateQueries({ queryKey: STATUS_KEY }); toast.success(`${result.deleted} saved mailbox ${result.deleted === 1 ? "copy" : "copies"} deleted from this company. Provider email was not changed.`); } catch (e) { toast.error(e instanceof Error ? e.message : "Saved mailbox data could not be deleted."); } finally { setBusy(null); } }}>Delete saved copies</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <p className="mt-1 text-xs text-muted-foreground">Separate from Disconnect. Requires confirmation and affects only your saved copies in this company.</p>
          </div>
          {connectError?.connector === p.connector && <div role="alert" className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning-ink"><p className="font-medium">Mailbox not connected</p><p className="mt-1">{connectError.message}</p>{connectError.popupBlocked && <p className="mt-2"><a href="/dashboard/email" target="_blank" rel="noopener noreferrer" className="font-medium underline">Open Email settings in a new tab</a></p>}{!connectError.popupBlocked && <p className="mt-2 text-xs">{p.connector === "google_mail" ? "Do not send anyone your Google password. Reconnect only after the OAuth project owner finishes the required Google setup." : "Do not send anyone your Microsoft password or client secret. Reconnect only after the Microsoft app owner confirms the callback, delegated permissions, and supported account types."}</p>}</div>}
          {p.connector === "google_mail" && <details className="mt-3 rounded-md border border-border bg-muted/30 p-3 text-xs">
            <summary className="cursor-pointer font-medium">Google says “Access unavailable” or mentions verification?</summary>
            <div className="mt-2 space-y-2 text-muted-foreground">
              <p>Google clearance applies to a specific app and approved permissions. This send-only connection requests sending and your verified account address, not inbox access. The public release still requires owner confirmation of Google setup.</p>
              <p>If clearance covers that exact client and those scopes, the owner should open <a className="underline" href="https://console.cloud.google.com/auth/audience" target="_blank" rel="noreferrer">Google Auth Platform → Audience</a> and confirm the same client is in <b>Production</b> and this account fits its audience. Do not submit another verification request for an already-approved configuration.</p>
              <p>If clearance covers a different client, the workspace's secure Gmail connector still needs the approved client. If the app remains in <b>Testing</b>, only its approved test users can connect.</p>
              <p>If Google's message names <b>lovable.dev</b>, that is only the secure callback address. The block still comes from Storm Buddy's own Google app — the project that owns the client ID shown in the Google page's address — so any test user must be added there, not to a Lovable project.</p>
              <p>Storm Buddy cannot inspect Google's audience setting, approve a tester, or bypass a Google denial. Never send a Google password or client secret through chat.</p>
            </div>
          </details>}
          {p.connector === "microsoft_outlook" && <details className="mt-3 rounded-md border border-border bg-muted/30 p-3 text-xs">
            <summary className="cursor-pointer font-medium">Microsoft connection setup help</summary>
            <div className="mt-2 space-y-2 text-muted-foreground">
              <p>The Microsoft connection service is linked to this CRM. Choose <b>Connect Outlook</b> above and sign in with the Microsoft-hosted mailbox you want to send from; a business address on Microsoft 365 belongs here, not in Gmail.</p>
              <p>If Microsoft denies access, the Microsoft app owner must confirm the intended work, school, or personal account types, the secure connector callback, and delegated <b>User.Read</b>, <b>Mail.Read</b>, <b>Mail.Send</b>, and <b>offline_access</b>. Some organizations also require administrator consent.</p>
              <p>Storm Buddy verifies only the profile after consent; it does not read mailbox messages during connection. Never send a Microsoft password or client secret through chat.</p>
            </div>
          </details>}
          {p.connected && <div className="mt-3 space-y-1">
            <Label htmlFor={`sig-${p.connector}`}>Signature</Label>
            <Textarea id={`sig-${p.connector}`} rows={3} value={sigs[p.connector] ?? ""} onChange={(e) => setSigs({ ...sigs, [p.connector]: e.target.value })} />
            <Button size="sm" variant="outline" onClick={async () => { await saveMailSignature({ data: { connector: p.connector, signature: sigs[p.connector] ?? "" } }); await qc.invalidateQueries({ queryKey: STATUS_KEY }); toast.success("Signature saved"); }}>Save signature</Button>
          </div>}
        </div>
      ))}
      {!data.providers.some((p) => p.configured) && <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">Email connection isn't switched on for this account yet. The account owner must register the Google and Microsoft sign-in apps before anyone can connect.</p>}
    </div>
  );
}

type Row = { id: string; user_id: string; connector_id: string; provider_message_id: string; provider_thread_id: string | null; direction: string; from_addr: string | null; to_addrs: string | null; subject: string | null; snippet: string | null; sent_at: string | null; lead_id: string | null; shared: boolean };

const readFile = (f: File) => new Promise<MailAttachment>((res, rej) => { const r = new FileReader(); r.onload = () => res({ name: f.name, type: f.type, base64: String(r.result).split(",")[1] ?? "" }); r.onerror = () => rej(r.error); r.readAsDataURL(f); });

/** Lead email panel: company sender first, with personal compose/reply and private + shared conversations. */
export function LeadEmail({ companyId, leadId, leadEmail, userId, initialSubject = "", initialBody = "", proposalId }: { companyId: string; leadId: string; leadEmail?: string | undefined; userId?: string | undefined; initialSubject?: string; initialBody?: string; proposalId?: number }) {
  const qc = useQueryClient();
  const { data: status } = useMailStatus();
  const { data: companyStatus, isLoading: companyLoading, error: companyStatusError } = useQuery({
    queryKey: ["company-mail", companyId], queryFn: () => getCompanyMail({ data: { companyId } }), staleTime: 30_000,
  });
  const connected = status?.providers.filter((p) => p.connected && !p.reconnectRequired && !p.sendOnlyReconnect) ?? [];
  const companyAccount = companyStatus?.account ?? null;
  const companyReady = !!companyStatus?.ready && !!companyAccount;
  const [from, setFrom] = useState<LeadMailSender | "">("");
  const [to, setTo] = useState(leadEmail ?? "");
  const [subject, setSubject] = useState(initialSubject);
  const [text, setText] = useState(initialBody);
  const [files, setFiles] = useState<File[]>([]);
  const [share, setShare] = useState(true);
  const [reply, setReply] = useState<Row | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const sendAttempt = useRef<{ fingerprint: string; key: string } | null>(null);
  useEffect(() => {
    if (from || !status || companyLoading) return;
    const preferred = defaultLeadMailSender(companyReady, connected.map((p) => p.connector));
    if (preferred) setFrom(preferred);
  }, [connected, companyLoading, companyReady, from, status]);

  const load = useCallback(async () => {
    const { data } = await supabase.from("mail_messages").select("*").eq("company_id", companyId).order("sent_at", { ascending: false }).limit(200);
    setRows(((data ?? []) as Row[]).filter((m) => (m.shared && m.lead_id === leadId) || (m.user_id === userId && (m.lead_id === leadId || (!!leadEmail && involvesAddress(m, leadEmail))))));
  }, [companyId, leadId, leadEmail, userId]);
  useEffect(() => { void load(); }, [load]);

  async function send() {
    if (!from || (from === "company" && !companyReady)) return;
    const size = files.reduce((n, f) => n + f.size, 0);
    if (size > MAX_ATTACHMENT_BYTES) { toast.error("Attachments are larger than 10 MB in total."); return; }
    setSending(true);
    setSendError(null);
    try {
      const attachments = await Promise.all(files.map(readFile));
      const fingerprint = JSON.stringify([from, companyId, leadId, to, subject, text, attachments]);
      if (sendAttempt.current?.fingerprint !== fingerprint) sendAttempt.current = { fingerprint, key: crypto.randomUUID() };
      const common = { companyId, leadId, share: from !== "google_mail" && share, to: to.split(/[,;]/), subject, text, attachments, idempotencyKey: sendAttempt.current.key };
      const result = from === "company"
        ? await sendCompanyLeadMail({ data: common })
        : await sendMail({ data: { connector: from, ...common, replyToProviderId: from === "microsoft_outlook" && reply?.connector_id === from ? reply.provider_message_id : null, threadId: from === "microsoft_outlook" && reply?.connector_id === from ? reply.provider_thread_id : null } });
      if (result.duplicate) toast.success("This email was already accepted; no duplicate was sent.");
      else if (result.saved) toast.success(`Email accepted by ${from === "company" ? "the company email provider" : "your mail provider"} and saved in StormBuddy`);
      else toast.warning("The mail provider accepted the email, but StormBuddy could not save its CRM copy. Check Sent before retrying so you do not send a duplicate.");
      setText(""); setFiles([]); setReply(null); setSubject("");
      await load();
    } catch (e) {
      const m = (e as Error).message;
      const message = m.replace(/^RECONNECT: /, "");
      setSendError(message);
      if (m.startsWith("RECONNECT")) await qc.invalidateQueries({ queryKey: STATUS_KEY });
      toast.error(message);
    } finally { setSending(false); }
  }

  async function refresh() {
    try { for (const p of connected.filter((p) => p.connector === "microsoft_outlook")) await syncMail({ data: { connector: p.connector, companyId } }); await load(); toast.success("Outlook mail refreshed"); }
    catch (e) { toast.error((e as Error).message.replace(/^RECONNECT: /, "")); await qc.invalidateQueries({ queryKey: STATUS_KEY }); }
  }

  async function toggleShare(m: Row) {
    try { await setMailSharing({ data: { id: m.id, share: !m.shared, leadId } }); await load(); toast.success(m.shared ? "Conversation is private again" : "Conversation shared to this lead"); }
    catch (e) { toast.error((e as Error).message); }
  }

  if (proposalId) return <ProposalEmailComposer companyId={companyId} proposalId={proposalId} leadId={leadId} leadEmail={leadEmail} initialSubject={initialSubject} initialBody={initialBody} />;
  if (!status || companyLoading) return null;
  if (!connected.length && !companyAccount) return <div className="text-sm text-muted-foreground">
    {companyStatusError ? "Company email status could not be loaded. " : status.providers.some((p) => p.reconnectRequired) ? "Your mailbox access needs to be renewed. " : "Set up Company email, or connect your Gmail or Outlook to email this customer. "}
    <Link to="/dashboard/email" className="wbk-link underline">Open email settings</Link>
  </div>;

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <div><Label htmlFor="mail-from">From</Label>
          <select id="mail-from" className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={from} onChange={(e) => setFrom(e.target.value as LeadMailSender)}>
            {companyAccount && <option value="company">Company email · {companyAccount.fromEmail}</option>}
            {connected.map((p) => <option key={p.connector} value={p.connector}>{p.email ?? MAIL_LABEL[p.connector]} · My email</option>)}
          </select></div>
        <div><Label htmlFor="mail-to">To</Label><Input id="mail-to" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      {from === "company" && !companyReady && <div role="alert" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">{companyStatus?.reason ?? "Company email is not ready."} <Link to="/dashboard/email" className="underline">Open Email settings</Link></div>}
      {from === "company" && companyAccount && <p className="text-sm text-muted-foreground">Sending from the company address. Replies go to {companyAccount.fromEmail}.</p>}
      {from === "google_mail" && <p className="text-sm text-muted-foreground">Replies arrive in Gmail. Storm Buddy sends new messages and PDFs only.</p>}
      {reply && <p className="text-xs text-muted-foreground">Replying to “{reply.subject}” · <button className="underline" onClick={() => setReply(null)}>cancel</button></p>}
      <div><Label htmlFor="mail-subject">Subject</Label><Input id="mail-subject" value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
      <div><Label htmlFor="mail-body">Message</Label><Textarea id="mail-body" rows={5} value={text} onChange={(e) => setText(e.target.value)} /><p className="mt-1 text-xs text-muted-foreground">{from === "company" ? "This message uses the company sender, not a personal mailbox signature." : "Your saved signature is added automatically."}</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-1 text-sm"><Paperclip className="h-4 w-4" />Attach<input type="file" multiple className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} /></label>
        {files.length > 0 && <span className="text-xs text-muted-foreground">{files.map((f) => f.name).join(", ")}</span>}
        {from !== "google_mail" && <label className="inline-flex items-center gap-1 text-sm"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />Share this conversation to the lead</label>}
        <Button className="ml-auto" size="sm" disabled={sending || !from || !to || !subject || (from === "company" && !companyReady)} onClick={send}><Send className="h-4 w-4" />{sending ? "Sending…" : "Send"}</Button>
      </div>
      {sendError && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"><p className="font-semibold">Email was not reported as sent</p><p className="mt-1">{sendError}</p><p className="mt-2 text-xs">Open Email settings to check or reconnect the mailbox. Do not retry an unconfirmed provider response until you have checked the mailbox's Sent folder.</p></div>}
      <div className="flex items-center justify-between border-t border-border pt-3">
        <p className="text-sm font-semibold">Saved email records</p>
        {connected.some((p) => p.connector === "microsoft_outlook") && <Button size="sm" variant="outline" onClick={refresh}><RefreshCw className="h-4 w-4" />Check Outlook replies</Button>}
      </div>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No emails with this customer yet.</p> : <ul className="space-y-2">
        {rows.map((m) => <li key={m.id} className="rounded-md border border-border p-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{m.direction === "in" ? "Received" : "Sent"}</Badge>
            <span className="font-medium">{m.subject || "(no subject)"}</span>
            {m.shared ? <Badge><Share2 className="mr-1 h-3 w-3" />Shared</Badge> : <Badge variant="outline"><Lock className="mr-1 h-3 w-3" />Private</Badge>}
            <span className="ml-auto text-xs text-muted-foreground">{m.sent_at ? new Date(m.sent_at).toLocaleString() : ""}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{m.direction === "in" ? m.from_addr : `To ${m.to_addrs}`} — {m.snippet}</p>
          {m.user_id === userId && <div className="mt-1 flex gap-3 text-xs">
            {m.connector_id === "microsoft_outlook" && <Button size="sm" variant="ghost" onClick={() => { setReply(m); setFrom("microsoft_outlook"); setSubject(m.subject?.startsWith("Re:") ? m.subject : `Re: ${m.subject ?? ""}`); }}>Reply</Button>}
            {m.connector_id !== "google_mail" && <Button size="sm" variant="ghost" onClick={() => toggleShare(m)}>{m.shared ? "Make private" : "Share to CRM"}</Button>}
          </div>}
        </li>)}
      </ul>}
    </div>
  );
}
