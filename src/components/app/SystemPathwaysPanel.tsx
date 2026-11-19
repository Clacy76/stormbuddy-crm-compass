import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, ExternalLink, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Kpi } from "@/components/app/P2";
import { allNavigationItems } from "@/lib/dashboard-navigation";
import type { getSystemPathways } from "@/lib/system-pathways.functions";

type Status = Awaited<ReturnType<typeof getSystemPathways>>;
type Account = { id: string; email: string };

const PROVIDER_LABELS = {
  google_mail: "Gmail",
  microsoft_outlook: "Outlook",
  microsoft_teams: "Teams",
  zoom: "Zoom",
} as const;

function date(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Not recorded";
}

function StateBadge({ value }: { value: string }) {
  const attention = /missing|partial|disconnected|attention|failed|not-in-runtime|reconnect/.test(value);
  const unknown = /unknown|not-tested|not-applicable/.test(value);
  return <Badge variant={attention ? "destructive" : unknown ? "outline" : "secondary"}>{value.replaceAll("-", " ")}</Badge>;
}

function runtimeEnvironment() {
  const host = window.location.hostname;
  if (host === "newlook.stormbuddy.co" || host === "stormbuddy-crm-compass.lovable.app") return "Production";
  if (host.includes("preview") || host.endsWith(".lovable.app")) return "Preview";
  if (host === "localhost" || host === "127.0.0.1") return "Development";
  return `Unknown host: ${host}`;
}

export function SystemPathwaysPanel({ status, users, refreshing, onRefresh }: { status: Status; users: Account[]; refreshing: boolean; onRefresh: () => void }) {
  const [environment, setEnvironment] = useState("Resolving this browser’s deployment…");
  useEffect(() => setEnvironment(runtimeEnvironment()), []);
  const groups = useMemo(() => {
    const result = new Map<string, Status["pathways"]>();
    for (const pathway of status.pathways) result.set(pathway.category, [...(result.get(pathway.category) ?? []), pathway]);
    return [...result.entries()];
  }, [status.pathways]);
  const companyNames = useMemo(() => new Map(status.companies.map((company) => [company.id, company.name])), [status.companies]);
  const accountState = (userId: string, provider: keyof typeof PROVIDER_LABELS) => {
    const rows = status.accountConnections.filter((row) => row.userId === userId && row.provider === provider);
    if (!rows.length) return <span className="text-muted-foreground">Not connected</span>;
    const reconnect = rows.some((row) => row.state === "reconnect-required");
    const latest = rows.map((row) => row.updatedAt).sort().at(-1) ?? null;
    return <div><StateBadge value={reconnect ? "reconnect-required" : "connected"} /><p className="mt-1 text-[11px] text-muted-foreground">{rows.length > 1 ? `${rows.length} company scopes · ` : ""}updated {date(latest)}</p></div>;
  };

  return <div className="space-y-6" data-testid="system-pathways">
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:flex-wrap">
        <div className="min-w-0 max-w-4xl">
          <h3 className="flex flex-wrap items-center gap-2 break-words font-display text-lg font-bold text-ink"><Activity className="h-5 w-5" /> System Status / Connections</h3>
          <p className="mt-1 text-sm text-muted-foreground">Read-only evidence from this running server and database. Configured, connected, provider-tested and deployed are separate facts; unknown and not-tested remain explicit.</p>
          <p className="mt-2 text-xs text-muted-foreground"><strong className="text-foreground">Environment:</strong> {environment} · <strong className="text-foreground">Runtime marker:</strong> {status.revision} · <strong className="text-foreground">Last checked:</strong> {date(status.checkedAt)}</p>
        </div>
        <Button variant="outline" size="sm" className="w-full sm:w-auto" disabled={refreshing} onClick={onRefresh}><RefreshCw className={refreshing ? "animate-spin" : ""} />{refreshing ? "Refreshing…" : "Refresh read-only checks"}</Button>
      </div>
      {status.failedReads.length > 0 && <p className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">Some inventory reads failed: {status.failedReads.join(", ")}. Affected states stay unknown rather than appearing disconnected or healthy.</p>}
    </section>

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi label="Provider paths inventoried" value={String(status.pathways.length)} note={`${status.routeCoverage.registeredRoutes} registered routes in source audit`} />
      <Kpi label="Server setup present" value={String(status.pathways.filter((path) => path.configured === "configured").length)} note="Presence is not provider acceptance" />
      <Kpi label="Connected records" value={String(status.pathways.filter((path) => path.connection === "connected").length)} note="Saved records; scopes differ" />
      <Kpi label="Checked / historical evidence" value={String(status.pathways.filter((path) => path.providerTest === "checked" || path.providerTest === "historical").length)} note="No new external writes performed" />
    </div>

    <details open className="rounded-lg border border-border bg-card p-4">
      <summary className="cursor-pointer font-display text-sm font-bold text-ink">Route & API inventory</summary>
      <p className="mt-2 text-sm text-muted-foreground">Static source audit: {status.routeCoverage.registeredRoutes} route registrations, including {status.routeCoverage.dashboardRoutes} dashboard registrations and {status.routeCoverage.apiRoutes} API routes. All {status.routeCoverage.navigationDestinations} canonical navigation destinations have route files. Registration is not external-provider or workflow success.</p>
      <div className="mt-3 flex flex-wrap gap-2">{allNavigationItems.map((item) => <Button key={item.to} asChild size="sm" variant="outline"><Link to={item.to as never}>{item.label}</Link></Button>)}</div>
    </details>

    {groups.map(([category, pathways]) => <details open key={category} className="rounded-lg border border-border bg-card p-4">
      <summary className="cursor-pointer font-display text-sm font-bold text-ink">{category} · {pathways.length}</summary>
      <div className="mt-3 overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>Path / environment</TableHead><TableHead>Code here</TableHead><TableHead>Configured</TableHead><TableHead>Connected</TableHead><TableHead>Provider evidence</TableHead><TableHead>Owner & exact next action</TableHead></TableRow></TableHeader>
        <TableBody>{pathways.map((pathway) => <TableRow key={pathway.id} data-pathway={pathway.id}>
          <TableCell className="min-w-56"><Link to={pathway.destination as never} className="font-semibold text-ink-primary hover:underline">{pathway.name}</Link><p className="mt-1 text-xs text-muted-foreground">{pathway.providerEnvironment}</p><p className="mt-1 text-xs text-muted-foreground">{pathway.destinationLabel} →</p></TableCell>
          <TableCell><StateBadge value={pathway.runtime} /></TableCell>
          <TableCell className="min-w-52"><StateBadge value={pathway.configured} /><p className="mt-1 text-xs text-muted-foreground">{pathway.configurationDetail}</p></TableCell>
          <TableCell className="min-w-52"><StateBadge value={pathway.connection} /><p className="mt-1 text-xs text-muted-foreground">{pathway.connectionDetail}</p></TableCell>
          <TableCell className="min-w-60"><StateBadge value={pathway.providerTest} /><p className="mt-1 text-xs text-muted-foreground">{pathway.testDetail}</p><p className="mt-1 text-[11px] text-muted-foreground">Evidence time: {date(pathway.testedAt)}</p>{pathway.lastError && <p className="mt-1 text-xs text-destructive">{pathway.lastError}</p>}</TableCell>
          <TableCell className="min-w-72 text-xs"><p className="font-semibold text-foreground">{pathway.owner}</p><p className="mt-1 text-muted-foreground">{pathway.nextAction}</p></TableCell>
        </TableRow>)}</TableBody>
      </Table></div>
    </details>)}

    <details open className="rounded-lg border border-border bg-card p-4">
      <summary className="cursor-pointer font-display text-sm font-bold text-ink">{status.scope.kind === "platform" ? "Per-user" : "Owned-company team"} mail & meeting connections · no mailbox content</summary>
      <p className="mt-2 text-sm text-muted-foreground">“Connected” means a saved account whose profile was verified when connected. It does not mean a message or meeting was sent during this audit. “Not connected” is the absence of a saved account, not a provider diagnosis.</p>
      <div className="mt-3 overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>Account</TableHead><TableHead>Gmail</TableHead><TableHead>Outlook</TableHead><TableHead>Teams</TableHead><TableHead>Zoom</TableHead></TableRow></TableHeader>
        <TableBody>{users.map((user) => <TableRow key={user.id}><TableCell className="font-medium">{user.email}</TableCell>{Object.keys(PROVIDER_LABELS).map((provider) => <TableCell key={provider} className="min-w-44">{accountState(user.id, provider as keyof typeof PROVIDER_LABELS)}</TableCell>)}</TableRow>)}</TableBody>
      </Table></div>
    </details>

    <details className="rounded-lg border border-border bg-card p-4">
      <summary className="cursor-pointer font-display text-sm font-bold text-ink">Company supplier & accounting connections · {status.companyConnections.length}</summary>
      {status.companyConnections.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No saved supplier or QuickBooks company connections were found. This is not evidence that a provider rejected a connection.</p> : <div className="mt-3 overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>Company</TableHead><TableHead>Provider / environment</TableHead><TableHead>Status</TableHead><TableHead>Provider verified</TableHead><TableHead>Updated / error</TableHead></TableRow></TableHeader>
        <TableBody>{status.companyConnections.map((row, index) => <TableRow key={`${row.companyId}-${row.provider}-${index}`}><TableCell>{row.company}</TableCell><TableCell>{row.provider}<p className="text-xs text-muted-foreground">{row.environment}</p></TableCell><TableCell><StateBadge value={row.status} /></TableCell><TableCell>{date(row.verifiedAt)}</TableCell><TableCell>{date(row.updatedAt)}{row.lastError && <p className="mt-1 text-xs text-destructive">{row.lastError}</p>}</TableCell></TableRow>)}</TableBody>
      </Table></div>}
    </details>

    <p className="flex items-start gap-2 text-xs text-muted-foreground"><ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" /> This page performs authorized server/database reads only. It never tests by sending email, creating meetings, placing supplier orders, charging payments, changing access or reading private mailbox content.</p>
  </div>;
}
