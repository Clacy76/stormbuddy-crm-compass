/**
 * Permission model. Mirrors the database function default_scope() — the database is the real gate;
 * this copy only decides what the menus and buttons show.
 */
export type Role = "owner" | "sales_manager" | "sales" | "pm" | "office" | "crew" | "admin";
export type Area = "leads" | "customers" | "jobs" | "appointments" | "messages" | "vendors" | "health_reports" | "proposals" | "accounting" | "payroll" | "commissions" | "job_costs" | "purchasing" | "schedule" | "campaigns" | "admin" | "integrations";
export type Action = "view" | "create" | "edit" | "delete" | "approve" | "export" | "manage";
export type Scope = "none" | "own" | "assigned" | "team" | "company";

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner", sales_manager: "Sales manager", sales: "Sales rep", pm: "Project manager",
  office: "Office manager", crew: "Crew / subcontractor", admin: "Company administrator",
};
export const ALL_ROLES = Object.keys(ROLE_LABELS) as Role[];
export const AREAS: { id: Area; label: string }[] = [
  { id: "leads", label: "Leads" }, { id: "customers", label: "Customers" }, { id: "jobs", label: "Jobs" },
  { id: "appointments", label: "Appointments" }, { id: "messages", label: "Messages" }, { id: "health_reports", label: "Property Inspection" },
  { id: "proposals", label: "Proposals" }, { id: "vendors", label: "Vendors" }, { id: "schedule", label: "Production schedule" },
  { id: "campaigns", label: "Storm campaigns" }, { id: "purchasing", label: "Purchasing" }, { id: "job_costs", label: "Job budgets & costs" },
  { id: "accounting", label: "Company accounting" }, { id: "payroll", label: "Payroll" }, { id: "commissions", label: "Commissions" },
  { id: "admin", label: "Users & settings" }, { id: "integrations", label: "Integrations" },
];
export const ACTIONS: Action[] = ["view", "create", "edit", "delete", "approve", "export", "manage"];
export const SCOPES: Scope[] = ["none", "own", "assigned", "team", "company"];
export const SCOPE_LABELS: Record<Scope, string> = { none: "No access", own: "Own", assigned: "Assigned", team: "Team", company: "Company-wide" };

const RECORDS: Area[] = ["leads", "customers", "appointments", "messages", "health_reports", "proposals"];
const pick = (action: Action, allowed: Action[], scope: Scope): Scope => (allowed.includes(action) ? scope : "none");

export function defaultScope(role: Role, area: Area, action: Action): Scope {
  switch (role) {
    case "owner": return "company";
    case "admin": return area === "admin" || area === "integrations" ? "company" : "none";
    case "sales_manager":
      if (RECORDS.includes(area)) return "team";
      if (area === "jobs" || area === "commissions") return pick(action, ["view", "export"], "team");
      if (area === "campaigns") return "company";
      if (area === "schedule") return pick(action, ["view"], "company");
      if (area === "vendors") return pick(action, ["view"], "company");
      return "none";
    case "sales":
      if (RECORDS.includes(area)) return pick(action, ["view", "create", "edit", "export"], "own");
      if (area === "jobs") return pick(action, ["view"], "own");
      if (area === "commissions") return pick(action, ["view", "export"], "own");
      if (area === "schedule" || area === "campaigns") return pick(action, ["view"], "company");
      if (area === "vendors") return pick(action, ["view"], "company");
      return "none";
    case "pm":
      if (area === "jobs") return pick(action, ["view", "create", "edit", "export", "approve"], "assigned");
      if (area === "customers" || area === "appointments" || area === "messages" || area === "health_reports") return pick(action, ["view", "create", "edit"], "assigned");
      if (area === "schedule" || area === "purchasing") return action === "delete" ? "none" : "company";
      if (area === "vendors") return pick(action, ["view"], "company");
      if (area === "job_costs") return pick(action, ["view", "edit"], "assigned");
      if (area === "campaigns") return pick(action, ["view"], "company");
      return "none";
    case "office":
      if (["leads", "customers", "jobs", "appointments", "messages", "proposals", "accounting", "schedule"].includes(area)) return "company";
      if (area === "vendors") return pick(action, ["view"], "company");
      if (["health_reports", "purchasing", "campaigns", "job_costs"].includes(area)) return pick(action, ["view", "export"], "company");
      return "none";
    case "crew":
      if (area === "jobs") return pick(action, ["view", "edit"], "assigned");
      if (area === "health_reports") return pick(action, ["view", "create"], "assigned");
      if (area === "schedule") return pick(action, ["view"], "company");
      return "none";
  }
}

export interface Override { role: string; area: string; action: string; scope: string }
export type Perms = (area: Area, action?: Action) => Scope;

/** The effective permissions for a role, using the company's saved overrides. Owners always have everything. */
export function permsFor(role: Role, overrides: Override[]): Perms {
  return (area, action = "view") => {
    if (role === "owner") return "company";
    // Vendor/crew authority is not an assignable role override. The database
    // applies the same rule, so forged overrides cannot widen management.
    if (area === "vendors" && action !== "view") return "none";
    const o = overrides.find((x) => x.role === role && x.area === area && x.action === action);
    return (o?.scope as Scope | undefined) ?? defaultScope(role, area, action);
  };
}

/** Which permission each page needs. Pages not listed are open to every member. */
export const PAGE_NEEDS: Partial<Record<string, Area>> = {
  "/dashboard/leads": "leads", "/dashboard/first-on-the-door": "leads", "/dashboard/canvassing": "leads", "/dashboard/lead-generation": "leads",
  "/dashboard/buddyscope": "leads", "/dashboard/measurements": "leads", "/dashboard/estimates": "proposals", "/dashboard/plan-builder": "proposals", "/dashboard/proposals": "proposals", "/dashboard/agreements": "proposals",
  "/dashboard/campaigns": "campaigns", "/dashboard/proactive-outreach": "campaigns", "/dashboard/health-reports": "health_reports",
  "/dashboard/jobs": "jobs", "/dashboard/crews": "jobs", "/dashboard/production": "schedule", "/dashboard/materials": "purchasing",
  "/dashboard/purchasing": "purchasing", "/dashboard/supplements": "jobs", "/dashboard/commercial": "jobs", "/dashboard/vendors": "vendors", "/dashboard/trade-connect": "vendors",
  "/dashboard/chat": "messages", "/dashboard/email": "messages", "/dashboard/customer-progress": "customers",
  "/dashboard/job-profit": "job_costs", "/dashboard/lenders": "accounting", "/dashboard/harborshield": "customers",
  "/dashboard/integrations": "integrations", "/dashboard/audit": "admin", "/dashboard/templates": "admin",
  "/dashboard/storm": "leads", "/dashboard/analytics": "accounting", "/dashboard/calendar": "appointments",
};

/** Accounting page shows when the person has any money area (books, payroll, or their own pay). */
export const VENDOR_MANAGEMENT_PATHS = ["/dashboard/crews", "/dashboard/vendors", "/dashboard/trade-connect"] as const;
export const canManageVendors = (p: Perms): boolean => p("vendors", "manage") === "company";

export function canSeePage(path: string, p: Perms): boolean {
  if ((VENDOR_MANAGEMENT_PATHS as readonly string[]).includes(path)) return canManageVendors(p);
  if (path === "/dashboard/accounting") return p("accounting") !== "none" || p("payroll") !== "none" || p("commissions") !== "none";
  // Planning a mailer is for the owner and people allowed to edit campaigns; view-only roles do not get the page.
  if (path.startsWith("/dashboard/proactive-outreach")) return p("campaigns", "edit") !== "none";
  const need = PAGE_NEEDS[path] ?? PAGE_NEEDS[path.split("/").slice(0, 3).join("/")];
  return !need || p(need) !== "none";
}
