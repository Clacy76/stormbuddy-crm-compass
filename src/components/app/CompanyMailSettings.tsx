import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { getCompanyMail, removeCompanyMail, saveCompanySmtp, testCompanyMail } from "@/lib/company-mail.functions";
import { SMTP_PORTS } from "@/lib/company-mail";

const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/** Company-wide sending address using the company's own mail server. Owners and admins set it up. */
export function CompanyMailSettings({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const load = useServerFn(getCompanyMail), save = useServerFn(saveCompanySmtp), test = useServerFn(testCompanyMail), remove = useServerFn(removeCompanyMail);
  const key = ["company-mail", companyId];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => load({ data: { companyId } }) });
  const [form, setForm] = useState({ host: "", port: "587", username: "", password: "", fromEmail: "" });
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);
  const [problem, setProblem] = useState("");
  const account = data?.account ?? null;
  useEffect(() => {
    if (account?.provider === "smtp") setForm({ host: account.host ?? "", port: String(account.port ?? 587), username: account.username ?? "", password: "", fromEmail: account.fromEmail });
  }, [account?.provider, account?.host, account?.port, account?.username, account?.fromEmail]);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ["proposal-delivery-options", companyId] })]);

  async function run(kind: "save" | "test" | "remove", work: () => Promise<void>) {
    setBusy(kind); setProblem("");
    try { await work(); } catch (e) { const text = message(e, "That did not work. Nothing was changed."); setProblem(text); toast.error(text); }
    finally { await refresh(); setBusy(null); }
  }

  if (error) return <p role="alert" className="text-sm text-destructive">Company email could not be loaded: {error.message}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Checking company email…</p>;
  const field = (name: keyof typeof form) => ({ value: form[name], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, [name]: event.target.value })) });

  return <div className="space-y-3 rounded-md border border-border bg-card p-4">
    <div className="flex flex-wrap items-center gap-2">
      <Building2 className="h-4 w-4" /><span className="font-semibold">Company mail server</span>
      {account ? (data.ready ? <Badge>Ready · {account.fromEmail}</Badge> : <Badge variant="destructive">Not ready</Badge>) : <Badge variant="outline">Not set up</Badge>}
    </div>
    <p className="text-sm text-muted-foreground">One sending address for the whole company, using your own mail server. Once it passes a test, proposals, estimates, invoices and contracts can be sent from it, and replies go to that address. Gmail and Outlook stay each person's own connection below.</p>
    {account && !data.ready && data.reason && <p role="status" className="text-sm">{data.reason}</p>}
    {account?.lastError && <p role="alert" className="text-sm text-destructive">Last test: {account.lastError}</p>}
    {!data.canManage ? <p className="text-xs text-muted-foreground">Only a company owner or admin can set up or change the company mail server.</p> : <>
      {!data.storageReady && <p role="alert" className="text-sm text-destructive">Secure password storage is not available yet, so the mail server cannot be saved.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="company-mail-from">Company sending address</Label><Input id="company-mail-from" type="email" placeholder="office@yourcompany.com" {...field("fromEmail")} /></div>
        <div><Label htmlFor="company-mail-host">Mail server</Label><Input id="company-mail-host" placeholder="smtp.yourcompany.com" autoCapitalize="none" {...field("host")} /></div>
        <div><Label htmlFor="company-mail-port">Port and security</Label>
          <Select value={form.port} onValueChange={(port) => setForm((current) => ({ ...current, port }))}>
            <SelectTrigger id="company-mail-port" className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>{SMTP_PORTS.map((port) => <SelectItem key={port} value={String(port)}>{port} · {port === 465 ? "SSL/TLS" : "STARTTLS"}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div><Label htmlFor="company-mail-user">Username</Label><Input id="company-mail-user" autoComplete="off" autoCapitalize="none" {...field("username")} /></div>
        <div className="sm:col-span-2"><Label htmlFor="company-mail-password">Password or app password</Label><Input id="company-mail-password" type="password" autoComplete="new-password" placeholder={account?.hasPassword ? "Saved — leave blank to keep it" : ""} {...field("password")} /><p className="mt-1 text-xs text-muted-foreground">Stored encrypted and never shown again. Many providers need an app password instead of your normal one.</p></div>
      </div>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy !== null || !data.storageReady || !form.host || !form.username || !form.fromEmail || (!form.password && !account?.hasPassword)} onClick={() => void run("save", async () => {
          await save({ data: { companyId, host: form.host, port: Number(form.port), username: form.username, fromEmail: form.fromEmail, ...(form.password ? { password: form.password } : {}) } });
          setForm((current) => ({ ...current, password: "" }));
          toast.success("Company mail server saved. Send a test email to finish.");
        })}>{busy === "save" ? "Saving…" : "Save"}</Button>
        {account && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void run("test", async () => {
          const result = await test({ data: { companyId } });
          if (!result.ok) throw new Error(result.error ?? "The test email was not accepted.");
          toast.success(`Test email accepted for ${result.to}. Check that inbox to confirm it arrived.`);
        })}><Send className="h-4 w-4" />{busy === "test" ? "Sending test…" : "Send test email to me"}</Button>}
        {account && <AlertDialog>
          <AlertDialogTrigger asChild><Button size="sm" variant="ghost" className="text-destructive" disabled={busy !== null}>Remove</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Remove the company mail server?</AlertDialogTitle><AlertDialogDescription>Staff will no longer be able to send from {account.fromEmail}. Emails already sent are not affected, and personal Gmail and Outlook connections stay as they are.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Keep it</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void run("remove", async () => { await remove({ data: { companyId } }); setForm({ host: "", port: "587", username: "", password: "", fromEmail: "" }); toast.success("Company mail server removed."); })}>Remove</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>}
      </div>
      <p className="text-xs text-muted-foreground">Saving sends nothing. The test goes only to your own sign-in address, and any change needs a new test before staff can send.</p>
    </>}
  </div>;
}
