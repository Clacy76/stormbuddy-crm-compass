import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarPlus, ExternalLink, Link2, LogOut, Video } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useCompany } from "@/lib/company";
import { completeSalesMeetingConnect, createInstantSalesMeeting, createSalesMeeting, disconnectSalesMeetingHost, getSalesMeetingWorkspace, publishSalesMeeting, startSalesMeetingConnect } from "@/lib/sales-meeting.functions";
import { openMailOAuthWindow } from "@/lib/mail-oauth-window";
import { meetingConnectError, meetingProviderLabel, meetingsForBriefing, safeMeetingAuthorizationUrl, validateSalesMeeting, type MeetingProvider, type SalesMeetingInput, type SalesMeetingWorkspace } from "@/lib/sales-meetings";
import { Button } from "@/components/ui/button";
import { CollapseSection } from "@/components/app/CollapseSection";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type HostProvider = "microsoft_teams" | "zoom";

export function useSalesMeetingWorkspace(companyId: string, enabled = true) {
  const load = useServerFn(getSalesMeetingWorkspace);
  return useQuery({ queryKey: ["sales-meetings", companyId], queryFn: () => load({ data: { companyId } }), enabled: !!companyId && enabled, staleTime: 15_000 });
}

function AudienceFields({ workspace, input, setInput }: { workspace: SalesMeetingWorkspace; input: SalesMeetingInput; setInput: (input: SalesMeetingInput) => void }) {
  const managed = workspace.manageScope === "managed_teams";
  return <div className="space-y-3">
    <div><Label htmlFor="meeting-audience">Team recipients</Label><select id="meeting-audience" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={managed ? "team" : input.audience_type} disabled={managed} onChange={(event) => setInput({ ...input, audience_type: event.target.value as SalesMeetingInput["audience_type"], team_id: event.target.value === "team" ? workspace.teams[0]?.id ?? null : null, member_ids: [] })}><option value="company">Whole company</option><option value="team">Selected team</option><option value="members">Selected teammates</option></select></div>
    {(managed || input.audience_type === "team") && <div><Label htmlFor="meeting-team">Managed team</Label><select id="meeting-team" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={input.team_id ?? ""} onChange={(event) => setInput({ ...input, team_id: event.target.value || null })}><option value="">Choose a team</option>{workspace.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></div>}
    {!managed && input.audience_type === "members" && <fieldset className="max-h-40 space-y-1 overflow-auto rounded-md border border-border p-3"><legend className="px-1 text-xs font-semibold">Selected teammates</legend>{workspace.members.map((member) => <label key={member.user_id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={input.member_ids.includes(member.user_id)} onChange={() => setInput({ ...input, member_ids: input.member_ids.includes(member.user_id) ? input.member_ids.filter((id) => id !== member.user_id) : [...input.member_ids, member.user_id] })} />{member.name}</label>)}</fieldset>}
  </div>;
}

function HostConnections({ workspace, onChanged }: { workspace: SalesMeetingWorkspace; onChanged: () => Promise<void> }) {
  const { active } = useCompany();
  const [busy, setBusy] = useState<HostProvider | null>(null);
  const [connectError, setConnectError] = useState<{ provider: HostProvider; message: string } | null>(null);
  const start = useServerFn(startSalesMeetingConnect);
  const complete = useServerFn(completeSalesMeetingConnect);
  const disconnect = useServerFn(disconnectSalesMeetingHost);

  const connect = async (provider: HostProvider) => {
    const popup = openMailOAuthWindow();
    if (!popup) { toast.error("Allow popups to connect your host account."); return; }
    setBusy(provider); setConnectError(null);
    try {
      const { authorizationUrl, state } = await start({ data: { companyId: active.companyId, provider } });
      const providerUrl = safeMeetingAuthorizationUrl(provider, authorizationUrl);
      const completed = new Promise<string>((resolve, reject) => {
        let poll: number | undefined;
        const cleanup = () => { window.removeEventListener("message", onMessage); if (poll !== undefined) window.clearInterval(poll); };
        const onMessage = (event: MessageEvent) => {
          if (event.origin !== window.location.origin || event.source !== popup || event.data?.connectorId !== provider) return;
          if (provider === "zoom" && event.data?.state !== state) return;
          if (event.data?.type === "appUserConnectorOAuthFailed") { cleanup(); popup.close(); reject(new Error(`MEETING_OAUTH:${typeof event.data?.error === "string" ? event.data.error.slice(0, 120) : "oauth_failed"}`)); return; }
          if (event.data?.type !== "appUserConnectorOAuthComplete") return;
          if (typeof event.data.code !== "string" || !event.data.code) { cleanup(); reject(new Error(provider === "zoom" ? "Zoom returned no authorization code. No host account was saved." : "Offline access is not enabled on the Teams connector client. A workspace administrator must enable it before hosting can work.")); return; }
          cleanup(); resolve(event.data.code);
        };
        window.addEventListener("message", onMessage);
        poll = window.setInterval(() => { if (popup.closed) { cleanup(); reject(new Error("Connection window closed before completion.")); } }, 500);
      });
      popup.location.href = providerUrl;
      const code = await completed;
      const result = await complete({ data: { companyId: active.companyId, provider, state, code } });
      popup.close(); toast.success(`${result.accountLabel} connected for this company only.`); await onChanged();
    } catch (cause) {
      popup.close();
      const message = meetingConnectError(cause, provider);
      setConnectError({ provider, message }); toast.error(message);
    } finally { setBusy(null); }
  };

  const remove = async (provider: HostProvider) => {
    const label = meetingProviderLabel(provider);
    if (!window.confirm(`Disconnect this ${label} host account from this company?`)) return;
    setBusy(provider); setConnectError(null);
    try {
      const result = await disconnect({ data: { companyId: active.companyId, provider } });
      toast.success(result.providerRevoked ? `${label} access revoked and disconnected for this company.` : `${label}'s saved credentials were already invalid and have been removed from this company.`);
      await onChanged();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Disconnect failed";
      setConnectError({ provider, message }); toast.error(message);
    } finally { setBusy(null); }
  };

  return <div className="grid gap-3 md:grid-cols-2">{workspace.providers.map((provider) => <section key={provider.provider} className="rounded-lg border border-border/70 bg-card/60 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{meetingProviderLabel(provider.provider)}</h3><Badge variant={provider.connected ? "success" : "secondary"}>{provider.connected ? provider.reconnectRequired ? "Reconnect needed" : "Connected" : provider.configured ? "Not connected" : "Setup required"}</Badge></div>
    <p className="mt-2 text-xs text-muted-foreground">{provider.message}</p>
    {!provider.configured && <details className="mt-2 rounded-md border border-border bg-muted/30 p-2 text-xs text-muted-foreground"><summary className="cursor-pointer font-medium">Owner setup steps</summary><div className="mt-2 space-y-2">{provider.provider === "microsoft_teams" ? <>
      <p>1. In <a className="underline" href="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade" target="_blank" rel="noreferrer">Microsoft Entra → App registrations</a>, use an app that allows work or school accounts, with redirect URI <span className="break-all">https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback</span> and delegated permissions User.Read, OnlineMeetings.ReadWrite and offline_access. The existing Outlook app may be reused, but Outlook mail permissions do not include Teams meetings.</p>
      <p>2. In <a className="underline" href="https://lovable.dev/connectors?workspace=e62d6a48115008351407" target="_blank" rel="noreferrer">Lovable → Connectors</a>, open App User Connectors → Microsoft Teams, register that client with offline access, and link it to this CRM project.</p>
      <p>3. Some organizations require their Microsoft 365 administrator to grant consent. Each host then clicks Connect Teams here.</p></> : provider.provider === "google_meet" ? <>
      <p>1. Enable the Google Calendar API in the same Google project used for Gmail, add the calendar.events scope, and keep the redirect URI https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback.</p>
      <p>2. In Lovable workspace settings → App User Connectors → Google Calendar, register that client (allow offline access) and link it to this CRM project. Storm Buddy then needs a Google Meet hosting update before the button can open.</p>
      <p>3. While the Google app is in Testing, only its listed test users can connect.</p></> : <>
      <p>1. In the <a className="underline" href="https://marketplace.zoom.us/develop/create" target="_blank" rel="noreferrer">Zoom App Marketplace</a>, create a General OAuth app for individual users. Add the user-level scopes <b>user:read:user</b> and <b>meeting:write:meeting</b>; do not use account-level admin scopes or a Server-to-Server app.</p>
      <p>2. Set both the OAuth redirect URL and OAuth allow list to <span className="break-all">https://newlook.stormbuddy.co/api/oauth/meetings/return</span>.</p>
      <p>3. Save the app's credentials as ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET in Project Settings → Secrets. Then each authorized host clicks Connect Zoom here.</p></>}</div></details>}
    {provider.accountLabel && <p className="mt-2 text-sm font-medium">Host: {provider.accountLabel} · this company only</p>}
    {connectError?.provider === provider.provider && <p className="mt-2 text-xs text-destructive" role="alert">{connectError.message}</p>}
    <div className="mt-3 flex flex-wrap gap-2">{provider.provider !== "google_meet" && <Button type="button" size="sm" variant="outline" disabled={!provider.configured || !workspace.encryptionReady || busy !== null} onClick={() => void connect(provider.provider as HostProvider)}><Link2 className="h-4 w-4" />{busy === provider.provider ? "Opening…" : provider.connected ? `Reconnect ${provider.provider === "zoom" ? "Zoom" : "Teams"}` : `Connect ${provider.provider === "zoom" ? "Zoom" : "Teams"}`}</Button>}
      {provider.connected && <Button type="button" size="sm" variant="ghost" disabled={busy !== null} onClick={() => void remove(provider.provider as HostProvider)}><LogOut className="h-4 w-4" />Disconnect</Button>}</div>
  </section>)}</div>;
}

function localSchedule() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return { date: date.toISOString().slice(0, 10), start_time: "09:00", end_time: "09:30", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" };
}

export function SalesMeetingPanel({ companyId }: { companyId: string }) {
  const query = useSalesMeetingWorkspace(companyId); const queryClient = useQueryClient();
  const create = useServerFn(createSalesMeeting); const publish = useServerFn(publishSalesMeeting);
  const [showForm, setShowForm] = useState(false); const [busy, setBusy] = useState(false);
  const [input, setInput] = useState<SalesMeetingInput>(() => ({ provider: "microsoft_teams", title: "Sales team meeting", agenda: "", audience_type: "company", team_id: null, member_ids: [], manual_url: "", ...localSchedule() }));
  const workspace = query.data;
  useEffect(() => { if (workspace?.manageScope === "managed_teams") setInput((current) => ({ ...current, audience_type: "team", team_id: current.team_id ?? workspace.teams[0]?.id ?? null })); }, [workspace]);
  const reload = async () => { await queryClient.invalidateQueries({ queryKey: ["sales-meetings", companyId] }); };
  if (query.isError) return <section className="rounded-lg border border-destructive/30 bg-card p-4"><p className="text-sm text-destructive">Sales meetings could not be loaded.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => void query.refetch()}>Try again</Button></section>;
  if (!workspace) return <section className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">Loading sales meetings…</section>;
  if (workspace.manageScope === "none") return null;
  const selectedProvider = workspace.providers.find((provider) => provider.provider === input.provider);
  const providerReady = input.provider === "manual" || !!(selectedProvider?.connected && !selectedProvider.reconnectRequired);
  const submit = async () => {
    const errors = validateSalesMeeting(input); if (errors.length) { toast.error(errors[0]); return; }
    if (!providerReady) { toast.error(`Connect your own ${meetingProviderLabel(input.provider)} host account for this company first, or choose Manual link explicitly.`); return; }
    setBusy(true);
    try { await create({ data: { companyId, meeting: input } }); toast.success("Meeting draft saved. Nothing is visible to assigned staff until you publish it."); setShowForm(false); await reload(); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "Meeting could not be created"); }
    finally { setBusy(false); }
  };
  return <CollapseSection title="Virtual sales meetings" className="rounded-lg border border-border bg-card p-4" actions={<Button type="button" size="sm" onClick={() => setShowForm((value) => !value)}><CalendarPlus className="h-4 w-4" />{showForm ? "Close scheduler" : "Schedule meeting"}</Button>}>
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Each authorized host connects their own account for this company. No Curtis-wide or shared tenant host account is used.</p>
      <HostConnections workspace={workspace} onChanged={reload} />
      <p className="text-[11px] text-muted-foreground">Provider meetings use the host's account. This feature does not create calendar events or send calendar invitations; assigned staff receive the join link in Briefing only after Publish. Manual links are always labeled separately.</p>
      {showForm && <div className="space-y-4 rounded-lg border border-border/70 bg-muted/20 p-4">
        <div className="grid gap-3 md:grid-cols-2"><div><Label htmlFor="meeting-provider">Meeting source</Label><select id="meeting-provider" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={input.provider} onChange={(event) => setInput({ ...input, provider: event.target.value as MeetingProvider })}><option value="microsoft_teams">Microsoft Teams — real provider meeting</option><option value="zoom">Zoom — real provider meeting</option><option value="manual">Manual pasted link — clearly labeled</option></select></div><div><Label htmlFor="meeting-title">Title</Label><Input id="meeting-title" value={input.title} onChange={(event) => setInput({ ...input, title: event.target.value })} /></div></div>
        <div className="grid gap-3 md:grid-cols-4"><div><Label htmlFor="meeting-date">Date</Label><Input id="meeting-date" type="date" value={input.date} onChange={(event) => setInput({ ...input, date: event.target.value })} /></div><div><Label htmlFor="meeting-start">Start</Label><Input id="meeting-start" type="time" value={input.start_time} onChange={(event) => setInput({ ...input, start_time: event.target.value })} /></div><div><Label htmlFor="meeting-end">End</Label><Input id="meeting-end" type="time" value={input.end_time} onChange={(event) => setInput({ ...input, end_time: event.target.value })} /></div><div><Label htmlFor="meeting-timezone">Timezone</Label><Input id="meeting-timezone" value={input.timezone} onChange={(event) => setInput({ ...input, timezone: event.target.value })} /></div></div>
        <div><Label htmlFor="meeting-agenda">Agenda</Label><textarea id="meeting-agenda" className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={input.agenda} onChange={(event) => setInput({ ...input, agenda: event.target.value })} />{input.provider === "zoom" && <p className="mt-1 text-xs text-muted-foreground">Zoom agendas are limited to 2,000 characters.</p>}</div>
        <AudienceFields workspace={workspace} input={input} setInput={setInput} />
        {input.provider === "manual" && <div><Label htmlFor="manual-meeting-url">Manual HTTPS meeting link</Label><Input id="manual-meeting-url" type="url" placeholder="https://…" value={input.manual_url} onChange={(event) => setInput({ ...input, manual_url: event.target.value })} /><p className="mt-1 text-xs text-muted-foreground">This is only the link you paste. It is not represented as a newly created Zoom or Teams meeting.</p></div>}
        {!providerReady && <p className="text-xs text-muted-foreground">Connect {meetingProviderLabel(input.provider)} above before creating a real provider meeting.</p>}
        <Button type="button" disabled={busy || !providerReady} onClick={() => void submit()}><CalendarPlus className="h-4 w-4" />{busy ? "Creating…" : input.provider === "manual" ? "Save manual-link draft" : "Create provider meeting draft"}</Button>
      </div>}
      <div className="space-y-2">{workspace.meetings.length === 0 ? <p className="text-sm text-muted-foreground">No sales meetings created.</p> : workspace.meetings.map((meeting) => <article key={meeting.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 p-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{meeting.title}</h3><Badge variant={meeting.status === "published" ? "success" : "secondary"}>{meeting.status}</Badge><Badge variant="outline">{meetingProviderLabel(meeting.provider)}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: meeting.timezone }).format(new Date(meeting.starts_at))} · {meeting.timezone}</p>{meeting.agenda && <p className="mt-1 whitespace-pre-wrap text-xs">{meeting.agenda}</p>}</div><div className="flex flex-wrap gap-2">{meeting.status === "draft" && <Button type="button" size="sm" disabled={busy} onClick={() => { setBusy(true); void publish({ data: { companyId, meetingId: meeting.id } }).then(async () => { toast.success("Meeting published to assigned teammates in Briefing and the notification bell."); await reload(); }).catch((cause) => toast.error(cause instanceof Error ? cause.message : "Publish failed")).finally(() => setBusy(false)); }}>Publish</Button>}<Button asChild size="sm" variant="outline"><a href={meeting.join_url} target="_blank" rel="noreferrer">Open meeting<ExternalLink className="h-3.5 w-3.5" /></a></Button></div></article>)}</div>
    </div>
  </CollapseSection>;
}

export function SalesMeetingBriefing({ companyId }: { companyId: string }) {
  const query = useSalesMeetingWorkspace(companyId);
  const meetings = useMemo(() => query.data ? meetingsForBriefing(query.data.meetings, query.data.recipients, query.data.currentUserId, new Date()).slice(0, 3) : [], [query.data]);
  if (query.isError) return <div className="border-b border-border/50 px-4 py-3 text-xs text-destructive">Sales meetings could not be loaded. <button className="underline" onClick={() => void query.refetch()}>Try again</button></div>;
  if (!meetings.length) return null;
  return <div className="border-b border-border/50 px-4 py-3" aria-label="Sales meetings"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><Video className="h-4 w-4" />Sales meetings</p><ul className="mt-2 space-y-2">{meetings.map((meeting) => <li key={meeting.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-card/60 px-3 py-2"><div><p className="text-sm font-semibold">{meeting.title}</p><p className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: meeting.timezone }).format(new Date(meeting.starts_at))} · {meetingProviderLabel(meeting.provider)}</p></div><Button asChild size="sm"><a href={meeting.join_url} target="_blank" rel="noreferrer">Join sales meeting<ExternalLink className="h-3.5 w-3.5" /></a></Button></li>)}</ul></div>;
}

export function SalesMeetingAction({ displayedRole }: { displayedRole: string }) {
  const { active } = useCompany(); const allowed = ["owner", "admin", "sales_manager", "pm"].includes(displayedRole);
  const query = useSalesMeetingWorkspace(active.companyId, allowed); const create = useServerFn(createInstantSalesMeeting);
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [title, setTitle] = useState("Sales meeting"); const [agenda, setAgenda] = useState(""); const [teamId, setTeamId] = useState("");
  const [provider, setProvider] = useState<HostProvider>("microsoft_teams");
  if (!allowed) return null;
  const workspace = query.data; const managed = workspace?.manageScope === "managed_teams";
  const host = workspace?.providers.find((item) => item.provider === provider);
  const providerReady = !!(host?.connected && !host.reconnectRequired);
  const selectedTeam = teamId || workspace?.teams[0]?.id || "";
  const start = async () => {
    if (!workspace || !providerReady) { toast.error(`Connect your own ${meetingProviderLabel(provider)} host account for this company from Plan first.`); return; }
    setBusy(true);
    try { await create({ data: { companyId: active.companyId, provider, title, agenda, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", audience_type: managed ? "team" : "company", team_id: managed ? selectedTeam : null, member_ids: [] } }); toast.success(`Real ${meetingProviderLabel(provider)} meeting created and published to assigned teammates.`); setOpen(false); await query.refetch(); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : "Instant meeting could not be created"); }
    finally { setBusy(false); }
  };
  return <><Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><Video className="h-4 w-4" />Meet now</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Meet now with your own host account</DialogTitle><DialogDescription>This creates a real {meetingProviderLabel(provider)} meeting only after you choose Create & start. It never substitutes a manual URL.</DialogDescription></DialogHeader><div className="space-y-3">
    <div><Label htmlFor="instant-provider">Meeting provider</Label><select id="instant-provider" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={provider} onChange={(event) => setProvider(event.target.value as HostProvider)}><option value="microsoft_teams">Microsoft Teams</option><option value="zoom">Zoom</option></select></div>
    {!providerReady && <div className="rounded-md border border-border bg-muted/30 p-3 text-sm"><Badge variant="secondary">{host?.connected ? "Reconnect needed" : host?.configured ? "Not connected" : "Setup required"}</Badge><p className="mt-2 text-xs text-muted-foreground">{host?.message ?? "Loading host connection…"}</p><Button asChild size="sm" variant="outline" className="mt-3"><Link to="/dashboard/plan" onClick={() => setOpen(false)}>Open meeting setup</Link></Button></div>}
    <div><Label htmlFor="instant-title">Title</Label><Input id="instant-title" value={title} onChange={(event) => setTitle(event.target.value)} /></div>
    {managed && <div><Label htmlFor="instant-team">Managed team</Label><select id="instant-team" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedTeam} onChange={(event) => setTeamId(event.target.value)}>{workspace?.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></div>}
    <div><Label htmlFor="instant-agenda">Agenda</Label><textarea id="instant-agenda" className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={agenda} onChange={(event) => setAgenda(event.target.value)} /></div>
    <Button type="button" disabled={busy || !providerReady || !title.trim() || (managed && !selectedTeam)} onClick={() => void start()}><Video className="h-4 w-4" />{busy ? "Creating real meeting…" : "Create & start now"}</Button>
  </div></DialogContent></Dialog></>;
}
