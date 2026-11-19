import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Kpi, PageHead, Panel } from "@/components/app/P2";
import { getAccessMatrix, revokeMeasurementGrant } from "@/lib/access-connections.functions";
import { getSystemPathways } from "@/lib/system-pathways.functions";
import { SystemPathwaysPanel } from "@/components/app/SystemPathwaysPanel";

export const Route = createFileRoute("/_authenticated/dashboard/access")({
  head: () => ({ meta: [
    { title: "System Status & Connections — StormBuddy" },
    { name: "description", content: "Owner-only system pathway, provider connection, deployment and access diagnostics without secrets." },
    { property: "og:title", content: "System Status & Connections — StormBuddy" },
    { property: "og:description", content: "Server-derived provider readiness, per-user connections and tenant access diagnostics." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: AccessPage,
});

type Matrix = Awaited<ReturnType<typeof getAccessMatrix>>;
type SystemStatus = Awaited<ReturnType<typeof getSystemPathways>>;

function AccessPage() {
  const load = useServerFn(getAccessMatrix);
  const loadSystem = useServerFn(getSystemPathways);
  const revoke = useServerFn(revokeMeasurementGrant);
  const [m, setM] = useState<Matrix | null>(null);
  const [system, setSystem] = useState<SystemStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const refresh = useCallback(() => {
    setError(""); setRefreshing(true);
    Promise.all([load(), loadSystem()]).then(([matrix, status]) => { setM(matrix); setSystem(status); }).catch((e: Error) => setError(e.message)).finally(() => setRefreshing(false));
  }, [load, loadSystem]);
  useEffect(refresh, [refresh]);

  if (error) return <div className="p-6"><PageHead title="System Status & Connections" sub="Platform super-admin or company-owner access" /><p className="text-destructive mt-4">{error}</p></div>;
  if (!m || !system) return <div className="p-6 text-muted-foreground">Loading real system and access diagnostics…</div>;
  const gaps = m.invites.filter((i) => i.state === "pending" && !i.hasAccount);
  const global = system.scope.kind === "platform";

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHead title="System Status & Connections" sub={global ? "Global platform inventory of real routes, provider setup, user connections, test evidence and this running deployment. No passwords, tokens, keys or private mailbox content are shown." : "Company-owner inventory limited to companies you own and their team members. No passwords, tokens, keys, other companies or private mailbox content are shown."} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={global ? "Sign-in accounts" : "Team sign-in accounts"} value={String(m.users.length)} />
        <Kpi label={global ? "Companies with paid CRM subscription" : "Owned companies with paid CRM subscription"} value={String(m.paidCompanies)} />
        <Kpi label="Active owner-internal grants" value={String(m.grants.filter((g) => !g.revoked_at).length)} note="Not subscriptions" />
        <Kpi label="Pending invites without an account" value={String(gaps.length)} />
      </div>

      <SystemPathwaysPanel status={system} users={m.users} refreshing={refreshing} onRefresh={refresh} />

      <Panel title="Demo readiness & access matrix">
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Account</TableHead><TableHead>Sign-in</TableHead><TableHead>Platform</TableHead><TableHead>Company · role</TableHead><TableHead>Measurements</TableHead><TableHead>Next action</TableHead></TableRow></TableHeader>
          <TableBody>{m.users.flatMap((u) => (u.companies.length ? u.companies : [null]).map((c, i) => (
            <TableRow key={u.id + (c?.companyId ?? "none")}>
              <TableCell className="font-medium">{i === 0 ? u.email : ""}{i === 0 && !u.confirmed && <Badge variant="outline" className="ml-2">unconfirmed</Badge>}</TableCell>
              <TableCell>{i === 0 ? u.providers.join(", ") : ""}</TableCell>
              <TableCell>{i === 0 ? (u.platform.join(", ") || "—") + (u.demoWorkspace ? " · demo workspace" : "") : ""}</TableCell>
              <TableCell>{c ? `${c.name} · ${c.role} · lead edit: ${c.leadScope}` : "No company"}</TableCell>
              <TableCell>{c ? <Badge variant={c.measurement.ready ? "default" : "destructive"}>{c.measurement.reason}</Badge> : "—"}</TableCell>
              <TableCell className="text-xs text-muted-foreground">{c ? c.measurement.next : "Needs an approved company invitation or access request."}</TableCell>
            </TableRow>)))}</TableBody>
        </Table></div>
      </Panel>

      <Panel title="Invitations & identity bridge">
        <p className="mb-3 text-sm text-muted-foreground">An invitation becomes access only when someone signs in with that exact email and accepts it. Website logins are separate accounts until they do. Near-miss emails are flagged for you; nothing is granted or merged automatically.</p>
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Email</TableHead><TableHead>Type · role</TableHead><TableHead>State</TableHead><TableHead>CRM account?</TableHead><TableHead>Flag</TableHead></TableRow></TableHeader>
          <TableBody>{m.invites.filter((i) => i.state !== "accepted").map((i, k) => (
            <TableRow key={k}>
              <TableCell>{i.email}</TableCell>
              <TableCell>{i.type} · {i.role}{i.company ? ` · ${i.company}` : ""}</TableCell>
              <TableCell>{i.state}{i.state === "pending" && i.expires ? ` until ${i.expires.slice(0, 10)}` : ""}</TableCell>
              <TableCell>{i.hasAccount ? "yes" : "no — must sign in with this email to accept"}</TableCell>
              <TableCell className="text-destructive">{i.nearMiss ? `Possible typo of ${i.nearMiss}` : ""}</TableCell>
            </TableRow>))}</TableBody>
        </Table></div>
      </Panel>

      <Panel title="Owner-internal measurement grants">
        <Table><TableHeader><TableRow><TableHead>Company</TableHead><TableHead>Scope</TableHead><TableHead>Reason</TableHead><TableHead>Granted</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{m.grants.map((g) => (
            <TableRow key={g.id}>
              <TableCell>{g.company}</TableCell><TableCell>{(g.scope ?? []).join(", ")}</TableCell>
              <TableCell className="max-w-md text-xs">{g.reason}</TableCell>
              <TableCell>{g.granted_at.slice(0, 10)}{g.revoked_at ? ` · revoked ${g.revoked_at.slice(0, 10)}` : ""}</TableCell>
              <TableCell>{global && !g.revoked_at && <Button size="sm" variant="outline" onClick={() => {
                const reason = window.prompt("Reason for revoking?") ?? ""; if (!reason) return;
                revoke({ data: { grantId: g.id, reason } }).then(() => { toast.success("Grant revoked"); refresh(); }).catch((e: Error) => toast.error(e.message));
              }}>Revoke</Button>}</TableCell>
            </TableRow>))}</TableBody></Table>
      </Panel>

    </div>
  );
}
