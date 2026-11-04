import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Reset password — StormBuddy" },
    { name: "description", content: "Choose a new password for your StormBuddy account." },
    { property: "og:title", content: "Reset password — StormBuddy" },
    { property: "og:description", content: "Choose a new password for your StormBuddy account." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Reset,
});

function Reset() {
  const navigate = useNavigate();
  const [ok, setOk] = useState(false);
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setOk(true);
    const { data } = supabase.auth.onAuthStateChange((e) => { if (e === "PASSWORD_RECOVERY") setOk(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return void toast.error(error.message);
    toast.success("Password updated");
    navigate({ to: "/dashboard", replace: true });
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6">
        <h1 className="font-display text-xl font-bold">Set a new password</h1>
        {ok ? <form className="mt-4 grid gap-3" onSubmit={save}>
          <div className="relative"><Input type={showPw ? "text" : "password"} aria-label="New password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete="new-password" className="pr-10" /><button type="button" aria-label={showPw ? "Hide password" : "Show password"} onClick={() => setShowPw((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
          <Button type="submit">Save password</Button>
        </form> : <p className="mt-3 text-sm text-muted-foreground">Open this page from the reset link in your email.</p>}
      </div>
    </div>
  );
}
