import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { Check, Clipboard, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { PageHead, Panel } from "@/components/app/P2";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { consolidationActionLabel as actionLabel, consolidationHandoffCode, isRecommendedPrimary, loginRecommendationFor, newConsolidationToken, parseConsolidationHandoff } from "@/lib/login-access";
import { cancelLoginConsolidation, confirmLoginConsolidation, getLoginAccess, revokeLoginConsolidation, startLoginConsolidation, verifyLoginConsolidation, type ConsolidationPreview } from "@/lib/login-access.functions";
import { getInternalDemoReadiness } from "@/lib/internal-demo.functions";
import { INTERNAL_DEMO_COMPANY_ID, INTERNAL_DEMO_PARTNERS } from "@/lib/internal-demo";

export const Route = createFileRoute("/_authenticated/dashboard/login-access")({
  head: () => ({ meta: [
    { title: "My Login & Access — StormBuddy" },
    { name: "description", content: "Review your sign-in, companies and verified connected-account access." },
    { property: "og:title", content: "My Login & Access — StormBuddy" },
    { property: "og:description", content: "Consolidate company access with verified possession of both existing accounts." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: LoginAccessPage,
});

type Access = Awaited<ReturnType<typeof getLoginAccess>>;
type RequestRow = Access["requests"][number];

function LoginAccessPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { refresh: refreshCompanies } = useCompany();
  const loadFn = useServerFn(getLoginAccess);
  const startFn = useServerFn(startLoginConsolidation);
  const verifyFn = useServerFn(verifyLoginConsolidation);
  const confirmFn = useServerFn(confirmLoginConsolidation);
  const cancelFn = useServerFn(cancelLoginConsolidation);
  const revokeFn = useServerFn(revokeLoginConsolidation);
  const [access, setAccess] = useState<Access | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [alternate, setAlternate] = useState("");
  const [handoff, setHandoff] = useState("");
  const [handoffEmail, setHandoffEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [verified, setVerified] = useState<ConsolidationPreview | null>(null);

  const load = useCallback(async () => {
    setError("");
    try { setAccess(await loadFn()); } catch (e) { setError(e instanceof Error ? e.message : "Login access could not be loaded."); }
  }, [loadFn]);
  useEffect(() => { void load(); }, [load]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await work(); } catch (e) { const message = e instanceof Error ? e.message : "The action could not be completed."; setError(message); toast.error(message); }
    finally { setBusy(false); }
  };
  const switchAccount = async () => {
    await queryClient.cancelQueries(); queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { redirect: "/dashboard/login-access" } });
  };

  if (!access && !error) return <div className="p-6 text-muted-foreground">Loading your login and company access…</div>;
  if (!access) return <div className="p-6"><PageHead title="My Login & Access" sub="Verified account consolidation" /><p role="alert" className="mt-4 text-destructive">{error}</p></div>;

  const internalPartner = INTERNAL_DEMO_PARTNERS.some((p) => p.userId === access.current.id);
  const recommendation = loginRecommendationFor(access.current.email);
  const recommendedPrimary = isRecommendedPrimary(recommendation, access.current.email);
  const defaultAlternates = recommendation?.alternates ?? [];
  const start = () => run(async () => {
    const token = newConsolidationToken();
    const result = await startFn({ data: { alternateEmail: alternate, token } });
    setHandoff(consolidationHandoffCode(result.requestId, token));
    setHandoffEmail(alternate.trim().toLowerCase());
    setAlternate("");
    await load();
  });
  const verify = () => run(async () => {
    const parsed = parseConsolidationHandoff(verificationCode);
    const result = await verifyFn({ data: parsed });
    setVerified(result); setVerificationCode("");
    await load();
  });
  const confirm = (r: RequestRow) => {
    const additions = r.preview.companies.filter((c) => c.action === "grant");
    if (!additions.length || !window.confirm(`Add ${additions.map((c) => `${c.company} (${c.role})`).join(", ")} to ${r.primary_email}? Platform roles and old logins stay unchanged.`)) return;
    void run(async () => {
      const result = await confirmFn({ data: { requestId: r.id } });
      toast.success(`${result.granted} company ${result.granted === 1 ? "membership" : "memberships"} added to your primary login`);
      await refreshCompanies(); await load();
    });
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHead title="My Login & Access" sub="Use one primary login for your legitimate companies. Both existing accounts must prove recent verified possession before anything changes." />
      {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {!access.current.fresh && <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"><p>For a security-sensitive change, sign in again within the last 30 minutes.</p><Button size="sm" variant="outline" onClick={() => void switchAccount()}>Sign in again</Button></div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Current login">
          <div className="space-y-2 text-sm">
            <p className="flex items-center gap-2 font-medium"><KeyRound className="h-4 w-4 text-primary" />{access.current.email}</p>
            <p className="text-muted-foreground">Methods: {access.current.providers.join(", ") || "email"} · {access.current.confirmed ? "verified email" : "unverified email"}</p>
            <p className="text-muted-foreground">Platform: {access.current.platformRole ? `${access.current.platformRole}${access.current.platformOwner ? " · platform owner" : ""}` : "none"}</p>
            <Badge variant={access.current.fresh ? "default" : "outline"}>{access.current.fresh ? "Recent sign-in verified" : "Fresh sign-in required for changes"}</Badge>
          </div>
        </Panel>
        <Panel title="Recommended primary">
          {recommendation ? <div className="space-y-2 text-sm"><p className="font-medium">{recommendation.person}: {recommendation.primary}</p><p className="text-muted-foreground">{recommendedPrimary ? "You are using the recommended primary." : `For consolidation, start while signed in as ${recommendation.primary}.`}</p>{recommendation.websiteOnly?.map((email) => <p key={email} className="rounded-md bg-muted p-2 text-xs text-muted-foreground">{email} is website-only today. This CRM bridge cannot connect a website account or provide website SSO.</p>)}</div> : <p className="text-sm text-muted-foreground">No owner-supplied recommendation exists for this login. You can still consolidate another confirmed CRM account that belongs to you.</p>}
        </Panel>
      </div>

      <Panel title="Companies available through this login">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{access.memberships.map((m) => <div key={m.companyId} className="rounded-md border border-border p-3 text-sm"><p className="font-medium">{m.company}</p><p className="text-xs text-muted-foreground">{m.role}{m.isSandbox ? " · supplier sandbox" : ""}</p></div>)}</div>
        <p className="mt-3 text-xs text-muted-foreground">After confirmation, use the existing company selector in the toolbar. Records, authorship, subscriptions and companies themselves do not move or merge.</p>
      </Panel>

      {internalPartner && <InternalDemoPanel />}

      <Panel title="1 · Start from your primary account">
        <p className="mb-3 text-sm text-muted-foreground">Enter your other confirmed CRM email. This creates a one-time code that expires in 60 minutes. No email is sent and no access changes yet.</p>
        {defaultAlternates.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{defaultAlternates.map((email) => <Button key={email} type="button" size="sm" variant="outline" onClick={() => setAlternate(email)}>{email}</Button>)}</div>}
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void start(); }}>
          <div className="flex-1"><Label htmlFor="alternate-email">Alternate CRM email</Label><Input id="alternate-email" type="email" value={alternate} onChange={(e) => setAlternate(e.target.value)} required disabled={busy || !access.current.fresh || Boolean(recommendation && !recommendedPrimary)} /></div>
          <Button className="self-end" disabled={busy || !access.current.fresh || !alternate || Boolean(recommendation && !recommendedPrimary)}>Create verification code</Button>
        </form>
        {handoff && <div className="mt-4 rounded-md border border-primary/30 bg-primary/5 p-3"><p className="text-sm font-semibold">2 · Verify {handoffEmail}</p><p className="mt-1 text-xs text-muted-foreground">Copy this code, sign out, sign in to that exact account, return here and paste it below. It works once.</p><Textarea aria-label="One-time handoff code" readOnly value={handoff} className="mt-3 font-mono text-xs" rows={3} /><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(handoff).then(() => toast.success("One-time code copied")); }}><Clipboard className="mr-2 h-4 w-4" />Copy code</Button><Button size="sm" onClick={() => void switchAccount()}><LogOut className="mr-2 h-4 w-4" />Sign out & verify alternate</Button></div></div>}
      </Panel>

      <Panel title="2 · Verify the alternate account">
        <p className="mb-3 text-sm text-muted-foreground">While signed in to the alternate account, paste the complete code. Only then can either account see the affected-company preview.</p>
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void verify(); }}><Label htmlFor="verification-code">One-time handoff code</Label><Textarea id="verification-code" value={verificationCode} onChange={(e) => setVerificationCode(e.target.value)} className="font-mono text-xs" rows={3} required /><div><Button disabled={busy || !access.current.fresh || !verificationCode}>Verify alternate & preview</Button></div></form>
        {verified && <div className="mt-4"><Preview preview={verified} /><p className="mt-3 text-sm text-muted-foreground">No membership has changed. Sign out and return to <strong>{verified.primaryEmail}</strong> to confirm.</p><Button className="mt-3" variant="outline" onClick={() => void switchAccount()}>Return to primary account</Button></div>}
      </Panel>

      <Panel title="Connected accounts & confirmations">
        {access.requests.length === 0 ? <p className="text-sm text-muted-foreground">No alternate accounts are connected or awaiting verification.</p> : <div className="space-y-4">{access.requests.map((r) => <RequestCard key={r.id} request={r} currentUser={access.current.id} fresh={access.current.fresh} busy={busy} onConfirm={() => confirm(r)} onCancel={() => void run(async () => { await cancelFn({ data: { requestId: r.id } }); await load(); })} onRevoke={() => {
          const reason = window.prompt("Reason for revoking these bridged company memberships?"); if (!reason) return;
          void run(async () => { await revokeFn({ data: { requestId: r.id, reason } }); toast.success("Bridged company access revoked; both original logins remain"); await refreshCompanies(); await load(); });
        }} />)}</div>}
      </Panel>

      <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground"><ShieldCheck className="mr-2 inline h-4 w-4 text-primary" />This is access consolidation, not an auth-user merge. Platform owner/super-admin roles are never copied; supplier sandboxes are excluded; old accounts stay usable. Google sign-in and existing-account email links remain available on the normal StormBuddy Login.</div>
    </div>
  );
}

function InternalDemoPanel() {
  const navigate = useNavigate();
  const { active, setActive } = useCompany();
  const load = useServerFn(getInternalDemoReadiness);
  const [data, setData] = useState<Awaited<ReturnType<typeof getInternalDemoReadiness>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { load().then(setData).catch((e: Error) => setError(e.message)); }, [load]);
  return <Panel title="Internal demo readiness · Top Of The House Professionals">
    <p className="mb-3 text-sm text-muted-foreground">Permitted means your internal UI and tool access is authorized. Connected and tested are reported separately; this grant is not a paid subscription and enables no external delivery, orders, calls or charges.</p>
    {active.companyId !== INTERNAL_DEMO_COMPANY_ID && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"><p>You are currently viewing {active.name}.</p><Button size="sm" onClick={() => { setActive(INTERNAL_DEMO_COMPANY_ID); void navigate({ to: "/dashboard" }); }}>Open internal demo company</Button></div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!data && !error && <p className="text-sm text-muted-foreground">Checking company tools and connections…</p>}
    {data && <>
      <div className="mb-4 flex flex-wrap gap-2">{data.partners.map((p) => <Badge key={p.userId} variant={p.role === "owner" ? "default" : "destructive"}>{p.person}: {p.role}</Badge>)}<Badge variant="outline">No Stripe subscription created</Badge><Badge variant="outline">External actions unchanged</Badge></div>
      <div className="overflow-x-auto rounded-md border border-border"><table className="w-full min-w-[760px] text-sm"><thead className="bg-muted text-left"><tr><th className="p-2">Tool</th><th className="p-2">Permitted</th><th className="p-2">Connected</th><th className="p-2">Tested / evidence</th></tr></thead><tbody>{data.tools.map((t) => <tr key={t.tool} className="border-t border-border align-top"><td className="p-2 font-medium">{t.tool}{t.note && <p className="mt-1 max-w-xs text-xs font-normal text-muted-foreground">{t.note}</p>}</td><td className="p-2"><Badge variant="default">Yes · internal demo</Badge></td><td className="max-w-xs p-2">{t.connected}</td><td className="max-w-xs p-2 text-muted-foreground">{t.tested}</td></tr>)}</tbody></table></div>
    </>}
  </Panel>;
}

function Preview({ preview }: { preview: ConsolidationPreview }) {
  return <div className="overflow-x-auto rounded-md border border-border"><table className="w-full text-sm"><thead className="bg-muted text-left"><tr><th className="p-2">Company</th><th className="p-2">Role</th><th className="p-2">Result</th></tr></thead><tbody>{preview.companies.length ? preview.companies.map((c) => <tr key={c.companyId} className="border-t border-border"><td className="p-2">{c.company}</td><td className="p-2">{c.role}</td><td className="p-2">{actionLabel[c.action] ?? c.action}</td></tr>) : <tr><td colSpan={3} className="p-3 text-muted-foreground">This alternate account has no company memberships to consolidate.</td></tr>}</tbody></table></div>;
}

function RequestCard({ request: r, currentUser, fresh, busy, onConfirm, onCancel, onRevoke }: { request: RequestRow; currentUser: string; fresh: boolean; busy: boolean; onConfirm: () => void; onCancel: () => void; onRevoke: () => void }) {
  const pending = ["awaiting_alternate", "awaiting_primary"].includes(r.preview.status);
  const canConfirm = r.preview.status === "awaiting_primary" && currentUser === r.primary_user_id && r.preview.companies.some((c) => c.action === "grant");
  return <div className="rounded-md border border-border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-medium">{r.primary_email} <span className="text-muted-foreground">←</span> {r.alternate_email}</p><p className="text-xs text-muted-foreground">Created {new Date(r.created_at).toLocaleString()} · expires {new Date(r.expires_at).toLocaleString()}</p></div><Badge variant={r.preview.status === "active" ? "default" : r.preview.status === "revoked" || r.preview.status === "expired" ? "destructive" : "outline"}>{r.preview.status.replaceAll("_", " ")}</Badge></div>{r.preview.status !== "awaiting_alternate" && <div className="mt-3"><Preview preview={r.preview} /></div>}<div className="mt-3 flex flex-wrap gap-2">{canConfirm && <Button size="sm" disabled={!fresh || busy} onClick={onConfirm}><Check className="mr-2 h-4 w-4" />3 · Confirm company access</Button>}{pending && <Button size="sm" variant="outline" disabled={busy} onClick={onCancel}>Cancel request</Button>}{r.preview.status === "active" && <Button size="sm" variant="destructive" disabled={!fresh || busy} onClick={onRevoke}>Revoke bridged access</Button>}</div></div>;
}
