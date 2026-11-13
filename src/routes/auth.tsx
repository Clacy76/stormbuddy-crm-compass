import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import {isNative} from '@/lib/mobile';

const safePath = (p: unknown) => (typeof p === "string" && p.startsWith("/") && !p.startsWith("//") ? p : "/dashboard");

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => (typeof s["redirect"] === "string" ? { redirect: s["redirect"] } : {}),
  head: () => ({ meta: [
    { title: "Sign in — StormBuddy" },
    { name: "description", content: "Sign in to your StormBuddy roofing company account." },
    { property: "og:title", content: "Sign in — StormBuddy" },
    { property: "og:description", content: "Sign in to your StormBuddy roofing company account." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up" | "forgot">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const [native,setNative]=useState(false);
  useEffect(()=>setNative(isNative()),[]);
  const dest = safePath(redirect);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) navigate({ to: dest, replace: true }); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_IN" && s) navigate({ to: dest, replace: true }); });
    return () => data.subscription.unsubscribe();
  }, [dest, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth?redirect=${encodeURIComponent(dest)}`, data: { full_name: name } } });
        if (error) throw error;
        if (!data.session) setSent("Check your email to confirm your account, then sign in.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setSent("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally { setBusy(false); }
  };

  const oauth = async (p: "google" | "lovable") => {
    if(isNative()){toast.error('Native browser sign-in needs verified app links. Use your existing email and password.');return;}
    const r = await lovable.auth.signInWithOAuth(p, { redirect_uri: `${window.location.origin}/auth?redirect=${encodeURIComponent(dest)}` });
    if (r.error) toast.error(r.error.message ?? "Sign-in failed");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-6">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <h1 className="font-display text-2xl font-extrabold">Storm<span className="text-primary">Buddy</span></h1>
        <p className="mt-1 text-sm text-muted-foreground">{mode === "in" ? "Sign in to your company" : mode === "up" ? "Create your account" : "Reset your password"}</p>
        {sent ? <p className="mt-4 rounded-md bg-muted p-3 text-sm">{sent}</p> : (
          <form className="mt-4 grid gap-3" onSubmit={submit}>
            {mode === "up" && <div><Label htmlFor="nm">Your name</Label><Input id="nm" value={name} onChange={(e) => setName(e.target.value)} required /></div>}
            <div><Label htmlFor="em">Email</Label><Input id="em" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            {mode !== "forgot" && <div><Label htmlFor="pw">Password</Label><div className="relative"><Input id="pw" type={showPw ? "text" : "password"} autoComplete={mode === "up" ? "new-password" : "current-password"} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required className="pr-10" /><button type="button" aria-label={showPw ? "Hide password" : "Show password"} onClick={() => setShowPw((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>}
            <Button className="w-full" type="submit" disabled={busy}>{mode === "in" ? "Sign in" : mode === "up" ? "Create account" : "Send reset link"}</Button>
          </form>
        )}
        {mode !== "forgot" && !sent && <div className="mt-4 grid gap-2">
          <Button variant="outline" disabled={native} onClick={() => oauth("google")}>Continue with Google</Button>
          <Button variant="outline" disabled={native} onClick={() => oauth("lovable")}>Sign in with Lovable</Button>
          {native&&<p className="text-sm text-muted-foreground">Use your existing email and password. Browser sign-in requires verified app links.</p>}
        </div>}
        <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs">
          {mode !== "in" ? <button className="text-ink-primary underline" onClick={() => { setMode("in"); setSent(""); }}>Back to sign in</button>
            : <>{!native&&<button className="text-ink-primary underline" onClick={() => setMode("up")}>Create an account</button>}<button className="text-muted-foreground underline" onClick={() => setMode("forgot")}>Forgot password?</button></>}
        </div>
      </div>
    </div>
  );
}
