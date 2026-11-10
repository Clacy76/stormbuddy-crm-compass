import { useCallback, useEffect, useState } from "react";
import { MailCheck, Power, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { normalizeExactDomain } from "@/lib/qxo-enrollment";

type Settings = { enabled: boolean; max_workspaces: number | null; per_email_hour: number; per_domain_day: number };
type Domain = { domain: string; active: boolean; approved_at: string | null; revoked_at: string | null };
type Event = { id: string; email: string | null; domain: string | null; action: string; company_id: string | null; created_at: string };

export function QxoEnrollmentControls() {
  const [settings, setSettings] = useState<Settings>({ enabled: false, max_workspaces: null, per_email_hour: 5, per_domain_day: 100 });
  const [domains, setDomains] = useState<Domain[]>([]); const [events, setEvents] = useState<Event[]>([]);
  const [domain, setDomain] = useState(""); const [max, setMax] = useState(""); const [hour, setHour] = useState("5"); const [day, setDay] = useState("100");
  const load = useCallback(async () => {
    const [s, d, e] = await Promise.all([
      supabase.from("qxo_enrollment_settings").select("enabled,max_workspaces,per_email_hour,per_domain_day").eq("partner", "QXO").single(),
      supabase.from("qxo_enrollment_domains").select("domain,active,approved_at,revoked_at").order("domain"),
      supabase.from("qxo_enrollment_events").select("id,email,domain,action,company_id,created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (s.data) { setSettings(s.data); setMax(s.data.max_workspaces?.toString() ?? ""); setHour(String(s.data.per_email_hour)); setDay(String(s.data.per_domain_day)); }
    setDomains((d.data ?? []) as Domain[]); setEvents((e.data ?? []) as Event[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (enabled = settings.enabled) => {
    const workspaceLimit = max.trim() ? Number(max) : null; const emailHour = Number(hour); const domainDay = Number(day);
    if (workspaceLimit !== null && (!Number.isInteger(workspaceLimit) || workspaceLimit < 1 || workspaceLimit > 10000)) return void toast.error("Workspace limit must be 1–10000 or blank for unlimited");
    if (!Number.isInteger(emailHour) || emailHour < 1 || emailHour > 100 || !Number.isInteger(domainDay) || domainDay < 1 || domainDay > 10000) return void toast.error("Enter valid email and domain rate limits");
    const { error } = await supabase.rpc("configure_qxo_enrollment", { _enabled: enabled, _max: workspaceLimit as number, _email_hour: emailHour, _domain_day: domainDay });
    if (error) return void toast.error(error.message);
    toast.success(enabled ? "QXO self-service enrollment enabled" : "QXO self-service enrollment and workspaces stopped"); void load();
  };
  const approve = async () => {
    const exact = normalizeExactDomain(domain);
    if (!exact) return void toast.error("Enter one exact domain such as qxo.com — no @, URL, wildcard or subdomain");
    if (!confirm(`Approve only ${exact}? Subdomains and lookalike domains will not be accepted.`)) return;
    const { error } = await supabase.rpc("set_qxo_enrollment_domain", { _domain: exact, _active: true });
    if (error) return void toast.error(error.message);
    setDomain(""); toast.success(`${exact} approved`); void load();
  };
  const setActive = async (d: Domain, active: boolean) => {
    if (!active && !confirm(`Revoke ${d.domain}? This stops new enrollment and suspends its self-service demo workspaces.`)) return;
    const { error } = await supabase.rpc("set_qxo_enrollment_domain", { _domain: d.domain, _active: active });
    if (error) toast.error(error.message); else { toast.success(active ? "Domain restored" : "Domain revoked"); void load(); }
  };

  return <section className="space-y-4 rounded-lg border border-border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-2"><MailCheck className="h-5 w-5 text-primary" /><div><h2 className="font-bold">QXO verified-email self-service</h2><p className="text-xs text-muted-foreground">No QXO codes. A verified corporate email creates one isolated fictional workspace with a restricted sales role.</p></div></div><Badge variant={settings.enabled ? "default" : "secondary"}>{settings.enabled ? "Enrollment on" : "Enrollment off"}</Badge></div>
    <div className="grid gap-3 rounded-md border border-border p-3 text-sm md:grid-cols-4">
      <label>Workspace limit (blank = unlimited)<Input aria-label="QXO self-service workspace limit" value={max} onChange={(e) => setMax(e.target.value)} /></label>
      <label>Emails per address / hour<Input aria-label="QXO per-email hourly limit" type="number" min={1} max={100} value={hour} onChange={(e) => setHour(e.target.value)} /></label>
      <label>Emails per domain / day<Input aria-label="QXO per-domain daily limit" type="number" min={1} max={10000} value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <div className="flex flex-wrap items-end gap-2"><Button onClick={() => void save(settings.enabled)}>Save limits</Button><Button variant={settings.enabled ? "destructive" : "default"} onClick={() => { if (!settings.enabled || confirm("Emergency stop? New enrollment and every self-service QXO workspace will stop until re-enabled.")) void save(!settings.enabled); }}><Power />{settings.enabled ? "Emergency off" : "Enable enrollment"}</Button></div>
    </div>
    <p className="text-xs text-muted-foreground">These database-backed request caps are abuse controls, not a full network denial-of-service shield. Standard authentication email limits and one-time link expiry also apply.</p>
    <div className="space-y-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4" />Super Admin-approved exact domains</h3><div className="flex flex-wrap gap-2"><Input className="max-w-sm" aria-label="Exact QXO email domain" placeholder="qxo.com" value={domain} onChange={(e) => setDomain(e.target.value)} /><Button variant="outline" onClick={() => void approve()}>Approve exact domain</Button></div>
      {domains.map((d) => <div key={d.domain} className="flex flex-wrap items-center gap-3 rounded border border-border p-2 text-sm"><code>{d.domain}</code><Badge variant={d.active ? "default" : "secondary"}>{d.active ? "Approved" : "Revoked"}</Badge><span className="text-xs text-muted-foreground">Exact match only; no subdomains</span><Button size="sm" variant={d.active ? "destructive" : "outline"} onClick={() => void setActive(d, !d.active)}>{d.active ? "Revoke" : "Restore"}</Button></div>)}
    </div>
    <details className="text-xs"><summary className="cursor-pointer font-medium">Enrollment audit ({events.length})</summary><div className="mt-2 divide-y divide-border">{events.map((e) => <div key={e.id} className="grid gap-1 py-2 sm:grid-cols-[11rem_1fr_1fr_1fr]"><span className="text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span><span>{e.action}</span><span>{e.email ?? e.domain ?? "—"}</span><span>{e.company_id ? `Workspace ${e.company_id.slice(0, 8)}` : "—"}</span></div>)}</div></details>
  </section>;
}
