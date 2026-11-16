import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCrm } from "@/components/app/CrmContext";
import { jobStages } from "@/lib/demo-data";
import { demoPageMeta } from "@/lib/page-meta";
import { useCompany } from "@/lib/company";
import { useMembers } from "@/lib/members";
import { ROLE_LABELS } from "@/lib/permissions";
import { canManageCompanyMembers } from "@/lib/team-invites";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/team")({
  head: () => demoPageMeta("My Team", "Manage your persisted company team and follow assigned jobs."),
  component: TeamPage,
});

type Team = { id: string; name: string; manager_id: string | null };

function TeamPage() {
  const { jobs, meta } = useCrm();
  const { active, userId, overrides } = useCompany();
  const { members, reload: reloadMembers } = useMembers();
  const canManage = permsFor(active.role, overrides)("admin", "manage") !== "none";
  const [teams, setTeams] = useState<Team[]>([]);
  const [selected, setSelected] = useState("");
  const [teamMembers, setTeamMembers] = useState<string[]>([]);
  const [pick, setPick] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: teamRows, error: teamError }, { data: links, error: linkError }] = await Promise.all([
      supabase.from("teams").select("id, name, manager_id").eq("company_id", active.companyId).order("name"),
      supabase.from("team_members").select("team_id, user_id").eq("company_id", active.companyId),
    ]);
    if (teamError || linkError) toast.error("Could not load your company teams");
    const manageable = (teamRows ?? []).filter((team) => canManage || team.manager_id === userId);
    setTeams(manageable);
    setSelected((current) => manageable.some((team) => team.id === current) ? current : manageable[0]?.id ?? "");
    setTeamMembers((links ?? []).map((link) => `${link.team_id}:${link.user_id}`));
    setLoading(false);
  }, [active.companyId, canManage, userId]);
  useEffect(() => { void load(); }, [load]);

  const currentTeam = teams.find((team) => team.id === selected);
  const assignedIds = currentTeam ? teamMembers.filter((key) => key.startsWith(`${currentTeam.id}:`)).map((key) => key.slice(currentTeam.id.length + 1)) : [];
  const assignedMembers = members.filter((member) => assignedIds.includes(member.user_id));
  const available = members.filter((member) => member.user_id !== userId && !assignedIds.includes(member.user_id));

  const add = async () => {
    if (!currentTeam || !pick) return;
    const { error } = await supabase.from("team_members").insert({ company_id: active.companyId, team_id: currentTeam.id, user_id: pick });
    if (error) { toast.error(error.message); return; }
    toast.success("Teammate added"); setPick(""); await load();
  };
  const remove = async (memberId: string, name: string) => {
    if (!currentTeam) return;
    const { error } = await supabase.from("team_members").delete().eq("team_id", currentTeam.id).eq("user_id", memberId);
    if (error) { toast.error(error.message); return; }
    toast.success(`${name} removed from ${currentTeam.name}`); await load();
  };

  return (
    <div className="flex flex-col gap-4">
      <div><h2 className="font-display text-xl font-bold text-ink">My Team</h2><p className="mt-1 text-sm text-muted-foreground">Company teams are saved in StormBuddy. Jobs below use their real record owners and assignees.</p></div>

      {teams.length > 1 && <div className="max-w-sm"><Select value={selected} onValueChange={setSelected}><SelectTrigger aria-label="Choose company team"><SelectValue /></SelectTrigger><SelectContent>{teams.map((team) => <SelectItem key={team.id} value={team.id}>{team.name}</SelectItem>)}</SelectContent></Select></div>}

      {currentTeam && <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-4">
        <div className="min-w-64 flex-1"><p className="mb-1 text-xs font-semibold text-muted-foreground">Add a company member to {currentTeam.name}</p>
          <Select value={pick} onValueChange={setPick}><SelectTrigger aria-label="Choose teammate"><SelectValue placeholder={available.length ? "Choose a person" : "Everyone available is on this team"} /></SelectTrigger>
            <SelectContent>{available.map((member) => <SelectItem key={member.user_id} value={member.user_id}>{member.name} · {ROLE_LABELS[member.role]}</SelectItem>)}</SelectContent></Select>
        </div>
        <Button disabled={!pick} onClick={() => void add()}><UserPlus className="h-4 w-4" /> Add to team</Button>
      </div>}

      {!loading && !currentTeam && <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"><p>No team is assigned to you yet.</p><p className="mt-1">An owner or company administrator can create a team and choose its manager in Team & Access.</p>{canManage && <Button asChild variant="outline" className="mt-3"><Link to="/dashboard/members">Open Team & Access</Link></Button>}</div>}
      {currentTeam && assignedMembers.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No teammates on {currentTeam.name} yet. Add a company member above.</p>}

      <div className="grid gap-3 lg:grid-cols-2">{assignedMembers.map((member) => {
        const assignedJobs = jobs.filter((job) => {
          const access = meta[`jobs:${job.id}`];
          return access?.owner_id === member.user_id || access?.assignees.includes(member.user_id);
        });
        return <section key={member.user_id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-2"><div><p className="font-display text-base font-bold text-ink">{member.name}</p><p className="text-xs text-muted-foreground">{ROLE_LABELS[member.role]} · {member.email}</p></div>
            <div className="flex items-center gap-2"><Badge variant="outline">Active</Badge><Button size="icon" variant="ghost" aria-label={`Remove ${member.name}`} onClick={() => void remove(member.user_id, member.name)}><X className="h-4 w-4" /></Button></div>
          </div>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm">{assignedJobs.map((job) => <li key={job.id} className="flex items-center justify-between gap-2 rounded bg-muted/50 px-2 py-1.5"><span className="truncate">{job.id} · {job.address}</span><span className="shrink-0 text-xs font-semibold text-ink-primary">{jobStages[job.stage] ?? `Stage ${job.stage}`}</span></li>)}
            {assignedJobs.length === 0 && <li className="text-xs text-muted-foreground">No jobs assigned right now.</li>}</ul>
        </section>;
      })}</div>
      <p className="text-xs text-muted-foreground">Invite company members and set team managers on the <Link to="/dashboard/members" className="font-semibold text-ink-primary underline" onClick={() => void reloadMembers()}>Team & Access page</Link>. Move jobs between stages on the <Link to="/dashboard/jobs" className="font-semibold text-ink-primary underline">Jobs board</Link>.</p>
    </div>
  );
}
