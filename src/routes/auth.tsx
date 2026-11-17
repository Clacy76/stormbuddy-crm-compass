import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { authorizedInviteDestination, emailMagicLinkRequest, googleOAuthRedirect, passwordRecoveryRequest, passwordSignInRequest, safeAuthDestination } from "@/lib/auth-entry";
import { requestAuthorizedInviteLink } from "@/lib/auth-invites.functions";
import { signedInDestination } from "@/lib/platform-admin";

type AuthMode = "signin" | "recovery" | "email" | "request";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => (typeof s["redirect"] === "string" ? { redirect: s["redirect"] } : {}),
  head: () => ({ meta: [
    { title: "Sign in — StormBuddy" },
    { name: "description", content: "Sign in to StormBuddy with Google, email and password, or a secure email link." },
    { property: "og:title", content: "Sign in — StormBuddy" },
    { property: "og:description", content: "Sign in to StormBuddy with Google, email and password, or a secure email link." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const requestInviteLink = useServerFn(requestAuthorizedInviteLink);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [sent, setSent] = useState<"email" | "recovery" | "invite" | null>(null);
  const [inviteMessage, setInviteMessage] = useState("");
  const dest = safeAuthDestination(redirect);
  const invite = authorizedInviteDestination(dest);

  useEffect(() => {
    let active = true;
    const routeUser = async (userId: string) => {
      const [platform, memberships] = await Promise.all([
        supabase.from("platform_roles").select("role").eq("user_id", userId).maybeSingle(),
        supabase.from("company_members").select("company_id", { count: "exact", head: true }).eq("user_id", userId),
      ]);
      if (!active) return;
      const destination = platform.error || memberships.error ? dest : signedInDestination(dest, platform.data?.role, memberships.count ?? 0);
      navigate({ to: destination, replace: true });
    };
    supabase.auth.getUser().then(({ data }) => { if (data.user) void routeUser(data.user.id); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_IN" && session) void routeUser(session.user.id); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [dest, navigate]);

  useEffect(() => {
    setMode("signin");
    setSent(null);
    setInviteMessage("");
    setPassword("");
  }, [dest]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setSent(null);
    setInviteMessage("");
    setPassword("");
  };

  const signInWithGoogle = async () => {
    setOauthBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: googleOAuthRedirect(window.location.origin, dest) });
      if (result.error) throw result.error;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We could not open Google sign-in.");
    } finally {
      setOauthBusy(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setInviteMessage("");
    try {
      if (mode === "recovery") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, passwordRecoveryRequest(email, window.location.origin).options);
        if (error) throw error;
        setSent("recovery");
      } else if (mode === "email" && invite) {
        const result = await requestInviteLink({ data: { ...invite, email } });
        setInviteMessage(result.message);
        if (result.ok) setSent("invite");
      } else if (mode === "email") {
        const { error } = await supabase.auth.signInWithOtp(emailMagicLinkRequest(email, window.location.origin, dest));
        if (error) throw error;
        setSent("email");
      } else {
        const { error } = await supabase.auth.signInWithPassword(passwordSignInRequest(email, password));
        if (error) throw error;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : mode === "signin" ? "We could not sign you in." : "We could not send the email.");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "recovery"
    ? "Set up or reset the password on an existing account."
    : mode === "email"
      ? invite ? "Verify the exact email attached to your invitation." : "Use a one-time sign-in link for an existing account."
      : mode === "request"
        ? "Verify your identity, then request company access. Approval is required before the CRM opens."
        : "Sign in with Google or your email and password.";

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-6">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <h1 className="font-display text-2xl font-extrabold">Storm<span className="text-primary">Buddy</span> Login</h1>
        <p className="mt-1 text-sm text-muted-foreground">{title}</p>
        {invite && mode === "signin" && <p className="mt-3 rounded-md bg-muted p-3 text-xs text-muted-foreground">Use Google or your password to continue. New to StormBuddy? Google also works here, or use the invitation setup link option.</p>}
        {sent ? (
          <div role="status" className="mt-5 rounded-md bg-muted p-4 text-sm">
            <MailCheck className="mb-2 h-6 w-6 text-primary" />
            <p className="font-semibold">Check your email</p>
            <p className="mt-1 text-muted-foreground">{sent === "recovery" ? "If that email has an existing account, a password setup link is on its way." : sent === "invite" ? inviteMessage : `Open the one-time link sent to ${email.trim()}. It expires after a short time.`}</p>
            <Button variant="outline" className="mt-4 w-full" onClick={() => setSent(null)}>Use a different email</Button>
          </div>
        ) : (
          <>
          {(mode === "signin" || mode === "request") && <>
            <Button type="button" variant="outline" className="google-sign-in-button mt-5 w-full gap-2.5 text-sm font-medium" disabled={oauthBusy} onClick={() => void signInWithGoogle()}>
              <svg aria-hidden="true" className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29.75-.75 2.03-2.4 2.91l-.22 3.56h3.68c2.23-2.05 3.48-5.07 3.48-8.71z"/><path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.16-4.06 1.16-3.13 0-5.78-2.11-6.73-4.96l-3.8 2.94C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.26 14.04c-.25-.8-.39-1.65-.39-2.54s.14-1.74.39-2.54l-3.8-2.94C.52 7.66 0 9.76 0 12s.52 4.34 1.46 5.98l3.8-2.94z"/><path fill="#EA4335" d="M12 4.75c1.77 0 2.96.77 3.64 1.41l2.75-2.75C16.82 1.18 14.37 0 12 0 7.31 0 3.26 2.69 1.46 6.02l3.8 2.94C6.22 6.86 8.87 4.75 12 4.75z"/></svg>
              {oauthBusy ? "Opening Google…" : mode === "request" ? "Continue with Google" : "Sign in with Google"}
            </Button>
            {mode === "signin" ? <div className="my-3 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><span>or use email</span><span className="h-px flex-1 bg-border" /></div> : <p className="mt-3 rounded-md bg-muted p-3 text-xs text-muted-foreground">After Google verifies your email, you can request access for a new company or join with a company invitation. No role or company membership is granted automatically.</p>}
          </>}
          {mode !== "request" && <form className="mt-5 grid gap-3" onSubmit={submit}>
            <div>
              <Label htmlFor="em">Email</Label>
              <Input id="em" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
            {mode === "signin" && <div>
              <div className="flex items-center justify-between"><Label htmlFor="password">Password</Label><button type="button" className="text-xs text-muted-foreground underline" onClick={() => switchMode("recovery")}>Forgot password?</button></div>
              <div className="relative">
                <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" className="pr-10" value={password} onChange={(event) => setPassword(event.target.value)} required />
                <Button type="button" variant="ghost" size="icon" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-0 top-0" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff /> : <Eye />}</Button>
              </div>
            </div>}
            <Button className="w-full" type="submit" disabled={busy}>{busy ? mode === "signin" ? "Signing in…" : "Sending…" : mode === "recovery" ? "Send password setup link" : mode === "email" ? invite ? "Send invitation setup link" : "Email me a secure sign-in link" : "Sign in"}</Button>
          </form>}
          </>
        )}
        {!sent && inviteMessage && <p role="alert" className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{inviteMessage}</p>}
        {!sent && mode === "signin" && <div className="mt-4 text-center text-sm"><button type="button" className="font-medium text-ink-primary underline" onClick={() => switchMode("request")}>Create New Account</button><p className="mt-1 text-xs text-muted-foreground">Request verified access — no unverified CRM signup.</p></div>}
        {!sent && mode === "request" && <div className="mt-4 text-center text-xs"><button type="button" className="text-muted-foreground underline" onClick={() => switchMode("signin")}>Back to sign in</button></div>}
        {!sent && mode !== "recovery" && mode !== "request" && <div className="mt-4 text-center text-xs">
          <button type="button" className="text-muted-foreground underline" onClick={() => switchMode(mode === "email" ? "signin" : "email")}>{mode === "email" ? "Back to email and password" : invite ? "First time? Use your invitation setup link" : "Use a one-time email link instead"}</button>
        </div>}
        {!sent && mode === "recovery" && <div className="mt-4 text-xs"><button type="button" className="text-ink-primary underline" onClick={() => switchMode("signin")}>Back to sign in</button></div>}
        <p className="mt-4 text-xs text-muted-foreground">CRM access is separate from supplier accounts. Company or administrator access requires a valid invitation or approval; signing in alone never grants it.</p>
      </div>
    </div>
  );
}
