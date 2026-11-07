import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { DashRole } from "@/lib/dashboard-layout";
import type { Override } from "@/lib/permissions";

export interface Membership { companyId: string; name: string; role: DashRole }
interface CompanyState {
  userId: string; email: string; displayName: string;
  companies: Membership[]; active: Membership;
  setActive: (id: string) => void; refresh: () => Promise<void>;
  overrides: Override[]; reloadPermissions: () => Promise<void>;
}
const Ctx = createContext<CompanyState | null>(null);
const KEY = "sb-company";

/** Loads the signed-in user's companies. Roles come from the database, never the browser. */
export function CompanyProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<{ id: string; email: string; name: string } | null>(null);
  const [companies, setCompanies] = useState<Membership[] | null>(null);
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
    const { data: prof } = await supabase.from("profiles").select("display_name").eq("id", u.user.id).maybeSingle();
    setUser({ id: u.user.id, email: u.user.email ?? "", name: prof?.display_name || u.user.email || "" });
    const { data, error } = await supabase.from("company_members").select("company_id, role, companies(name)").eq("user_id", u.user.id);
    if (error) { toast.error("Couldn't load your companies"); return; }
    const list = (data ?? []).map((m) => ({ companyId: m.company_id, role: m.role as DashRole, name: (m.companies as { name: string } | null)?.name ?? "Company" }));
    if (!list.length) {
      const { count } = await supabase.from("homeowner_links").select("id", { count: "exact", head: true }).eq("homeowner_id", u.user.id).is("revoked_at", null);
      if (count) { window.location.replace("/home"); return; }
    }
    setCompanies(list);
    setActiveId((cur) => {
      const saved = cur ?? localStorage.getItem(KEY);
      return list.some((c) => c.companyId === saved) ? saved : list[0]?.companyId ?? null;
    });
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const setActive = (id: string) => { localStorage.setItem(KEY, id); setActiveId(id); };
  if (!companies || !user) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading your account…</div>;
  const active = companies.find((c) => c.companyId === activeId);
  if (!active) return <Onboarding onDone={async (id) => { localStorage.setItem(KEY, id); setActiveId(id); await refresh(); }} />;
  return <Ctx.Provider value={{ userId: user.id, email: user.email, displayName: user.name, companies, active, setActive, refresh, overrides, reloadPermissions }}>{children}</Ctx.Provider>;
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

function Onboarding({ onDone }: { onDone: (id: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<{ data: string | null; error: { message: string } | null }>) => {
    setBusy(true);
    const { data, error } = await fn();
    setBusy(false);
    if (error || !data) return void toast.error(error?.message ?? "That code is invalid, disabled or already used. Check it and try again.");
    await onDone(data);
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <div className="grid w-full max-w-md gap-4 rounded-xl border border-border bg-card p-6">
        <div><h1 className="font-display text-xl font-bold">Set up your company</h1><p className="text-sm text-muted-foreground">Start a new roofing company, or join one with an invite code from your owner.</p></div>
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => await supabase.rpc("create_company", { _name: name })); }}>
          <Input aria-label="Company name" placeholder="Company name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Button type="submit" disabled={busy}>Create company (you'll be the owner)</Button>
        </form>
        <form className="grid gap-2 border-t border-border pt-4" onSubmit={(e) => { e.preventDefault(); void run(async () => /^(QXO|SRS|ABC)-/i.test(code.trim()) ? await supabase.rpc("accept_sandbox_invite", { _code: code }) : await supabase.rpc("accept_invite", { _code: code })); }}>
          <Input aria-label="Invite code" placeholder="Invite code (partner demo codes start with QXO-, SRS- or ABC-)" value={code} onChange={(e) => setCode(e.target.value)} required />
          <Button type="submit" variant="outline" disabled={busy}>Join with invite code</Button>
        </form>
        <button className="text-xs text-muted-foreground underline" onClick={() => void signOut()}>Sign out</button>
      </div>
    </div>
  );
}
