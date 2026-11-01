import { useEffect, useState } from "react";
import type { DashRole } from "./dashboard-layout";
import { useCompanyOptional } from "./company";

const KEY = "sb-dash-role";
const EVENT = "sb-dash-role-change";
import { ALL_ROLES, permsFor, type Perms } from "./permissions";
const isRole = (r: string | null): r is DashRole => !!r && (ALL_ROLES as string[]).includes(r);

/** Owners can preview other roles' screens. This only changes what is shown — the database still decides access. */
export function setDashRole(role: DashRole) {
  localStorage.setItem(KEY, role);
  window.dispatchEvent(new Event(EVENT));
}

/** The role the screens are laid out for: your real role, or an owner's preview choice. */
export function useDashRole(): DashRole {
  const company = useCompanyOptional();
  const actual = company?.active.role ?? "sales";
  const [preview, setPreview] = useState<DashRole | null>(null);
  useEffect(() => {
    const read = () => { const r = localStorage.getItem(KEY); setPreview(isRole(r) ? r : null); };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener("storage", read); };
  }, []);
  return actual === "owner" && preview ? preview : actual;
}

/** Your real role in the active company, straight from the database. */
export function useActualRole(): DashRole {
  return useCompanyOptional()?.active.role ?? "sales";
}

/** What the current screens may show: permissions for the shown role (preview or real). The database still enforces the real role. */
export function usePerms(): Perms {
  const role = useDashRole();
  const overrides = useCompanyOptional()?.overrides ?? [];
  return permsFor(role, overrides);
}
