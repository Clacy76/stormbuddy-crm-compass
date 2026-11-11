import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { AppearanceSettings } from "@/components/app/AppearanceSettings";
import { StormyAvatarPicker } from "@/components/app/StormyAvatarPicker";
import { StormyVoicePicker } from "@/components/app/StormyVoicePicker";

export const Route = createFileRoute("/_authenticated/dashboard/admin")({
  head: () => ({ meta: [
    { title: "Settings — StormBuddy Demo" },
    { name: "description", content: "Preview StormBuddy company branding, sample team seats and disconnected integrations." },
    { property: "og:title", content: "Settings — StormBuddy Demo" },
    { property: "og:description", content: "Preview StormBuddy company branding, sample team seats and disconnected integrations." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Admin,
});

const team = [
  { n: "Jamie Ortiz", r: "Sales rep", s: "Active" }, { n: "Alex Chen", r: "Sales rep", s: "Active" },
  { n: "Dana Price", r: "Commercial lead", s: "Active" }, { n: "Sam Patel", r: "Canvasser", s: "Invited" }, { n: "Follow-up Agent", r: "Assistant agent", s: "Active" },
];
const integrations = ["SRS Distribution", "ABC Supply", "QXO", "NOAA storm reports"];

function Admin() {
  const [brand, setBrand] = useState("Demo Roofing Co.");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <StormyAvatarPicker />
      <StormyVoicePicker />
      <Card id="appearance" className="scroll-mt-20">
        <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
        <CardContent><AppearanceSettings /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Brand</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div><Label htmlFor="b">Company name</Label><Input id="b" value={brand} onChange={(e) => setBrand(e.target.value)} /></div>
          <div className="flex items-center gap-3 rounded-xl bg-storm p-4"><span className="grid h-10 w-10 place-items-center rounded-lg bg-electric font-display font-bold text-primary-foreground">{brand.slice(0, 2).toUpperCase()}</span><span className="font-display font-bold text-navy-foreground">{brand}</span><Badge variant="demo" className="ml-auto">Preview</Badge></div>
          <Button onClick={() => toast.success("Brand saved locally (demo)")}>Save</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Team & seats</CardTitle><p className="text-xs text-muted-foreground">5 of 6 seats used · illustrative billing</p></CardHeader>
        <CardContent className="space-y-2">
          {team.map((t) => <div key={t.n} className="flex items-center justify-between rounded-lg border border-border p-2.5 text-sm"><span><strong>{t.n}</strong> · {t.r}</span><Badge variant={t.s === "Active" ? "success" : "warning"}>{t.s}</Badge></div>)}
          <Button variant="outline" className="w-full" onClick={() => toast("Invite flow is not connected in this demo")}>Invite teammate</Button>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Integrations</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {integrations.map((i) => <div key={i} className="flex items-center justify-between rounded-lg border border-border p-3"><span className="text-sm font-medium">{i}</span><span className="flex items-center gap-2 text-xs text-muted-foreground">Not connected <Switch disabled /></span></div>)}
          <p className="text-xs text-muted-foreground sm:col-span-2">Connect integrations from their own pages (QuickBooks, Buddy Scope, QXO). Only connected services appear as active.</p>
        </CardContent>
      </Card>
    </div>
  );
}
