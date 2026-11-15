import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck, UserCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { listPlatformAdmins, managePlatformAccess, reconcilePlatformAccess, revokePlatformInvite } from "@/lib/platform-admin.functions";
import { platformInviteStatus } from "@/lib/platform-admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/super-admin_/access-requests")({
  head: () => ({ meta: [
    { title: "Access Requests & Partner Access — StormBuddy" },
    { name: "description", content: "Review company requests and partner administrator access." },
    { property: "og:title", content: "Access Requests & Partner Access — StormBuddy" },
    { property: "og:description", content: "Protected company and partner access approval queue." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Requests,
});

function Requests() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const manage = useServerFn(managePlatformAccess);
  const revokeInvite = useServerFn(revokePlatformInvite);
  const reconcile = useServerFn(reconcilePlatformAccess);
  const isAdmin = useQuery({ queryKey: ["access-req", "is-admin"], queryFn: async () => { const { data } = await supabase.rpc("is_super_admin"); return !!data; } });
  const list = useQuery({ enabled: !!isAdmin.data, queryKey: ["access-req", "list"], queryFn: async () => {
    const { data, error } = await supabase.from("crm_access_requests").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) throw error; return data;
  } });
  const partners = useQuery({ enabled: !!isAdmin.data, queryKey: ["platform-admins"], queryFn: () => listPlatformAdmins() });

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["access-req", "list"] }),
      qc.invalidateQueries({ queryKey: ["platform-admins"] }),
      qc.invalidateQueries({ queryKey: ["platform-overview"] }),
    ]);
  };
  const run = async (key: string, action: () => Promise<unknown>, message: string) => {
    setBusy(key);
    try { await action(); toast.success(message); await refresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Access could not be updated"); }
    finally { setBusy(null); }
  };
  const decide = async (id: string, approve: boolean) => {
    if (!confirm(approve ? "Approve and create this company with the requester as owner?" : "Reject this company request?")) return;
    await run(id, async () => {
      const { error } = await supabase.rpc("decide_crm_access", { _id: id, _approve: approve, _note: notes[id] ?? "" });
      if (error) throw error;
    }, approve ? "Company approved and created" : "Company request rejected");
  };
  const changeRole = (email: string, role: "super_admin" | "partner" | "revoke") => {
    if (role === "revoke" && !confirm(`Revoke platform access for ${email}?`)) return;
    void run(`role-${email}`, () => manage({ data: { email, role } }), role === "revoke" ? "Platform access revoked" : "Platform access updated");
  };

  if (isAdmin.isPending) return <p className="p-6 text-sm text-muted-foreground">Checking access…</p>;
  if (!isAdmin.data) return <div className="mx-auto max-w-lg p-8"><ShieldCheck className="mb-4 h-10 w-10 text-muted-foreground" /><h1 className="text-2xl font-bold">Platform admin required</h1><Button asChild variant="outline" className="mt-4"><Link to="/dashboard">Back to CRM</Link></Button></div>;

  const admins = partners.data?.admins ?? [];
  const invites = partners.data?.invites ?? [];
  const pendingInvites = invites.filter((invite) => platformInviteStatus(invite) === "pending");
  const companyPending = list.data?.filter((request) => request.status === "pending").length ?? 0;
  const visibleInvites = invites.filter((invite) => ["pending", "accepted"].includes(platformInviteStatus(invite))).slice(0, 20);

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm"><Link to="/super-admin"><ArrowLeft />Super Admin</Link></Button>
        <Button asChild variant="outline" size="sm"><Link to="/super-admin/admins">Grant or invite a partner</Link></Button>
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold">Access Requests & Partner Access</h1>{companyPending + pendingInvites.length > 0 && <Badge>{companyPending + pendingInvites.length} pending</Badge>}</div>
        <p className="mt-1 text-sm text-muted-foreground">Platform roles and company ownership are separate. Approving a company never grants platform administration; approving a partner never creates a company or supplier account.</p>
      </div>

      <section className="space-y-4 rounded-lg border border-border bg-card p-5" aria-labelledby="partner-access-title">
        <div className="flex items-center gap-2"><UserCheck className="h-5 w-5 text-primary" /><h2 id="partner-access-title" className="text-xl font-bold">Partner & administrator access</h2>{pendingInvites.length > 0 && <Badge>{pendingInvites.length} pending</Badge>}</div>
        <div className="space-y-2">
          <h3 className="font-semibold">Assigned roles</h3>
          {partners.isPending ? <p className="text-sm text-muted-foreground">Loading verified roles…</p> : admins.map((admin) => (
            <div key={admin.user_id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 text-sm">
              <div><p className="font-semibold">{admin.display_name || "Verified account"} <Badge variant="secondary">ASSIGNED</Badge></p><p>{admin.email}</p><p className="text-xs text-muted-foreground">Granted role: {admin.role} · {new Date(admin.granted_at).toLocaleString()}</p></div>
              {!admin.is_owner && admin.user_id !== partners.data?.me && <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy === `role-${admin.email}`} onClick={() => changeRole(admin.email, admin.role === "super_admin" ? "partner" : "super_admin")}>{admin.role === "super_admin" ? "Change to partner" : "Make super admin"}</Button>
                <Button size="sm" variant="destructive" disabled={busy === `role-${admin.email}`} onClick={() => changeRole(admin.email, "revoke")}>Revoke</Button>
              </div>}
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <h3 className="font-semibold">Administrator invitations</h3>
          {visibleInvites.length === 0 && <p className="text-sm text-muted-foreground">No administrator invitations.</p>}
          {visibleInvites.map((invite) => {
            const status = platformInviteStatus(invite);
            const alreadyAssigned = admins.some((admin) => admin.user_id === invite.user_id);
            return <div key={invite.id} className="rounded-md border border-border p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-semibold">{invite.display_name || (invite.verified ? "Verified account" : status === "pending" ? "Invitation pending" : "Administrator invitation")}</p><p>{invite.email}</p></div>
                <Badge variant={status === "pending" ? "default" : "secondary"}>{alreadyAssigned ? "ASSIGNED" : status.toUpperCase()}</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Requested role: {invite.role} · Expires {new Date(invite.expires_at).toLocaleString()}</p>
              {status === "pending" && !alreadyAssigned && <p className="mt-2 text-sm">{invite.verified ? "Verified login found. The owner can grant the requested role now." : "No verified account exists for this exact email. Invitation acceptance is still required; no role is assigned yet."}</p>}
              {status === "pending" && <div className="mt-3 flex flex-wrap gap-2">
                {invite.verified && invite.user_id && !alreadyAssigned && <Button size="sm" disabled={busy === `role-${invite.email}`} onClick={() => changeRole(invite.email, invite.role as "super_admin" | "partner")}>Approve verified partner</Button>}
                <Button size="sm" variant="outline" disabled={busy === invite.id} onClick={() => { if (confirm(`Reject and revoke the invitation for ${invite.email}?`)) void run(invite.id, () => revokeInvite({ data: { id: invite.id } }), "Invitation rejected and revoked"); }}>Reject invitation</Button>
              </div>}
            </div>;
          })}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="company-requests-title">
        <h2 id="company-requests-title" className="text-xl font-bold">Company access requests</h2>
        <p className="text-sm text-muted-foreground">New sign-ups get no company or CRM data until approved here, invited by a company, or provisioned by verified billing. An assigned partner's old duplicate request can be withdrawn without creating a company.</p>
        {list.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : !list.data?.length ? <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">No requests yet.</p> : (
          <div className="grid gap-3">{list.data.map((request) => {
            const assigned = admins.find((admin) => admin.user_id === request.user_id);
            const name = assigned?.display_name || invites.find((invite) => invite.user_id === request.user_id)?.display_name;
            return <div key={request.id} className="rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-semibold">{name || request.email}</p><p className="text-sm">{request.company_name} · requested company owner</p><p className="text-sm text-muted-foreground">{request.email} · {new Date(request.created_at).toLocaleString()}</p></div>
                <Badge variant={request.status === "pending" ? "default" : "secondary"}>{request.status}</Badge>
              </div>
              {assigned && <p className="mt-2 text-sm">Platform role already <strong>ASSIGNED: {assigned.role}</strong>. No company approval is needed for platform administration.</p>}
              {request.note && <p className="mt-2 text-sm">{request.note}</p>}
              {request.status === "pending" && assigned ? <Button className="mt-3" variant="outline" disabled={busy === request.user_id} onClick={() => void run(request.user_id, () => reconcile({ data: { userId: request.user_id } }), "Duplicate company request withdrawn; platform role unchanged")}>Clear duplicate pending request</Button> : request.status === "pending" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Input className="max-w-sm" aria-label="Decision note" placeholder="Decision note (optional, shown to requester)" value={notes[request.id] ?? ""} onChange={(event) => setNotes({ ...notes, [request.id]: event.target.value })} />
                  <Button disabled={busy === request.id} onClick={() => void decide(request.id, true)}>Approve company</Button>
                  <Button variant="outline" disabled={busy === request.id} onClick={() => void decide(request.id, false)}>Reject</Button>
                </div>
              ) : request.decision_note ? <p className="mt-2 text-xs text-muted-foreground">Note: {request.decision_note}</p> : null}
            </div>;
          })}</div>
        )}
      </section>

      <section className="space-y-1 border-t border-border pt-5"><h2 className="text-lg font-bold">Access audit</h2>{(partners.data?.audit ?? []).slice(0, 30).map((entry, index) => <p key={`${entry.at}-${index}`} className="text-xs text-muted-foreground">{new Date(entry.at).toLocaleString()} · {entry.action} · {entry.target_email ?? "—"}</p>)}</section>
    </div>
  );
}
