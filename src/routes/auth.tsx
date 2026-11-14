import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { emailMagicLinkRequest, safeAuthDestination } from "@/lib/auth-entry";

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
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const dest = safeAuthDestination(redirect);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) navigate({ to: dest, replace: true }); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_IN" && session) navigate({ to: dest, replace: true }); });
    return () => data.subscription.unsubscribe();
  }, [dest, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp(emailMagicLinkRequest(email, window.location.origin, dest));
      if (error) throw error;
      setSent(true);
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
        <p className="mt-1 text-sm text-muted-foreground">Sign in to your company with a secure email link.</p>
        {sent ? (
          <div role="status" className="mt-5 rounded-md bg-muted p-4 text-sm">
            <MailCheck className="mb-2 h-6 w-6 text-primary" />
            <p className="font-semibold">Check your email</p>
            <p className="mt-1 text-muted-foreground">Open the one-time link sent to {email.trim()}. It expires after a short time.</p>
            <Button variant="outline" className="mt-4 w-full" onClick={() => setSent(false)}>Use a different email</Button>
          </div>
        ) : (
          <form className="mt-5 grid gap-3" onSubmit={submit}>
            <div>
              <Label htmlFor="em">Email</Label>
              <Input id="em" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
            <Button className="w-full" type="submit" disabled={busy}>{busy ? "Sending secure link…" : "Email me a secure sign-in link"}</Button>
          </form>
        )}
        <p className="mt-4 text-xs text-muted-foreground">Use the email attached to your invitation or company account. A new account still needs an invitation or approval before opening a company workspace.</p>
      </div>
    </div>
  );
}
