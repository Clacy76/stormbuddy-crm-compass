import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Mail, RefreshCw, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCompany } from "@/lib/company";
import { ROLES, type DashRole } from "@/lib/dashboard-layout";
import { createTeamInvite, getTeamOverview, resendTeamInvite, revokeTeamInvite } from "@/lib/team.functions";
import { canManageCompanyMembers, deliveryLabel, pendingSeatReservations, teamInviteLink, teamInviteStatus, type TeamInvite, type TeamOverview } from "@/lib/team-invites";

type InviteResult = { link: string; invite: { code: string }; delivery: { status: string; note: string } };

/** Live company members, seat usage and email-bound invitations. No sample people or billing counts. */
export function TeamInvites({ showMembers = true }: { showMembers?: boolean }) {
  const { active, userId } = useCompany();
  const loadFn = useServerFn(getTeamOverview);
  const createFn = useServerFn(createTeamInvite);
  const resendFn = useServerFn(resendTeamInvite);
  const revokeFn = useServerFn(revokeTeamInvite);
  const [data, setData] = useState<TeamOverview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<DashRole>("sales");
  const [busy, setBusy] = useState("");
  const [latest, setLatest] = useState<InviteResult | null>(null);
  const requestGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++requestGeneration.current;
    setLoadError("");
    try {
      const result = await loadFn({ data: { companyId: active.companyId } });
      if (generation === requestGeneration.current) setData(result);
    } catch (error) {
      if (generation === requestGeneration.current) setLoadError(error instanceof Error ? error.message : "Could not load the team");
    }
  }, [active.companyId, loadFn]);
  useEffect(() => {
    setData(null); setLatest(null); setEmail(""); setLoadError("");
    void load();
  }, [load]);

  const run = async (kind: "create" | "resend", code?: string) => {
    setBusy(kind + (code ?? ""));
    try {
      const result = kind === "create"
        ? await createFn({ data: { companyId: active.companyId, email, role } })
        : await resendFn({ data: { code: code ?? "" } });
      setLatest(result);
      if (result.delivery.status === "sent") toast.success(kind === "create" ? "Invitation saved; email accepted by sender" : "New invitation saved; email accepted by sender");
      else toast.warning("Invitation saved, but no email went out. Copy the invitation link below and send it yourself.");
      if (kind === "create") setEmail("");
      await load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Invitation could not be saved"); }
    finally { setBusy(""); }
  };

  const revoke = async (invite: TeamInvite) => {
    if (!window.confirm(`Revoke the invitation for ${invite.email ?? "this legacy code"}?`)) return;
    setBusy(`revoke${invite.code}`);
    try { await revokeFn({ data: { code: invite.code } }); toast.success("Invitation revoked"); await load(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Invitation could not be revoked"); }
    finally { setBusy(""); }
  };

  const copy = async (link: string) => {
    try { await navigator.clipboard.writeText(link); toast.success("Invitation link copied"); return; } catch { /* fall back below */ }
    // Fallback for browsers/frames that block the Clipboard API.
    const area = document.createElement("textarea");
    area.value = link; area.setAttribute("readonly", ""); area.style.position = "fixed"; area.style.opacity = "0";
    document.body.appendChild(area); area.select();
    const ok = document.execCommand("copy"); area.remove();
    if (ok) toast.success("Invitation link copied");
    else toast.error("Your browser blocked copying. Select the link shown below and copy it manually.");
  };

  if (loadError) return <div className="space-y-3"><p className="text-sm text-destructive">{loadError}</p><Button variant="outline" onClick={() => void load()}>Try again</Button></div>;
  if (!data) return <p className="py-4 text-sm text-muted-foreground">Loading your company team…</p>;
  const pending = pendingSeatReservations(data.invites);
  const isOwner = active.role === "owner";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{data.members.length} active {data.members.length === 1 ? "member" : "members"}</Badge>
        <Badge variant="outline">{pending} pending</Badge>
        <span className="text-xs text-muted-foreground">{data.isSandbox
          ? "Sandbox teammates do not reserve or consume paid CRM seats."
          : data.seatLimit == null
            ? "No live seat limit has been synced from billing."
            : `${data.members.length} of ${data.seatLimit} seats used · ${Math.max(0, data.seatLimit - data.members.length - pending)} unreserved`}</span>
      </div>

      {showMembers && <div className="space-y-2">
        <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Team members</h3><Button asChild size="sm" variant="ghost"><Link to="/dashboard/members">Manage roles & teams</Link></Button></div>
        {data.members.length === 0 ? <p className="text-sm text-muted-foreground">No company members yet.</p> : data.members.map((member) => (
          <div key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-sm">
            <span className="min-w-0"><strong>{member.name}</strong>{member.user_id === userId ? " (you)" : ""}<span className="block break-all text-xs text-muted-foreground">{member.email}</span></span>
            <span className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{ROLES.find((item) => item.id === member.role)?.label ?? member.role}</span><Badge variant="success">Active</Badge></span>
          </div>
        ))}
      </div>}

      {data.canManage && canManageCompanyMembers(active.role) ? <>
        <form className="space-y-3 border-t border-border pt-4" onSubmit={(event) => { event.preventDefault(); void run("create"); }}>
          <h3 className="text-sm font-semibold">Invite teammate</h3>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
            <div><Label htmlFor={`invite-email-${active.companyId}`}>Work email</Label><Input id={`invite-email-${active.companyId}`} type="email" autoComplete="off" required maxLength={320} placeholder="teammate@company.com" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
            <div><Label htmlFor={`invite-role-${active.companyId}`}>Company role</Label><select id={`invite-role-${active.companyId}`} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={role} onChange={(event) => setRole(event.target.value as DashRole)}>{ROLES.filter((item) => isOwner || item.id !== "owner").map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div>
          </div>
          <Button type="submit" disabled={Boolean(busy) || !email.trim()}><UserPlus />{busy === "create" ? "Saving invitation…" : "Invite teammate"}</Button>
          <p className="text-xs text-muted-foreground">{data.isSandbox ? "Any valid email domain is welcome. Acceptance adds the person to this same isolated sandbox with the selected role; it never creates a paid seat or live supplier access. " : ""}The link expires in 14 days, works once, and only the confirmed invited email can accept it. Creating an invitation does not prove email delivery.</p>
        </form>

        {latest && <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
          <p>{latest.delivery.note}</p>
          <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void copy(teamInviteLink(latest.invite.code))}><Copy />Copy invitation link</Button><span className="break-all text-xs text-muted-foreground">{teamInviteLink(latest.invite.code)}</span></div>
        </div>}

        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Invitations</h3>
          {data.invites.length === 0 ? <p className="text-sm text-muted-foreground">No invitations yet.</p> : data.invites.map((invite) => {
            const status = teamInviteStatus(invite);
            const canResend = status === "pending" || status === "expired";
            return <div key={`${invite.code}-${invite.created_at}`} className="space-y-2 rounded-lg border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0"><p className="break-all font-medium">{invite.email ?? "Legacy invitation · no email binding"}</p><p className="text-xs text-muted-foreground">{ROLES.find((item) => item.id === invite.role)?.label ?? invite.role} · expires {new Date(invite.expires_at).toLocaleDateString()}</p></div>
                <Badge variant={status === "accepted" ? "success" : status === "pending" ? "warning" : "outline"}>{status}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{deliveryLabel(invite.delivery_status)}{invite.delivery_note ? ` · ${invite.delivery_note}` : ""}</p>
              {(status === "pending" || status === "expired") && <div className="flex flex-wrap gap-2">
                {invite.email && <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void run("resend", invite.code)}><RefreshCw />{busy === `resend${invite.code}` ? "Creating new link…" : canResend ? "Resend" : "Resend"}</Button>}
                {status === "pending" && invite.email && <Button size="sm" variant="outline" onClick={() => void copy(teamInviteLink(invite.code))}><Copy />Copy link</Button>}
                <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => void revoke(invite)}><X />Revoke</Button>
              </div>}
            </div>;
          })}
        </div>
      </> : <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground"><Mail className="mr-2 inline h-4 w-4" />Only an owner or company administrator can manage invitations.</p>}
    </div>
  );
}
