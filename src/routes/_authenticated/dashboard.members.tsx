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

export const Route = createFileRoute("/_authenticated/dashboard/members")({
  head: () => demoPageMeta("Team & Access", "Invite your team, set each person's role, and manage company access."),
  component: Members,
});

type Member = { user_id: string; role: DashRole; name: string; email: string };
type Invite = { code: string; role: string; used_by: string | null; expires_at: string };

function Members() {
  const { active, userId, refresh } = useCompany();
  const isOwner = active.role === "owner";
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
    if (isOwner) {
      const { data: i } = await supabase.from("company_invites").select("code, role, used_by, expires_at").eq("company_id", active.companyId).order("created_at", { ascending: false });
      setInvites(i ?? []);
      const { data: u } = await supabase.rpc("unclaimed_count");
      setUnclaimed(u as { crm: number; proposals: number });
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
              <TableCell>{isOwner ? <select aria-label={`Role for ${m.email}`} className="h-8 rounded-md border border-input bg-background px-2 text-sm" value={m.role} onChange={async (e) => { const { error } = await supabase.from("company_members").update({ role: e.target.value }).eq("company_id", active.companyId).eq("user_id", m.user_id); err(error, "Role updated"); }}>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select> : ROLES.find((r) => r.id === m.role)?.label}</TableCell>
              <TableCell>{isOwner && m.user_id !== userId && <Button size="sm" variant="ghost" onClick={async () => { const { error } = await supabase.from("company_members").delete().eq("company_id", active.companyId).eq("user_id", m.user_id); err(error, "Removed"); }}>Remove</Button>}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Panel>
      {isOwner && <Panel title="Invite someone">
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Invite role" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value as DashRole)}>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
          <Button onClick={async () => { const { error } = await supabase.from("company_invites").insert({ company_id: active.companyId, role, created_by: userId }); err(error, "Invite code created"); }}>Create invite code</Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Give the code to your teammate. They sign up, then choose "Join with invite code". Codes work once and expire in 14 days.</p>
        <ul className="mt-2 space-y-1 text-sm">{invites.map((i) => <li key={i.code}><code className="rounded bg-muted px-1.5 py-0.5 font-bold">{i.code}</code> · {ROLES.find((r) => r.id === i.role)?.label} · {i.used_by ? "used" : `expires ${i.expires_at.slice(0, 10)}`}</li>)}</ul>
      </Panel>}
      {isOwner && unclaimed && (unclaimed.crm > 0 || unclaimed.proposals > 0) && <Panel title="Records from before accounts existed">
        <p className="text-sm">There are {unclaimed.crm} saved CRM record set(s) and {unclaimed.proposals} proposal(s) that don't belong to any company yet. They're locked until an owner claims them.</p>
        <Button className="mt-2" variant="outline" onClick={async () => { if (!confirm(`Move these records into ${active.name}? This replaces ${active.name}'s current leads, jobs and clients with the saved ones.`)) return; const { error } = await supabase.rpc("claim_unclaimed", { _company: active.companyId }); err(error, "Records claimed — reload to see them"); }}>Claim into {active.name}</Button>
      </Panel>}
    </div>
  );
}
