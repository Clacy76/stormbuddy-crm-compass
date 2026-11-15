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

type AuthMode = "signin" | "recovery" | "email";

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
      : "Sign in with your email and password.";

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-6">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <h1 className="font-display text-2xl font-extrabold">Storm<span className="text-primary">Buddy</span></h1>
        <p className="mt-1 text-sm text-muted-foreground">{title}</p>
        {invite && mode === "signin" && <p className="mt-3 rounded-md bg-muted p-3 text-xs text-muted-foreground">Already have a password? Sign in below. New to StormBuddy? Use the invitation setup link option instead.</p>}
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
            {mode === "signin" && <div>
              <div className="flex items-center justify-between"><Label htmlFor="password">Password</Label><button type="button" className="text-xs text-muted-foreground underline" onClick={() => switchMode("recovery")}>Forgot password?</button></div>
              <div className="relative">
                <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" className="pr-10" value={password} onChange={(event) => setPassword(event.target.value)} required />
                <Button type="button" variant="ghost" size="icon" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-0 top-0" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff /> : <Eye />}</Button>
              </div>
            </div>}
            <Button className="w-full" type="submit" disabled={busy}>{busy ? mode === "signin" ? "Signing in…" : "Sending…" : mode === "recovery" ? "Send password setup link" : mode === "email" ? invite ? "Send invitation setup link" : "Email me a secure sign-in link" : "Sign in"}</Button>
          </form>
        )}
        {!sent && inviteMessage && <p role="alert" className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{inviteMessage}</p>}
        {!sent && mode !== "recovery" && <div className="mt-4 text-center text-xs">
          <button type="button" className="text-muted-foreground underline" onClick={() => switchMode(mode === "email" ? "signin" : "email")}>{mode === "email" ? "Back to email and password" : invite ? "First time? Use your invitation setup link" : "Use a one-time email link instead"}</button>
        </div>}
        {!sent && mode === "recovery" && <div className="mt-4 text-xs"><button type="button" className="text-ink-primary underline" onClick={() => switchMode("signin")}>Back to sign in</button></div>}
        <p className="mt-4 text-xs text-muted-foreground">CRM access is separate from supplier accounts. New accounts require a valid email-bound invitation or approved enrollment; signing in alone never grants company or administrator access.</p>
      </div>
    </div>
  );
}
