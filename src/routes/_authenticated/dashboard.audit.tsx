import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Kpi, PageHead, Panel } from "@/components/app/P2";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/audit")({
  head: () => demoPageMeta("User audit log", "Audited company events available to your authorized role."),
  component: AuditPage,
});

type AuditRow = { id: string; actor: string | null; action: string; detail: string | null; at: string };

function AuditPage() {
  const { active } = useCompany();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    const { data, error: loadError } = await supabase.from("access_audit").select("id, actor, action, detail, at").eq("company_id", active.companyId).order("at", { ascending: false }).limit(200);
    if (loadError) { setError("Your role cannot read this company's audit log, or the log could not be loaded."); return; }
    const events = data ?? []; setRows(events);
    const ids = [...new Set(events.map((row) => row.actor).filter((id): id is string => Boolean(id)))];
    if (ids.length) {
      const { data: profiles } = await supabase.from("profiles").select("id, display_name, email").in("id", ids);
      setNames(Object.fromEntries((profiles ?? []).map((profile) => [profile.id, profile.display_name || profile.email])));
    } else setNames({});
  }, [active.companyId]);
  useEffect(() => { void load(); }, [load]);

  const today = new Date().toISOString().slice(0, 10);
  const eventsToday = rows.filter((row) => row.at.startsWith(today)).length;
  const activeUsers = new Set(rows.map((row) => row.actor).filter(Boolean)).size;
  const logins = rows.filter((row) => /login|sign.?in/i.test(row.action)).length;
  const exports = rows.filter((row) => /export|download/i.test(row.action)).length;
  const download = () => {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const text = [["Time", "Actor", "Action", "Detail"], ...rows.map((row) => [row.at, row.actor ? names[row.actor] ?? row.actor : "System / remote", row.action, row.detail])].map((row) => row.map(quote).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `company-audit-${today}.csv`; anchor.click(); URL.revokeObjectURL(url);
    toast.success("Audit CSV downloaded");
  };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><PageHead title="User audit log" sub="Up to 200 audited company events. Availability and actors come from saved records; this is not a complete authentication-login history." /><Button variant="outline" disabled={!rows.length} onClick={download}><Download />Download CSV</Button></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Kpi label="Events today" value={String(eventsToday)} /><Kpi label="Recorded actors" value={String(activeUsers)} note="in loaded events" /><Kpi label="Login-labelled events" value={String(logins)} /><Kpi label="Export-labelled events" value={String(exports)} /></div>
    <Panel title="Company events">
      {error && <p className="mb-3 text-sm text-destructive">{error}</p>}
      <Table><TableHeader><TableRow><TableHead>Time</TableHead><TableHead>Actor</TableHead><TableHead>Action</TableHead><TableHead>Detail</TableHead></TableRow></TableHeader>
        <TableBody>{rows.map((row) => <TableRow key={row.id}><TableCell className="whitespace-nowrap">{new Date(row.at).toLocaleString()}</TableCell><TableCell>{row.actor ? names[row.actor] ?? "Company user" : "System / remote"}</TableCell><TableCell className="font-medium">{row.action}</TableCell><TableCell className="max-w-xl break-words text-xs text-muted-foreground">{row.detail || "—"}</TableCell></TableRow>)}</TableBody>
      </Table>
      {!error && rows.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No audit events are recorded for this company yet.</p>}
    </Panel>
  </div>;
}
