import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { CloudLightning, Ruler, FileText, Package, Bot, ShieldCheck, MailCheck, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { completeQxoEnrollment, requestQxoMagicLink } from "@/lib/qxo-enrollment.functions";
import logo from "@/assets/stormbuddy-industrial-wordmark.png";

export const Route = createFileRoute("/qxo-demo")({
  head: () => ({ meta: [
    { title: "StormBuddy × QXO Verified Partner Demo" },
    { name: "description", content: "QXO reps can verify their corporate email to open a private StormBuddy sandbox with fictional customers and simulated supplier ordering." },
    { property: "og:title", content: "StormBuddy × QXO Verified Partner Demo" },
    { property: "og:description", content: "Verified corporate-email access to a private, isolated QXO training workspace." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Welcome,
});

const FEATURES = [
  { icon: CloudLightning, t: "Storm Center & canvassing", d: "Public NOAA radar, hail swaths and where-to-knock lists." },
  { icon: Ruler, t: "Roof measurement", d: "Measure from an address using labeled sample roofs." },
  { icon: FileText, t: "Estimates & proposals", d: "Build proposals inside the lead and print to PDF." },
  { icon: Package, t: "Simulated QXO ordering", d: "Draft a job order; simulation returns a DEMO- number without contacting QXO." },
  { icon: Bot, t: "Stormy AI", d: "Ask about the fictional pipeline or book a sample appointment (30 messages/day)." },
];

function Welcome() {
  const navigate = useNavigate(); const requestLink = useServerFn(requestQxoMagicLink);
  const [email, setEmail] = useState(""); const [busy, setBusy] = useState(false); const [checking, setChecking] = useState(true);
  const [message, setMessage] = useState(""); const [sent, setSent] = useState(false); const completing = useRef(false);

  useEffect(() => {
    let active = true;
    const complete = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session || completing.current) { if (active) setChecking(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || completing.current) { if (active) setChecking(false); return; }
      completing.current = true; setChecking(true);
      try {
        await completeQxoEnrollment();
        if (active) void navigate({ to: "/dashboard", replace: true });
      } catch (error) {
        if (active) { setMessage(error instanceof Error ? error.message : "Could not open the QXO demo"); setChecking(false); }
      } finally { completing.current = false; }
    };
    void complete();
    return () => { active = false; };
  }, [navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage(""); setSent(false);
    try {
      const result = await requestLink({ data: { email, origin: window.location.origin } });
      setMessage(result.message); setSent(result.ok);
    } catch { setMessage("Enrollment is temporarily unavailable. Please try again later."); }
    finally { setBusy(false); }
  };

  return <div className="min-h-screen bg-background text-foreground">
    <header className="bg-sidebar text-sidebar-foreground"><div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4 sm:px-5"><img src={logo} alt="StormBuddy" width={1983} height={793} fetchPriority="high" className="h-auto w-[136px] shrink-0 rounded-sm p-1 object-contain sm:w-[180px]" style={{ backgroundColor: "var(--brand-navy)" }} /><span className="text-base font-bold sm:text-lg">× QXO Partner Demo</span></div></header>
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-5 sm:py-8">
      <section className="grid gap-6 lg:grid-cols-[1fr_24rem] lg:items-start">
        <div className="space-y-4 lg:order-first"><div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold"><FlaskConical className="h-4 w-4 shrink-0 text-primary" />ISOLATED SIMULATION — NO REAL QXO ACTIONS</div><h1 className="font-display text-3xl font-bold sm:text-4xl">Your private QXO demo.</h1><p className="max-w-2xl text-muted-foreground sm:text-lg">Verify your work email to open a separate workspace with fictional customers and jobs. Returning reps use the same email.</p><ol className="space-y-2 text-sm">{["Enter your QXO corporate email.", "Open its expiring one-time link.", "Your fictional workspace opens automatically."].map((s, i) => <li key={s} className="flex items-center gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted font-bold text-primary">{i + 1}</span>{s}</li>)}</ol></div>
        <div className="order-first rounded-xl border border-border bg-card p-5 shadow-sm lg:order-last"><div className="mb-4 flex items-center gap-2"><MailCheck className="h-5 w-5 text-primary" /><h2 className="font-semibold">Verify your work email</h2></div>
          {checking ? <p className="text-sm text-muted-foreground">Checking for a verified sign-in…</p> : <form className="space-y-3" onSubmit={submit}><div><Label htmlFor="qxo-email">QXO corporate email</Label><Input id="qxo-email" type="email" autoComplete="email" placeholder="you@qxo.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></div><Button className="w-full" type="submit" disabled={busy}>{busy ? "Checking and sending…" : "Email me a secure sign-in link"}</Button></form>}
          {message && <p role="status" className={`mt-3 rounded-md p-3 text-sm ${sent ? "bg-muted" : "bg-destructive/10 text-destructive"}`}>{message}</p>}
          {message && !checking && !sent && <Button variant="ghost" size="sm" onClick={() => { void supabase.auth.signOut(); setMessage(""); }}>Use a different login</Button>}
          <p className="mt-4 text-xs text-muted-foreground">Approval requires an exact Super Admin-approved email domain. Typing an address alone never grants access; the inbox link must verify successfully.</p>
        </div>
      </section>
      <details className="rounded-lg border border-border bg-card p-4"><summary className="cursor-pointer font-semibold">What you can try</summary><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{FEATURES.map((f) => <div key={f.t}><f.icon className="mb-2 h-5 w-5 text-primary" /><h2 className="text-sm font-semibold">{f.t}</h2><p className="text-sm text-muted-foreground">{f.d}</p></div>)}</div></details>
      <section className="flex gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" /><p>Demo safety: every rep receives a separate workspace and restricted demo sales role. Customers are fictional. No real charges, supplier orders, emails, texts or phone calls can happen from the demo. Jackie inbound and outbound scenarios are simulated.</p></section>
      <section className="text-sm"><h2 className="font-semibold">SRS or ABC partner?</h2><p className="text-muted-foreground">Use the separate supplier-code entry for single-use or team training codes. <Link className="text-primary underline" to="/sandbox/redeem">Open supplier sandbox code entry</Link>. This is not required for normal CRM access.</p></section>
    </main>
  </div>;
}
