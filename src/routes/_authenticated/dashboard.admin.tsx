import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AppearanceSettings } from "@/components/app/AppearanceSettings";
import { StormyAvatarPicker } from "@/components/app/StormyAvatarPicker";
import { StormyVoicePicker } from "@/components/app/StormyVoicePicker";
import { TeamInvites } from "@/components/app/TeamInvites";
import { ProposalReplyToSettings } from "@/components/app/ProposalReplyToSettings";
import { useCompany } from "@/lib/company";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/admin")({
  head: () => ({ meta: [
    { title: "Settings — StormBuddy" },
    { name: "description", content: "Manage your StormBuddy company name, appearance, team, seats and integrations." },
    { property: "og:title", content: "Settings — StormBuddy" },
    { property: "og:description", content: "Manage your StormBuddy company name, appearance, team, seats and integrations." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Admin,
});

const integrations = ["SRS Distribution", "ABC Supply", "QXO", "NOAA storm reports"];

function Admin() {
  const { active, refresh } = useCompany();
  const [brand, setBrand] = useState(active.name);
  const [saving, setSaving] = useState(false);
  useEffect(() => setBrand(active.name), [active.companyId, active.name]);
  const isOwner = active.role === "owner";

  const saveBrand = async () => {
    if (!brand.trim()) return;
    setSaving(true);
    const { error } = await supabase.from("companies").update({ name: brand.trim() }).eq("id", active.companyId);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Company name saved");
    await refresh();
  };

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
          <div><Label htmlFor="b">Company name</Label><Input id="b" value={brand} maxLength={200} disabled={!isOwner} onChange={(event) => setBrand(event.target.value)} /></div>
          <div className="flex items-center gap-3 rounded-xl bg-storm p-4"><span className="grid h-10 w-10 place-items-center rounded-lg bg-electric font-display font-bold text-primary-foreground">{brand.slice(0, 2).toUpperCase()}</span><span className="font-display font-bold text-navy-foreground">{brand}</span><Badge variant="secondary" className="ml-auto">Company</Badge></div>
          {isOwner ? <Button disabled={saving || !brand.trim() || brand.trim() === active.name} onClick={() => void saveBrand()}>{saving ? "Saving…" : "Save company name"}</Button> : <p className="text-xs text-muted-foreground">Only a company owner can change the company name.</p>}
        </CardContent>
      </Card>
      <ProposalReplyToSettings />
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Team & seats</CardTitle><p className="text-xs text-muted-foreground">{active.isSandbox ? "Sandbox teammates join this same isolated workspace. Any valid email domain is accepted; no paid seats are used." : "Live company members, pending invitations and synced billing entitlements."}</p></CardHeader>
        <CardContent><TeamInvites /></CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Integrations</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {integrations.map((integration) => <div key={integration} className="flex items-center justify-between rounded-lg border border-border p-3"><span className="text-sm font-medium">{integration}</span><span className="text-xs text-muted-foreground">Managed in its workspace</span></div>)}
          <div className="sm:col-span-2"><Button asChild variant="outline"><Link to="/dashboard/integrations">Open integration settings</Link></Button><p className="mt-2 text-xs text-muted-foreground">Current connection status and authorization controls stay on each integration's own page.</p></div>
        </CardContent>
      </Card>
    </div>
  );
}
