import { createFileRoute, Link } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppearanceSettings } from "@/components/app/AppearanceSettings";
import { StormyAvatarPicker } from "@/components/app/StormyAvatarPicker";
import { StormyVoicePicker } from "@/components/app/StormyVoicePicker";
import { TeamInvites } from "@/components/app/TeamInvites";
import { ProposalReplyToSettings } from "@/components/app/ProposalReplyToSettings";
import { ProfileSettings } from "@/components/app/ProfileSettings";
import { useCompany } from "@/lib/company";
import { usePerms } from "@/lib/dash-role";

export const Route = createFileRoute("/_authenticated/dashboard/admin")({
  head: () => ({ meta: [
    { title: "Settings — StormBuddy" },
    { name: "description", content: "Manage Company Profile, My Profile, appearance, team, seats and integrations in StormBuddy." },
    { property: "og:title", content: "Settings — StormBuddy" },
    { property: "og:description", content: "Manage Company Profile, My Profile, appearance, team, seats and integrations in StormBuddy." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Admin,
});

const integrations = ["SRS Distribution", "ABC Supply", "QXO", "NOAA storm reports"];

function Admin() {
  const { active } = useCompany();
  const canManageSettings = usePerms()("admin") !== "none";

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ProfileSettings />
      <StormyAvatarPicker />
      <StormyVoicePicker />
      <Card id="appearance" className="scroll-mt-20">
        <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
        <CardContent><AppearanceSettings /></CardContent>
      </Card>
      <ProposalReplyToSettings />
      {canManageSettings && <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Team & seats</CardTitle><p className="text-xs text-muted-foreground">{active.isSandbox ? "Sandbox teammates join this same isolated workspace. Any valid email domain is accepted; no paid seats are used." : "Live company members, pending invitations and synced billing entitlements."}</p></CardHeader>
        <CardContent><TeamInvites /></CardContent>
      </Card>}
      {canManageSettings && <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Integrations</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {integrations.map((integration) => <div key={integration} className="flex items-center justify-between rounded-lg border border-border p-3"><span className="text-sm font-medium">{integration}</span><span className="text-xs text-muted-foreground">Managed in its workspace</span></div>)}
          <div className="sm:col-span-2"><Button asChild variant="outline"><Link to="/dashboard/integrations">Open integration settings</Link></Button><p className="mt-2 text-xs text-muted-foreground">Current connection status and authorization controls stay on each integration's own page.</p></div>
        </CardContent>
      </Card>}
    </div>
  );
}
