import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Mail, Send, Server } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { completeCompanyMailConnect, getCompanyMail, removeCompanyMail, saveCompanySmtp, startCompanyMailConnect, testCompanyMail } from "@/lib/company-mail.functions";
import { COMPANY_MAIL_LABEL, SMTP_PORTS, type CompanyMailProvider } from "@/lib/company-mail";
import { mailConnectError, type MailConnector } from "@/lib/mail-format";
import { openMailOAuthWindow } from "@/lib/mail-oauth-window";
import { waitForPopup } from "./PersonalMail";

const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
const TYPES: CompanyMailProvider[] = ["google_mail", "microsoft_outlook", "smtp"];
const SHORT: Record<CompanyMailProvider, string> = { google_mail: "Gmail", microsoft_outlook: "Outlook", smtp: "Mail server" };

/** The company's one sending account: Gmail, Microsoft or its own mail server. Owners and admins set it up. */
export function CompanyMailSettings({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const load = useServerFn(getCompanyMail), save = useServerFn(saveCompanySmtp), test = useServerFn(testCompanyMail), remove = useServerFn(removeCompanyMail);
  const start = useServerFn(startCompanyMailConnect), complete = useServerFn(completeCompanyMailConnect);
  const key = ["company-mail", companyId];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => load({ data: { companyId } }) });
  const [form, setForm] = useState({ host: "", port: "587", username: "", password: "", fromEmail: "" });
  const [busy, setBusy] = useState<"save" | "test" | "remove" | "connect" | null>(null);
  const [problem, setProblem] = useState("");
  const [type, setType] = useState<CompanyMailProvider | null>(null);
  const connecting = useRef(false);
  const account = data?.account ?? null;
  useEffect(() => {
    if (account?.provider === "smtp") setForm({ host: account.host ?? "", port: String(account.port ?? 587), username: account.username ?? "", password: "", fromEmail: account.fromEmail });
  }, [account?.provider, account?.host, account?.port, account?.username, account?.fromEmail]);
  useEffect(() => { setType(null); }, [companyId, account?.provider]);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ["proposal-delivery-options", companyId] })]);

  async function run(kind: "save" | "test" | "remove", work: () => Promise<void>) {
    setBusy(kind); setProblem("");
    try { await work(); } catch (e) { const text = message(e, "That did not work. Nothing was changed."); setProblem(text); toast.error(text); }
    finally { await refresh(); setBusy(null); }
  }

  async function connect(connector: MailConnector, again: boolean) {
    if (connecting.current) { toast.info("A connection is already in progress. Finish or close its window first."); return; }
    // Open synchronously inside the click, before the async authorization request.
    const popup = openMailOAuthWindow();
    if (!popup) { const text = "Your browser blocked the secure connection window. Allow pop-ups for this page and try again; nothing was started."; setProblem(text); toast.error(text); return; }
    connecting.current = true; setBusy("connect"); setProblem("");
    try {
      const { authorizationUrl } = await start({ data: { companyId, connector } });
      const done = waitForPopup(popup, connector);
      popup.location.href = authorizationUrl;
      const code = await done;
      if (!code) throw new Error("The mailbox owner's settings don't allow lasting access, so nothing was saved. Ask the account owner to enable offline access.");
      const result = await complete({ data: { companyId, connector, code } });
      toast.success(`${again ? "Reconnected" : "Connected"} ${result.email}. Send a test email to finish.`);
    } catch (e) {
      popup.close();
      const raw = message(e, "");
      const text = raw.startsWith("MAIL_") || raw.includes("closed before finishing") || raw.includes("lasting access") ? mailConnectError(connector, e) : raw || "The mailbox could not be connected. Nothing was saved.";
      setProblem(text); toast.error(text);
    } finally { connecting.current = false; await refresh(); setBusy(null); }
  }

  if (error) return <p role="alert" className="text-sm text-destructive">Company email could not be loaded: {error.message}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Checking company email…</p>;
  const field = (name: keyof typeof form) => ({ value: form[name], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, [name]: event.target.value })) });
  const shown: CompanyMailProvider = type ?? account?.provider ?? "google_mail";
  const current = account?.provider === shown ? account : null;

  return <div className="space-y-3 rounded-md border border-border bg-card p-4">
    <div className="flex flex-wrap items-center gap-2">
      <Building2 className="h-4 w-4" /><span className="font-semibold">Company email</span>
      {account ? (data.ready ? <Badge>Ready · {account.fromEmail}</Badge> : <Badge variant="destructive">{account.reconnectRequired ? "Reconnect needed" : "Not ready"} · {account.fromEmail}</Badge>) : <Badge variant="outline">Not set up</Badge>}
      {account && <span className="text-xs text-muted-foreground">{COMPANY_MAIL_LABEL[account.provider]}</span>}
    </div>
    <p className="text-sm text-muted-foreground">One sending account for the whole company: a Gmail or Google Workspace mailbox, an Outlook or Microsoft 365 mailbox, or your own mail server. Once it passes a test, staff who are allowed to send proposals, estimates, invoices and contracts send them from it, and replies go to that address.</p>
    {account && !data.ready && data.reason && <p role="status" className="text-sm">{data.reason}</p>}
    {account?.lastError && <p role="alert" className="text-sm text-destructive">Last test: {account.lastError}</p>}
    {!data.canManage ? <p className="text-xs text-muted-foreground">Only a company owner or admin can set up or change the company email.</p> : <>
      {!data.storageReady && <p role="alert" className="text-sm text-destructive">Secure storage is not available yet, so company email cannot be saved.</p>}
      <div role="radiogroup" aria-label="Company email type" className="flex flex-wrap gap-2">
        {TYPES.map((option) => <Button key={option} type="button" role="radio" aria-checked={shown === option} size="sm" variant={shown === option ? "default" : "outline"} disabled={busy !== null} onClick={() => { setType(option); setProblem(""); }}>
          {option === "smtp" ? <Server className="h-4 w-4" /> : <Mail className="h-4 w-4" />}{SHORT[option]}{account?.provider === option ? " · in use" : ""}
        </Button>)}
      </div>
      {account && shown !== account.provider && <p className="text-xs text-muted-foreground">A company has one sending account. Setting up {SHORT[shown]} replaces {account.fromEmail}.</p>}

      {shown !== "smtp" ? <div className="space-y-2">
        <p className="text-sm">Sign in to the mailbox the company owns, such as office@yourcompany.com, and allow sending. Everyone in this company who is allowed to send documents will send from it. Storm Buddy can only send from this mailbox — it cannot read, search or delete its email.</p>
        <p className="text-xs text-muted-foreground">This is a separate company connection. It does not use, change or share anyone's own Gmail or Outlook connection below. Use a shared company mailbox rather than a personal one.</p>
        {!data.mailboxTypes[shown] && <p role="status" className="text-sm">{SHORT[shown]} has not been switched on for this CRM by the platform owner yet.</p>}
        <Button size="sm" disabled={busy !== null || !data.storageReady || !data.mailboxTypes[shown]} onClick={() => void connect(shown, !!current)}>
          <Mail className="h-4 w-4" />{busy === "connect" ? "Waiting for sign-in…" : current ? `Reconnect ${SHORT[shown]}` : `Connect company ${SHORT[shown]}`}
        </Button>
      </div> : <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="company-mail-from">Company sending address</Label><Input id="company-mail-from" type="email" placeholder="office@yourcompany.com" {...field("fromEmail")} /></div>
        <div><Label htmlFor="company-mail-host">Mail server</Label><Input id="company-mail-host" placeholder="smtp.yourcompany.com" autoCapitalize="none" {...field("host")} /></div>
        <div><Label htmlFor="company-mail-port">Port and security</Label>
          <Select value={form.port} onValueChange={(port) => setForm((value) => ({ ...value, port }))}>
            <SelectTrigger id="company-mail-port" className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>{SMTP_PORTS.map((port) => <SelectItem key={port} value={String(port)}>{port} · {port === 465 ? "SSL/TLS" : "STARTTLS"}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div><Label htmlFor="company-mail-user">Username</Label><Input id="company-mail-user" autoComplete="off" autoCapitalize="none" {...field("username")} /></div>
        <div className="sm:col-span-2"><Label htmlFor="company-mail-password">Password or app password</Label><Input id="company-mail-password" type="password" autoComplete="new-password" placeholder={current?.hasPassword ? "Saved — leave blank to keep it" : ""} {...field("password")} /><p className="mt-1 text-xs text-muted-foreground">Stored encrypted and never shown again. Many providers need an app password instead of your normal one.</p></div>
      </div>}
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        {shown === "smtp" && <Button size="sm" disabled={busy !== null || !data.storageReady || !form.host || !form.username || !form.fromEmail || (!form.password && !current?.hasPassword)} onClick={() => void run("save", async () => {
          await save({ data: { companyId, host: form.host, port: Number(form.port), username: form.username, fromEmail: form.fromEmail, ...(form.password ? { password: form.password } : {}) } });
          setForm((value) => ({ ...value, password: "" }));
          toast.success("Company mail server saved. Send a test email to finish.");
        })}>{busy === "save" ? "Saving…" : "Save"}</Button>}
        {current && !current.reconnectRequired && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void run("test", async () => {
          const result = await test({ data: { companyId } });
          if (!result.ok) throw new Error(result.error ?? "The test email was not accepted.");
          toast.success(`Test email accepted for ${result.to}. Check that inbox to confirm it arrived.`);
        })}><Send className="h-4 w-4" />{busy === "test" ? "Sending test…" : "Send test email to me"}</Button>}
        {account && <AlertDialog>
          <AlertDialogTrigger asChild><Button size="sm" variant="ghost" className="text-destructive" disabled={busy !== null}>Remove company email</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Remove the company email?</AlertDialogTitle><AlertDialogDescription>Staff will no longer be able to send from {account.fromEmail}{account.provider === "smtp" ? "" : ", and Storm Buddy's sending access to that mailbox is ended"}. Emails already sent are not affected, and personal Gmail and Outlook connections stay as they are.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Keep it</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void run("remove", async () => { await remove({ data: { companyId } }); setForm({ host: "", port: "587", username: "", password: "", fromEmail: "" }); toast.success("Company email removed."); })}>Remove</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>}
      </div>
      <p className="text-xs text-muted-foreground">Connecting or saving sends nothing. The test goes only to your own sign-in address, and any change needs a new test before staff can send.</p>
    </>}
  </div>;
}
