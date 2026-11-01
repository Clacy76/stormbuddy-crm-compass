import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { demoPageMeta } from "@/lib/page-meta";
import { useCompany } from "@/lib/company";
import { ROLES, type DashRole } from "@/lib/dashboard-layout";
import { PageHead, Panel } from "@/components/app/P2";
import { ACTIONS, AREAS, SCOPES, SCOPE_LABELS, ROLE_LABELS, permsFor, type Role, type Action, type Area } from "@/lib/permissions";

export const Route = createFileRoute("/_authenticated/dashboard/members")({
  head: () => demoPageMeta("Team & Access", "Invite your team, set each person's role, and manage company access."),
  component: Members,
});

type Member = { user_id: string; role: DashRole; name: string; email: string };
type Invite = { code: string; role: string; used_by: string | null; expires_at: string };

function Members() {
  const { active, userId, refresh, overrides } = useCompany();
  const isOwner = active.role === "owner";
  const canManage = permsFor(active.role, overrides)("admin", "manage") !== "none";
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [role, setRole] = useState<DashRole>("sales");
  const [unclaimed, setUnclaimed] = useState<{ crm: number; proposals: number } | null>(null);
  const [name, setName] = useState(active.name);

  const load = async () => {
    const { data: m } = await supabase.from("company_members").select("user_id, role").eq("company_id", active.companyId);
    const ids = (m ?? []).map((x) => x.user_id);
    const { data: p } = ids.length ? await supabase.from("profiles").select("id, display_name, email").in("id", ids) : { data: [] };
    setMembers((m ?? []).map((x) => { const pr = p?.find((y) => y.id === x.user_id); return { user_id: x.user_id, role: x.role as DashRole, name: pr?.display_name ?? "", email: pr?.email ?? "" }; }));
    if (canManage) {
      const { data: i } = await supabase.from("company_invites").select("code, role, used_by, expires_at").eq("company_id", active.companyId).order("created_at", { ascending: false });
      setInvites(i ?? []);
      if (isOwner) { const { data: u } = await supabase.rpc("unclaimed_count"); setUnclaimed(u as { crm: number; proposals: number }); }
    }
  };
  useEffect(() => { void load(); }, [active.companyId]); // eslint-disable-line react-hooks/exhaustive-deps

  const err = (e: { message: string } | null, ok: string) => { if (e) toast.error(e.message); else { toast.success(ok); void load(); } };
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Team & Access" sub={`${active.name}. Roles are enforced by the database — the "Viewing as" picker only previews screens.`} />
      {isOwner && <Panel title="Company name">
        <div className="flex gap-2"><Input aria-label="Company name" value={name} onChange={(e) => setName(e.target.value)} className="max-w-sm" />
          <Button onClick={async () => { const { error } = await supabase.from("companies").update({ name }).eq("id", active.companyId); err(error, "Saved"); await refresh(); }}>Save</Button></div>
      </Panel>}
      <Panel title="Members">
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{members.map((m) => (
            <TableRow key={m.user_id}>
              <TableCell>{m.name}{m.user_id === userId && " (you)"}</TableCell><TableCell>{m.email}</TableCell>
              <TableCell>{canManage && (m.role !== "owner" || isOwner) && m.user_id !== userId ? <select aria-label={`Role for ${m.email}`} className="h-8 rounded-md border border-input bg-background px-2 text-sm" value={m.role} onChange={async (e) => { const { error } = await supabase.from("company_members").update({ role: e.target.value }).eq("company_id", active.companyId).eq("user_id", m.user_id); err(error, "Role updated"); }}>{ROLES.filter((r) => isOwner || r.id !== "owner").map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select> : ROLES.find((r) => r.id === m.role)?.label}</TableCell>
              <TableCell>{canManage && m.user_id !== userId && (m.role !== "owner" || isOwner) && <Button size="sm" variant="ghost" onClick={async () => { const { error } = await supabase.from("company_members").delete().eq("company_id", active.companyId).eq("user_id", m.user_id); err(error, "Removed"); }}>Remove</Button>}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Panel>
      {canManage && <Panel title="Invite someone">
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Invite role" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value as DashRole)}>{ROLES.filter((r) => isOwner || r.id !== "owner").map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
          <Button onClick={async () => { const { error } = await supabase.from("company_invites").insert({ company_id: active.companyId, role, created_by: userId }); err(error, "Invite code created"); }}>Create invite code</Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Give the code to your teammate. They sign up, then choose "Join with invite code". Codes work once and expire in 14 days.</p>
        <ul className="mt-2 space-y-1 text-sm">{invites.map((i) => <li key={i.code}><code className="rounded bg-muted px-1.5 py-0.5 font-bold">{i.code}</code> · {ROLES.find((r) => r.id === i.role)?.label} · {i.used_by ? "used" : `expires ${i.expires_at.slice(0, 10)}`}</li>)}</ul>
      </Panel>}
      <Teams members={members} canManage={canManage} />
      {isOwner && <Permissions />}
      {isOwner && unclaimed && (unclaimed.crm > 0 || unclaimed.proposals > 0) && <Panel title="Records from before accounts existed">
        <p className="text-sm">There are {unclaimed.crm} saved CRM record set(s) and {unclaimed.proposals} proposal(s) that don't belong to any company yet. They're locked until an owner claims them.</p>
        <Button className="mt-2" variant="outline" onClick={async () => { if (!confirm(`Move these records into ${active.name}? The saved leads, jobs and clients are added; nothing is deleted.`)) return; const { error } = await supabase.rpc("claim_unclaimed", { _company: active.companyId }); err(error, "Records claimed — reload to see them"); }}>Claim into {active.name}</Button>
      </Panel>}
    </div>
  );
}

function Teams({ members, canManage }: { members: Member[]; canManage: boolean }) {
  const { active, userId } = useCompany();
  const [teams, setTeams] = useState<{ id: string; name: string; manager_id: string | null }[]>([]);
  const [tm, setTm] = useState<{ team_id: string; user_id: string }[]>([]);
  const [name, setName] = useState("");
  const load = async () => {
    const [t, m] = await Promise.all([
      supabase.from("teams").select("id, name, manager_id").eq("company_id", active.companyId).order("created_at"),
      supabase.from("team_members").select("team_id, user_id").eq("company_id", active.companyId),
    ]);
    setTeams(t.data ?? []); setTm(m.data ?? []);
  };
  useEffect(() => { void load(); }, [active.companyId]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (e: { message: string } | null, ok: string) => { if (e) toast.error(e.message); else { toast.success(ok); void load(); } };
  const nameOf = (id: string | null) => members.find((m) => m.user_id === id)?.name || "—";
  return (
    <Panel title="Teams">
      <p className="mb-2 text-xs text-muted-foreground">Sales managers and project managers see records owned by the people on their team.</p>
      {canManage && <div className="mb-3 flex gap-2"><Input aria-label="New team name" placeholder="Team name" value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs" />
        <Button onClick={async () => { if (!name.trim()) return; const { error } = await supabase.from("teams").insert({ company_id: active.companyId, name: name.trim() }); setName(""); done(error, "Team created"); }}>Add team</Button></div>}
      {teams.length === 0 ? <p className="text-sm text-muted-foreground">No teams yet.</p> : <div className="grid gap-3 md:grid-cols-2">{teams.map((t) => {
        const mine = canManage || t.manager_id === userId;
        const inTeam = tm.filter((x) => x.team_id === t.id).map((x) => x.user_id);
        return <div key={t.id} className="rounded-md border border-border p-3 text-sm">
          <p className="font-semibold">{t.name}</p>
          <label className="mt-1 block text-xs">Manager {canManage ? <select aria-label={`Manager of ${t.name}`} className="ml-1 rounded border border-input bg-background px-1 text-xs" value={t.manager_id ?? ""} onChange={async (e) => { const { error } = await supabase.from("teams").update({ manager_id: e.target.value || null }).eq("id", t.id); done(error, "Manager set"); }}><option value="">None</option>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select> : nameOf(t.manager_id)}</label>
          <ul className="mt-2 space-y-1">{inTeam.map((u) => <li key={u} className="flex items-center justify-between">{nameOf(u)}{mine && <Button size="sm" variant="ghost" className="h-6" onClick={async () => { const { error } = await supabase.from("team_members").delete().eq("team_id", t.id).eq("user_id", u); done(error, "Removed from team"); }}>Remove</Button>}</li>)}</ul>
          {mine && <select aria-label={`Add to ${t.name}`} className="mt-2 rounded border border-input bg-background px-1 py-1 text-xs" value="" onChange={async (e) => { const { error } = await supabase.from("team_members").insert({ team_id: t.id, company_id: active.companyId, user_id: e.target.value }); done(error, "Added to team"); }}><option value="">Add teammate…</option>{members.filter((m) => !inTeam.includes(m.user_id)).map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select>}
          {canManage && <Button size="sm" variant="ghost" className="mt-2 h-6 text-destructive" onClick={async () => { if (!confirm(`Delete team ${t.name}? People stay in the company.`)) return; const { error } = await supabase.from("teams").delete().eq("id", t.id); done(error, "Team deleted"); }}>Delete team</Button>}
        </div>;
      })}</div>}
    </Panel>
  );
}

const EDITABLE: Role[] = ["sales_manager", "sales", "pm", "office", "crew", "admin"];
function Permissions() {
  const { active, overrides, reloadPermissions } = useCompany();
  const [role, setRole] = useState<Role>("sales");
  const p = permsFor(role, overrides);
  const custom = (area: Area, action: Action) => overrides.some((o) => o.role === role && o.area === area && o.action === action);
  const set = async (area: Area, action: Action, scope: string) => {
    const { error } = await supabase.from("role_permissions").upsert({ company_id: active.companyId, role, area, action, scope, updated_at: new Date().toISOString() });
    if (error) toast.error(error.message); else { toast.success("Permission saved"); await reloadPermissions(); }
  };
  const reset = async () => {
    if (!confirm(`Reset ${ROLE_LABELS[role]} to the default template?`)) return;
    const { error } = await supabase.from("role_permissions").delete().eq("company_id", active.companyId).eq("role", role);
    if (error) toast.error(error.message); else { toast.success("Reset to defaults"); await reloadPermissions(); }
  };
  return (
    <Panel title="Role permissions" action={<div className="flex items-center gap-2">
      <select aria-label="Role to edit" className="h-8 rounded-md border border-input bg-background px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value as Role)}>{EDITABLE.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
      <Button size="sm" variant="outline" onClick={reset}>Reset to defaults</Button></div>}>
      <p className="mb-2 text-xs text-muted-foreground">Safe defaults are pre-set. "Own" = records they created or own; "Assigned" = records assigned to them; "Team" = their team's records. Bold = changed from the default. Owners always have full access.</p>
      <div className="overflow-x-auto"><table className="w-full text-xs">
        <thead><tr><th className="p-1 text-left">Area</th>{ACTIONS.map((a) => <th key={a} className="p-1 text-left capitalize">{a}</th>)}</tr></thead>
        <tbody>{AREAS.map((ar) => <tr key={ar.id} className="border-t border-border">
          <td className="p-1 font-medium">{ar.label}</td>
          {ACTIONS.map((ac) => <td key={ac} className="p-1"><select aria-label={`${ar.label} ${ac}`} className={`rounded border border-input bg-background px-1 py-0.5 ${custom(ar.id, ac) ? "font-bold" : ""}`} value={p(ar.id, ac)} onChange={(e) => void set(ar.id, ac, e.target.value)}>{SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}</select></td>)}
        </tr>)}</tbody>
      </table></div>
    </Panel>
  );
}
