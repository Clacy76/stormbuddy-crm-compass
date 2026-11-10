import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { FlaskConical, Compass, MessageSquarePlus, RotateCcw, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

export const TOUR = [
  { to: "/dashboard", title: "Command Center", body: "Today's pipeline, storm alerts and quick actions — all fictional demo customers." },
  { to: "/dashboard/storm", title: "Storm Center", body: "Real public NOAA radar, hail swaths and alerts. Click an alert to zoom to the affected area." },
  { to: "/dashboard/canvassing", title: "Canvassing", body: "\"Show me where to knock\" finds hail-hit neighborhoods and claim deadlines." },
  { to: "/dashboard/measurements", title: "Measure a roof", body: "Pick a lead and measure. In the demo you get a labeled sample roof — no paid lookup." },
  { to: "/dashboard/leads", title: "Proposals", body: "Open a lead and build a proposal with real roof quantities, pricing and print/PDF." },
  { to: "/dashboard/phone-demo", title: "AI Phone Center demo", body: "Try the Inbound Receptionist and Jackie Outbound with simulated calls. No real phone calls are placed." },
  { to: "/dashboard/qxo", title: "QXO materials order", body: "Draft a QXO order from the job. Sending is simulated and returns a DEMO- order number." },
] as const;

/** Shown only to QXO partner demo accounts. The server and database enforce the actual limits. */
export function SandboxBanner() {
  const { active, userId } = useCompany();
  const [demo, setDemo] = useState(false);
  const [partner, setPartner] = useState("QXO");
  const [tour, setTour] = useState<number | null>(null);
  const [fb, setFb] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const last = useRef("");
  const log = (event: string, detail: Record<string, unknown> = {}) => void supabase.from("sandbox_events").insert({ user_id: userId, company_id: active.companyId, event, detail: detail as never });

  useEffect(() => { void supabase.from("sandbox_users").select("company_id, partner").eq("user_id", userId).maybeSingle().then(({ data }) => {
    if (data?.partner) setPartner(data.partner);
    const on = data?.company_id === active.companyId; setDemo(on);
    if (on && !localStorage.getItem("sb-demo-tour-seen")) { localStorage.setItem("sb-demo-tour-seen", "1"); setTour(0); }
  }); }, [userId, active.companyId]);
  useEffect(() => { if (demo && path !== last.current) { last.current = path; log("page", { path }); } }, [demo, path]);
  if (!demo) return null;

  const reset = async () => {
    if (!confirm("Reset all demo data back to the starting sample customers? Your changes in this demo will be removed.")) return;
    const { error } = await supabase.rpc("reset_sandbox_company", { _company: active.companyId });
    if (error) return void toast.error(error.message);
    toast.success("Demo reset — reloading sample data"); setTimeout(() => location.assign("/dashboard"), 600);
  };
  const step = tour === null ? null : TOUR[tour];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
        <FlaskConical className="h-4 w-4 text-primary" />
        <span className="font-semibold">{partner} Partner Demo</span>
        <span className="text-muted-foreground">Fictional customers. Nothing is charged, emailed, texted or ordered.</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setTour(0)}><Compass />Guided tour</Button>
          <Button size="sm" variant="outline" asChild><Link to="/dashboard/phone-demo">AI Phone demo</Link></Button>
          <Button size="sm" variant="outline" onClick={() => setFb(true)}><MessageSquarePlus />Feedback / refer</Button>
          <Button size="sm" variant="outline" onClick={() => void reset()}><RotateCcw />Reset demo</Button>
        </div>
      </div>
      {step && tour !== null && (
        <div className="fixed bottom-40 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card p-4 shadow-lg sm:bottom-4 sm:right-28">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground"><span>Step {tour + 1} of {TOUR.length}</span><button aria-label="Close tour" onClick={() => setTour(null)}><X className="h-4 w-4" /></button></div>
          <h3 className="font-semibold">{step.title}</h3><p className="mb-3 text-sm text-muted-foreground">{step.body}</p>
          <div className="flex justify-between gap-2">
            <Button size="sm" variant="outline" asChild><Link to={step.to}>Open</Link></Button>
            <Button size="sm" onClick={() => { log("tour_step", { step: tour + 1 }); if (tour + 1 >= TOUR.length) { log("tour_done"); setTour(null); toast.success("Tour complete"); } else setTour(tour + 1); }}>{tour + 1 >= TOUR.length ? "Finish" : "Next"}</Button>
          </div>
        </div>
      )}
      <FeedbackDialog open={fb} onOpenChange={setFb} companyId={active.companyId} userId={userId} />
    </>
  );
}

function FeedbackDialog({ open, onOpenChange, companyId, userId }: { open: boolean; onOpenChange: (o: boolean) => void; companyId: string; userId: string }) {
  const [rating, setRating] = useState(5); const [msg, setMsg] = useState("");
  const [rn, setRn] = useState(""); const [rc, setRc] = useState(""); const [rx, setRx] = useState("");
  const send = async () => {
    const rows = [] as { kind: "feedback" | "referral"; [k: string]: unknown }[];
    if (msg.trim()) rows.push({ kind: "feedback", rating, message: msg.trim().slice(0, 2000) });
    if (rn.trim()) rows.push({ kind: "referral", referral_name: rn.trim().slice(0, 120), referral_company: rc.trim().slice(0, 120), referral_contact: rx.trim().slice(0, 160) });
    if (!rows.length) return void toast.error("Add feedback or a referral");
    const { error } = await supabase.from("sandbox_feedback").insert(rows.map((r) => ({ ...r, user_id: userId, company_id: companyId })) as never);
    if (error) return void toast.error(error.message);
    toast.success("Thanks — sent to the StormBuddy team"); setMsg(""); setRn(""); setRc(""); setRx(""); onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Feedback & referrals</DialogTitle></DialogHeader>
      <div className="grid gap-3">
        <label className="text-sm">How useful is StormBuddy for your roofers? <select className="ml-2 rounded border border-border bg-background px-2 py-1" value={rating} onChange={(e) => setRating(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <Textarea aria-label="Feedback" placeholder="What worked, what's missing?" maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} />
        <p className="text-sm font-medium">Know a roofer who'd want this?</p>
        <Input aria-label="Referral name" placeholder="Name" maxLength={120} value={rn} onChange={(e) => setRn(e.target.value)} />
        <Input aria-label="Referral company" placeholder="Roofing company" maxLength={120} value={rc} onChange={(e) => setRc(e.target.value)} />
        <Input aria-label="Referral contact" placeholder="Phone or email (shared with their OK)" maxLength={160} value={rx} onChange={(e) => setRx(e.target.value)} />
        <p className="text-xs text-muted-foreground">We won't contact anyone automatically.</p>
        <Button onClick={() => void send()}>Send</Button>
      </div>
    </DialogContent></Dialog>
  );
}
