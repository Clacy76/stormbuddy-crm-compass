import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { authorizedInviteDestination, emailMagicLinkRequest, passwordRecoveryRequest, safeAuthDestination } from "@/lib/auth-entry";
import { requestAuthorizedInviteLink } from "@/lib/auth-invites.functions";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => (typeof s["redirect"] === "string" ? { redirect: s["redirect"] } : {}),
  head: () => ({ meta: [
    { title: "Sign in — StormBuddy" },
    { name: "description", content: "Sign in to StormBuddy with a secure email link." },
    { property: "og:title", content: "Sign in — StormBuddy" },
    { property: "og:description", content: "Sign in to StormBuddy with a secure email link." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const requestInviteLink = useServerFn(requestAuthorizedInviteLink);
  const [mode, setMode] = useState<"signin" | "recovery">("signin");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<"signin" | "recovery" | "invite" | null>(null);
  const [inviteMessage, setInviteMessage] = useState("");
  const dest = safeAuthDestination(redirect);
  const invite = authorizedInviteDestination(dest);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) navigate({ to: dest, replace: true }); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_IN" && session) navigate({ to: dest, replace: true }); });
    return () => data.subscription.unsubscribe();
  }, [dest, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setInviteMessage("");
    try {
      if (mode === "recovery") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, passwordRecoveryRequest(email, window.location.origin).options);
        if (error) throw error;
        setSent("recovery");
      } else if (invite) {
        const result = await requestInviteLink({ data: { ...invite, email } });
        setInviteMessage(result.message);
        if (result.ok) setSent("invite");
      } else {
        const { error } = await supabase.auth.signInWithOtp(emailMagicLinkRequest(email, window.location.origin, dest));
        if (error) throw error;
        setSent("signin");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We could not send your sign-in link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-6">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <h1 className="font-display text-2xl font-extrabold">Storm<span className="text-primary">Buddy</span></h1>
        <p className="mt-1 text-sm text-muted-foreground">{mode === "recovery" ? "Set up or reset the password on an existing account." : invite ? "Continue with the email attached to your invitation." : "Sign in to your company with a secure email link."}</p>
        {sent ? (
          <div role="status" className="mt-5 rounded-md bg-muted p-4 text-sm">
            <MailCheck className="mb-2 h-6 w-6 text-primary" />
            <p className="font-semibold">Check your email</p>
            <p className="mt-1 text-muted-foreground">{sent === "recovery" ? "If that email has an existing account, a password setup link is on its way." : sent === "invite" ? inviteMessage : `Open the one-time link sent to ${email.trim()}. It expires after a short time.`}</p>
            <Button variant="outline" className="mt-4 w-full" onClick={() => setSent(null)}>Use a different email</Button>
          </div>
        ) : (
          <form className="mt-5 grid gap-3" onSubmit={submit}>
            <div>
              <Label htmlFor="em">Email</Label>
              <Input id="em" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
            <Button className="w-full" type="submit" disabled={busy}>{busy ? "Sending…" : mode === "recovery" ? "Send password setup link" : invite ? "Email invitation sign-in link" : "Email me a secure sign-in link"}</Button>
          </form>
        )}
        {!sent && inviteMessage && <p role="alert" className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{inviteMessage}</p>}
        {!sent && <div className="mt-4 text-xs">
          {mode === "signin" ? <button className="text-muted-foreground underline" onClick={() => { setMode("recovery"); setInviteMessage(""); }}>Forgot password or need to create one?</button> : <button className="text-ink-primary underline" onClick={() => { setMode("signin"); setInviteMessage(""); }}>Back to secure sign-in</button>}
        </div>}
        <p className="mt-4 text-xs text-muted-foreground">New accounts require a valid email-bound invitation or approved partner enrollment. Signing in alone never grants company or administrator access.</p>
      </div>
    </div>
  );
}
