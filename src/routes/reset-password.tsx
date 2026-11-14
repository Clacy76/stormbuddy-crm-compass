import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Set up account password — StormBuddy" },
    { name: "description", content: "Set or reset the password on an existing StormBuddy account." },
    { property: "og:title", content: "Set up account password — StormBuddy" },
    { property: "og:description", content: "Set or reset the password on an existing StormBuddy account." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Reset,
});

function Reset() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return void toast.error(error.message);
    toast.success("Password saved");
    navigate({ to: "/dashboard", replace: true });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <section className="w-full max-w-sm rounded-xl border border-border bg-card p-6">
        <h1 className="font-display text-xl font-bold">Set up your account password</h1>
        {ready ? <form className="mt-4 grid gap-3" onSubmit={save}>
          <div className="relative"><Input type={showPassword ? "text" : "password"} aria-label="New password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="new-password" className="pr-10" /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
        </form> : <>
          <p className="mt-3 text-sm text-muted-foreground">Open this page from the password setup link sent to an existing account. Requesting a link never creates an account.</p>
          <Button asChild variant="outline" className="mt-4 w-full"><Link to="/auth">Back to secure sign-in</Link></Button>
        </>}
      </section>
    </main>
  );
}
