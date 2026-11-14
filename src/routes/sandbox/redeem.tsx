import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FlaskConical, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { redeemSandboxCode, requestSandboxCodeLink } from "@/lib/sandbox-enrollment.functions";
import { InvitedPasswordSetup } from "@/components/app/InvitedPasswordSetup";

const KEY = "sb-sandbox-code";

export const Route = createFileRoute("/sandbox/redeem")({
  head: () => ({ meta: [
    { title: "Partner sandbox code — StormBuddy" },
    { name: "description", content: "Verify your email and supplier training code to open an isolated StormBuddy sandbox." },
    { property: "og:title", content: "StormBuddy partner sandbox code" },
    { property: "og:description", content: "Verified access to an isolated supplier training workspace." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex,nofollow" },
  ] }),
  component: SandboxRedeem,
});

function SandboxRedeem() {
  const navigate = useNavigate();
  const requestLink = useServerFn(requestSandboxCodeLink);
  const redeem = useServerFn(redeemSandboxCode);
  const started = useRef(false);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [message, setMessage] = useState("");

  const openCode = async (value: string) => {
    setBusy(true);
    setMessage("");
    try {
      const result = await redeem({ data: { code: value } });
      sessionStorage.removeItem(KEY);
      localStorage.setItem("sb-company", result.companyId);
      setAccepted(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The sandbox code could not be used.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const { data } = await supabase.auth.getUser();
      setSignedIn(Boolean(data.user));
      setReady(true);
      const saved = sessionStorage.getItem(KEY);
      if (data.user && saved) {
        setCode(saved);
        await openCode(saved);
      }
    })();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (signedIn) return openCode(code);
    setBusy(true);
    setMessage("");
    try {
      const result = await requestLink({ data: { code, email } });
      if (!result.ok) { setMessage(result.message); return; }
      sessionStorage.setItem(KEY, code.trim().toUpperCase());
      setSent(true);
    } catch {
      setMessage("Sandbox setup is temporarily unavailable. Try again later.");
    } finally {
      setBusy(false);
    }
  };

  const passwordEntry = () => {
    sessionStorage.setItem(KEY, code.trim().toUpperCase());
    void navigate({ to: "/auth", search: { redirect: "/sandbox/redeem" } });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-8">
      <section className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-sm">
        <FlaskConical className="h-8 w-8 text-primary" />
        <h1 className="mt-3 font-display text-2xl font-bold">Partner training sandbox</h1>
        <p className="mt-2 text-sm text-muted-foreground">This separate supplier code opens only an isolated training workspace. It is not required for normal CRM access.</p>
        {accepted ? <div className="mt-5 grid gap-4">
          <p role="status" className="rounded-md bg-muted p-3 text-sm">Your sandbox access is saved. No live company, paid seat or supplier account was created.</p>
          <InvitedPasswordSetup />
          <Button onClick={() => void navigate({ to: "/dashboard", replace: true })}>Open training workspace</Button>
        </div> : sent ? <div role="status" className="mt-5 rounded-md bg-muted p-4 text-sm">
          <MailCheck className="mb-2 h-6 w-6 text-primary" /><p className="font-semibold">Check your email</p><p className="mt-1 text-muted-foreground">Open the one-time link sent to {email.trim()}. Your code stays in this browser and is checked again before access is granted.</p>
        </div> : !ready ? <p className="mt-5 text-sm text-muted-foreground">Checking your sign-in…</p> : <form className="mt-5 grid gap-3" onSubmit={submit}>
          <div><Label htmlFor="sandbox-code">Supplier training code</Label><Input id="sandbox-code" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} required maxLength={128} /></div>
          {!signedIn && <div><Label htmlFor="sandbox-email">Work email</Label><Input id="sandbox-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>}
          {message && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{message}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Checking…" : signedIn ? "Open training workspace" : "Email me a sandbox setup link"}</Button>
          {!signedIn && <Button type="button" variant="outline" disabled={!code.trim()} onClick={passwordEntry}>Existing user? Sign in with password</Button>}
        </form>}
        <p className="mt-4 text-xs text-muted-foreground">Fictional data only. No real charges, emails, texts, calls, customer records or supplier orders. Existing CRM company accounts and platform admins cannot use these codes to create a demo workspace.</p>
      </section>
    </main>
  );
}
