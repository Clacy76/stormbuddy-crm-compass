import { createFileRoute, Link } from "@tanstack/react-router";
import { CloudLightning, Ruler, FileText, Package, Bot, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/stormbuddy-logo-cropped.png";

export const Route = createFileRoute("/qxo-demo")({
  head: () => ({ meta: [
    { title: "StormBuddy × QXO Partner Demo" },
    { name: "description", content: "Welcome QXO reps: explore StormBuddy's roofing CRM with fictional customers, storm tools, measurements and simulated QXO ordering." },
    { property: "og:title", content: "StormBuddy × QXO Partner Demo" },
    { property: "og:description", content: "A private hands-on StormBuddy demo for QXO partner reps." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Welcome,
});

const FEATURES = [
  { icon: CloudLightning, t: "Storm Center & canvassing", d: "Live public NOAA radar, hail swaths and where-to-knock lists." },
  { icon: Ruler, t: "Roof measurement", d: "Measure from an address (demo uses labeled sample roofs)." },
  { icon: FileText, t: "Estimates & proposals", d: "Build proposals inside the lead and print to PDF." },
  { icon: Package, t: "QXO materials ordering", d: "Draft a job order; sending is simulated with a DEMO- number." },
  { icon: Bot, t: "Stormy AI", d: "Ask about the pipeline or book an appointment (30 messages/day)." },
];

function Welcome() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="bg-sidebar text-sidebar-foreground"><div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-5"><img src={logo} alt="StormBuddy" className="h-10 w-auto" /><span className="text-lg font-bold">× QXO Partner Demo</span></div></header>
      <main className="mx-auto max-w-5xl space-y-10 px-5 py-10">
        <section className="space-y-4"><h1 className="font-display text-4xl font-bold">Welcome, QXO team.</h1>
          <p className="max-w-2xl text-lg text-muted-foreground">Try StormBuddy the way your roofing customers will use it — with your own private demo company full of fictional homeowners and jobs.</p>
          <ol className="grid gap-3 sm:grid-cols-3">{["Create a new StormBuddy login (use a fresh email, not a real company account).", "When asked to set up a company, enter your demo code (QXO-, SRS- or ABC-) in the invite box.", "Follow the guided tour. Use Reset demo any time to start over."].map((s, i) => <li key={s} className="rounded-lg border border-border bg-card p-4 text-sm"><span className="mb-2 block text-2xl font-bold text-primary">{i + 1}</span>{s}</li>)}</ol>
          <Button asChild size="lg"><Link to="/auth">Sign in or create login</Link></Button>
        </section>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{FEATURES.map((f) => <div key={f.t} className="rounded-lg border border-border bg-card p-4"><f.icon className="mb-2 h-6 w-6 text-primary" /><h2 className="font-semibold">{f.t}</h2><p className="text-sm text-muted-foreground">{f.d}</p></div>)}</section>
        <section className="flex gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" /><p>Demo safety: all customers are fictional. No real charges, supplier orders, emails or texts can happen from a demo login, and demo logins can't see any real StormBuddy customer.</p></section>
      </main>
    </div>
  );
}
