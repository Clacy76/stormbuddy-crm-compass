import { Bot, BookOpen, Building2, CalendarDays, ClipboardCheck, CloudLightning, Contact, DraftingCompass, FileSignature, FileText, Globe, GraduationCap, Handshake, HardHat, Headset, Home, KeyRound, Landmark, LayoutDashboard, Library, Lightbulb, LineChart, Mail, Mailbox, MapPinned, Megaphone, MessageSquare, Package, Phone, Puzzle, ScanLine, Settings, ShieldCheck, Store, UserCog, Users, UsersRound, Wallet, Hammer } from "lucide-react";
import { canSeePage, type Perms } from "@/lib/permissions";
import type { DashRole } from "@/lib/dashboard-layout";
import { INTERNAL_SALES_PAGES, isInternalSales } from "@/lib/sales-prospects";

export interface DashboardNavItem {
  to: string;
  label: string;
  icon: typeof Wallet;
}
export interface DashboardNavGroup {
  label: string;
  icon: typeof Wallet;
  items: readonly DashboardNavItem[];
}

export const directNavigation = [
  { to: "/dashboard", label: "Command Center", icon: LayoutDashboard },
  { to: "/dashboard/calendar", label: "Calendar", icon: CalendarDays },
] as const satisfies readonly DashboardNavItem[];

const sales: DashboardNavGroup = {
  label: "Sales", icon: Users,
  items: [
    { to: "/dashboard/leads", label: "Leads", icon: Users },
    { to: "/dashboard/lead-generation", label: "Lead Generation", icon: Megaphone },
    { to: "/dashboard/health-reports", label: "Property Inspection", icon: ClipboardCheck },
    { to: "/dashboard/estimates", label: "Estimates", icon: FileText },
    { to: "/dashboard/plan-builder", label: "Plan Builder", icon: DraftingCompass },
    { to: "/dashboard/proposals", label: "Proposals", icon: FileText },
    { to: "/dashboard/agreements", label: "Documents & Contracts", icon: FileSignature },
    { to: "/dashboard/campaigns", label: "Storm Campaigns", icon: CloudLightning },
  ],
};
const field: DashboardNavGroup = {
  label: "Field", icon: MapPinned,
  items: [
    { to: "/dashboard/storm", label: "Storm Intelligence & Canvassing", icon: CloudLightning },
    { to: "/dashboard/first-on-the-door", label: "First on the Door", icon: ShieldCheck },
    { to: "/dashboard/proactive-outreach", label: "Proactive Outreach", icon: Mailbox },
    { to: "/dashboard/measurements", label: "Measurements", icon: ScanLine },
    { to: "/dashboard/buddy-build", label: "Buddy Build", icon: Globe },
  ],
};
const operationsItems: DashboardNavItem[] = [
  { to: "/dashboard/jobs", label: "Jobs", icon: Hammer },
  { to: "/dashboard/commercial", label: "Commercial Roofing", icon: Building2 },
  { to: "/dashboard/production", label: "Production Schedule", icon: CalendarDays },
  { to: "/dashboard/materials", label: "Material Order", icon: Package },
  { to: "/dashboard/purchasing", label: "Purchasing", icon: Package },
  { to: "/dashboard/supplements", label: "Stormy Supplements", icon: FileText },
  { to: "/dashboard/crews", label: "Crew Portal", icon: HardHat },
  { to: "/dashboard/vendors", label: "My Vendors", icon: Contact },
  { to: "/dashboard/trade-connect", label: "Trade Connect", icon: Handshake },
];
export const teamNavigationItem: DashboardNavItem = { to: "/dashboard/team", label: "My Team", icon: UsersRound };
const communications: DashboardNavGroup = {
  label: "Communications", icon: MessageSquare,
  items: [
    { to: "/dashboard/chat", label: "Chat", icon: MessageSquare },
    { to: "/dashboard/email", label: "Email", icon: Mail },
    { to: "/dashboard/customer-progress", label: "Customer Progress", icon: Users },
    { to: "/dashboard/support", label: "Help Center", icon: Headset },
  ],
};
const analyticsItem: DashboardNavItem = { to: "/dashboard/analytics", label: "System Analytics", icon: LineChart };
const accountingItem: DashboardNavItem = { to: "/dashboard/accounting", label: "Accounting", icon: Wallet };
const businessCore: DashboardNavItem[] = [
  accountingItem,
  { to: "/dashboard/job-profit", label: "Job Profitability", icon: LineChart },
  { to: "/dashboard/lenders", label: "Lenders", icon: Landmark },
  { to: "/dashboard/templates", label: "Templates", icon: Library },
  { to: "/dashboard/marketing", label: "Marketing Center", icon: Megaphone },
  { to: "/dashboard/harborshield", label: "HarborShield 360", icon: ShieldCheck },
  { to: "/home", label: "View as homeowner", icon: Home },
];
const businessTools: DashboardNavItem[] = [
  { to: "/dashboard/marketplace", label: "Marketplace", icon: Store },
  { to: "/dashboard/stormy", label: "Stormy AI Assistant", icon: Bot },
  { to: "/dashboard/jackie", label: "Inbound Receptionist", icon: Phone },
  { to: "/dashboard/outbound-calls", label: "Jackie Outbound", icon: Phone },
  { to: "/dashboard/academy", label: "Academy", icon: GraduationCap },
  { to: "/dashboard/guides", label: "Guides & Downloads", icon: BookOpen },
  { to: "/dashboard/wishbox", label: "WishBox", icon: Lightbulb },
];
const loginAccessItem: DashboardNavItem = { to: "/dashboard/login-access", label: "My Login & Access", icon: KeyRound };
const settingsPageItem: DashboardNavItem = { to: "/dashboard/admin", label: "Settings", icon: Settings };
const settingsItems: DashboardNavItem[] = [
  loginAccessItem,
  { to: "/dashboard/integrations", label: "Integrations", icon: Puzzle },
  { to: "/dashboard/audit", label: "User audit log", icon: UserCog },
  { to: "/dashboard/access", label: "System Status & Connections", icon: ShieldCheck },
  settingsPageItem,
];

/** One canonical route inventory; permissions only hide entries, never grant new access. */
export function dashboardNavigationFor(role: DashRole, perms: Perms, kind: string = "contractor") {
  const internal = isInternalSales(kind);
  const payOnly = perms("accounting") === "none" && perms("payroll") === "none" && perms("commissions") !== "none";
  const includeTeam = role === "pm" || role === "owner" || role === "sales_manager";
  const operations: DashboardNavGroup = { label: "Operations", icon: Hammer, items: includeTeam ? [...operationsItems, teamNavigationItem] : operationsItems };
  const business: DashboardNavGroup = {
    label: "Business", icon: Landmark,
    items: [analyticsItem, ...(payOnly ? [{ ...accountingItem, label: "My Pay" }] : businessCore), ...businessTools],
  };
  const settings: DashboardNavGroup = { label: "Settings & Admin", icon: Settings, items: payOnly ? [loginAccessItem, settingsPageItem] : settingsItems };
  // The internal sales workspace reuses the same inventory with fewer entries and one relabel; it adds no page of its own.
  const visibleGroup = (group: DashboardNavGroup): DashboardNavGroup => ({ ...group, items: group.items
    .filter((item) => canSeePage(item.to, perms) && (item.to !== "/dashboard/access" || role === "owner") && (!internal || INTERNAL_SALES_PAGES.includes(item.to)))
    .map((item) => (internal && item.to === "/dashboard/leads" ? { ...item, label: "Business Prospects" } : item)) });
  const groups = [sales, field, operations, communications, business].map(visibleGroup).filter((group) => group.items.length > 0);
  const visibleSettings = visibleGroup(settings);
  const direct = directNavigation.filter((item) => canSeePage(item.to, perms) && (!internal || INTERNAL_SALES_PAGES.includes(item.to)));
  const all = [...direct, ...groups.flatMap((group) => group.items), ...visibleSettings.items];
  return { direct, groups, settings: visibleSettings, all };
}

/** Stable labels for breadcrumbs/restricted states, independent of previewed role visibility. */
export const allNavigationItems: readonly DashboardNavItem[] = [
  ...directNavigation,
  ...sales.items,
  ...field.items,
  ...operationsItems,
  teamNavigationItem,
  ...communications.items,
  analyticsItem,
  ...businessCore,
  ...businessTools,
  ...settingsItems,
];
