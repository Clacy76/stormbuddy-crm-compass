import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { DashRole } from "@/lib/dashboard-layout";
import type { Override } from "@/lib/permissions";
import { genericCompanyInviteRequest } from "@/lib/crm-access";
import { canReadPlatform } from "@/lib/platform-admin";
import { preferredCompanyId } from "@/lib/internal-demo";

export interface Membership { companyId: string; name: string; role: DashRole; isSandbox: boolean; kind: string }
interface CompanyState {
  userId: string; email: string; displayName: string; isSuperAdmin: boolean;
  companies: Membership[]; active: Membership;
  setActive: (id: string) => void; refresh: () => Promise<void>;
  overrides: Override[]; reloadPermissions: () => Promise<void>;
}
const Ctx = createContext<CompanyState | null>(null);
const KEY = "sb-company";

/** Loads the signed-in user's companies. Roles come from the database, never the browser. */
export function CompanyProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState<{ id: string; email: string; name: string } | null>(null);
  const [companies, setCompanies] = useState<Membership[] | null>(null);
  const [platformRole, setPlatformRole] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const reloadPermissions = useCallback(async () => {
    if (!activeId) return;
    const { data } = await supabase.from("role_permissions").select("role, area, action, scope").eq("company_id", activeId);
    setOverrides(data ?? []);
  }, [activeId]);
  useEffect(() => { void reloadPermissions(); }, [reloadPermissions]);

  const refresh = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const [{ data: prof }, { data: platform }] = await Promise.all([
      supabase.from("profiles").select("display_name").eq("id", u.user.id).maybeSingle(),
      supabase.from("platform_roles").select("role").eq("user_id", u.user.id).maybeSingle(),
    ]);
    setUser({ id: u.user.id, email: u.user.email ?? "", name: prof?.display_name || u.user.email || "" });
    setPlatformRole(platform?.role ?? null);
    const { data, error } = await supabase.from("company_members").select("company_id, role, companies(name, is_sandbox, kind)").eq("user_id", u.user.id);
    if (error) { toast.error("Couldn't load your companies"); return; }
    const list = (data ?? []).map((m) => { const company = m.companies as { name: string; is_sandbox: boolean; kind: string } | null; return { companyId: m.company_id, role: m.role as DashRole, name: company?.name ?? "Company", isSandbox: company?.is_sandbox ?? false, kind: company?.kind ?? "contractor" }; });
    if (!list.length) {
      const { count } = await supabase.from("homeowner_links").select("id", { count: "exact", head: true }).eq("homeowner_id", u.user.id).is("revoked_at", null);
      if (count) { window.location.replace("/home"); return; }
    }
    setCompanies(list);
    setActiveId((cur) => preferredCompanyId(u.user.id, list, cur ?? localStorage.getItem(KEY)));
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const platformOnly = companies?.length === 0 && canReadPlatform(platformRole);
  useEffect(() => {
    if (platformOnly) void navigate({ to: "/super-admin", replace: true });
  }, [navigate, platformOnly]);
  useEffect(() => {
    if (!user || companies === null || companies.length > 0 || platformOnly) return;
    const timer = window.setInterval(() => { void refresh(); }, 10000);
    return () => window.clearInterval(timer);
  }, [companies?.length, platformOnly, refresh, user]);

  const setActive = (id: string) => { localStorage.setItem(KEY, id); setActiveId(id); };
  if (platformOnly) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Opening your admin dashboard…</div>;
  if (!companies || !user) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading your account…</div>;
  const active = companies.find((c) => c.companyId === activeId);
  if (!active) return <Onboarding email={user.email} onCheck={refresh} onDone={async (id) => { localStorage.setItem(KEY, id); setActiveId(id); await refresh(); }} />;
  return <Ctx.Provider value={{ userId: user.id, email: user.email, displayName: user.name, isSuperAdmin: platformRole === "super_admin", companies, active, setActive, refresh, overrides, reloadPermissions }}>{children}</Ctx.Provider>;
}

export function useCompany() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCompany requires CompanyProvider");
  return c;
}
export const useCompanyOptional = () => useContext(Ctx);

export async function signOut() {
  localStorage.removeItem(KEY);
  localStorage.removeItem("sb-dash-role");
  await supabase.auth.signOut();
  window.location.replace("/auth");
}

function Onboarding({ email, onCheck, onDone }: { email: string; onCheck: () => Promise<void>; onDone: (id: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [request, setRequest] = useState<{ status: string; company_name: string; decision_note: string } | null | undefined>(undefined);
  const loadRequest = useCallback(async () => {
    const { data } = await supabase.from("crm_access_requests").select("status, company_name, decision_note").order("created_at", { ascending: false }).limit(1).maybeSingle();
    setRequest(data ?? null);
  }, []);
  useEffect(() => { void loadRequest(); }, [loadRequest]);
  const join = async () => {
    setBusy(true);
    const invite = genericCompanyInviteRequest(code);
    const { data, error } = await supabase.rpc(invite.rpc, invite.args);
    setBusy(false);
    if (error || !data) return void toast.error(error?.message ?? "That code is invalid, disabled or already used. Check it and try again.");
    await onDone(data);
  };
  const ask = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("request_crm_access", { _company_name: name, _note: note });
    setBusy(false);
    if (error) return void toast.error(error.message);
    toast.success("Request sent for review");
    await loadRequest();
  };
  const pending = request?.status === "pending";
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <div className="grid w-full max-w-md gap-4 rounded-xl border border-border bg-card p-6">
        <div><h1 className="font-display text-xl font-bold">{pending ? "Your company access is pending" : "Activate your CRM access"}</h1>
          <p className="text-sm text-muted-foreground">{pending
            ? `We received the ${email} request for “${request?.company_name}”. This is a company request, not a partner administrator approval. A Storm Buddy admin will review it.`
            : "Signing in doesn't open the CRM by itself. Join with an invitation from your company owner, or request access for a new company. Supplier connections are optional and separate."}</p></div>
        <p className="rounded-md border border-border bg-muted p-3 text-xs text-muted-foreground">Partner or administrator? Open your exact-email administrator invitation. Once accepted, you go straight to Super Admin and do not need company approval.</p>
        {pending && <div className="grid gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => { setBusy(true); void Promise.all([onCheck(), loadRequest()]).finally(() => setBusy(false)); }}>{busy ? "Checking…" : "Check access again"}</Button><p className="text-xs text-muted-foreground">Access also refreshes automatically every 10 seconds.</p></div>}
        {request?.status === "rejected" && <p className="rounded-md border border-border bg-muted p-3 text-sm">Your last request wasn't approved.{request.decision_note ? ` Note: ${request.decision_note}` : ""} You can send a new one.</p>}
        {request?.status === "withdrawn" && <p className="rounded-md border border-border bg-muted p-3 text-sm">Your previous company request was withdrawn.{request.decision_note ? ` ${request.decision_note}` : ""}</p>}
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void join(); }}>
          <Input aria-label="Company invite code" placeholder="Company invite code" value={code} onChange={(e) => setCode(e.target.value)} required />
          <Button type="submit" disabled={busy}>Join with company invite code</Button>
        </form>
        {request !== undefined && !pending && (
          <form className="grid gap-2 border-t border-border pt-4" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
            <Input aria-label="Company name" placeholder="Company name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
            <Input aria-label="Note for reviewer" placeholder="Anything we should know? (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            <Button type="submit" variant="outline" disabled={busy}>Request access for a new company</Button>
          </form>
        )}
        <button className="text-xs text-muted-foreground underline" onClick={() => void signOut()}>Not {email}? Sign out and use the correct account</button>
      </div>
    </div>
  );
}
