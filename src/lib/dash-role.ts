import { useEffect, useState } from "react";
import type { DashRole } from "./dashboard-layout";

const KEY = "sb-dash-role";
const EVENT = "sb-dash-role-change";
const isRole = (r: string | null): r is DashRole => r === "owner" || r === "sales" || r === "pm" || r === "office";

/** Switch the "Viewing as" role everywhere at once (menu, dashboard, pay pages). */
export function setDashRole(role: DashRole) {
  localStorage.setItem(KEY, role);
  window.dispatchEvent(new Event(EVENT));
}

export function useDashRole(): DashRole {
  const [role, setRole] = useState<DashRole>("owner");
  useEffect(() => {
    const read = () => { const r = localStorage.getItem(KEY); if (isRole(r)) setRole(r); };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener("storage", read); };
  }, []);
  return role;
}
