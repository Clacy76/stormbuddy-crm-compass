import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { CloudLightning, Headset, LayoutDashboard, Package, Settings, Store, Users, Hammer, CalendarDays, MapPinned, MessageSquare, ShieldCheck, Contact, Bot, LineChart, UserCog, Puzzle, Mail, FileSignature, FileText, Megaphone, Landmark, GraduationCap, ScanLine, Handshake, ChevronDown, ChevronRight, Wallet, Star, UsersRound, ClipboardCheck, HardHat, Home, BookOpen } from "lucide-react";
import { useDashRole, usePerms } from "@/lib/dash-role";
import { canSeePage, type Perms } from "@/lib/permissions";
import { Restricted } from "@/components/app/P2";
import { CompanyProvider, useCompany } from "@/lib/company";
import { LanguageProvider, LanguageToggle } from "@/components/app/Language";
import { AccountMenu } from "@/components/app/AccountMenu";
import type { DashRole } from "@/lib/dashboard-layout";
import { PaletteMenu } from "@/components/app/PaletteMenu";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarFooter } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SupportProvider } from "@/components/app/SupportContext";
import { CrmProvider } from "@/components/app/CrmContext";
import { SupportWidget } from "@/components/app/SupportWidget";
import { Stormy } from "@/components/app/Stormy";
import { CreateMenu, GlobalSearch, PinnedSection, RecentSection, usePins, useRecentPages } from "@/components/app/GlobalNav";
import logoMark from "@/assets/stormbuddy-logo-cropped.png";
import rooferArt from "@/assets/roofer-sidebar-art.jpg";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { StormWatchProvider, StormBell } from "@/components/app/StormWatch";
import { CrmScreenshot } from "@/components/app/CrmScreenshot";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "StormBuddy Demo App" },
      { name: "description", content: "Interactive StormBuddy contractor app prototype with fictional demo data." },
      { property: "og:title", content: "StormBuddy Demo App" },
      { property: "og:description", content: "Explore CRM, jobs, storm center, ordering, marketplace and support with demo data." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DashboardLayout,
});

const groups = [
  { label: "Dashboard", icon: LayoutDashboard, items: [{ to: "/dashboard", label: "Command Center", icon: LayoutDashboard }, { to: "/dashboard/storm", label: "Storm Intelligence & Canvassing", icon: CloudLightning }, { to: "/dashboard/calendar", label: "Calendar", icon: CalendarDays }, { to: "/dashboard/analytics", label: "System Analytics", icon: LineChart }] },
  { label: "Sales & Leads", icon: Users, items: [{ to: "/dashboard/leads", label: "Leads", icon: Users }, { to: "/dashboard/lead-generation", label: "Lead Generation", icon: Megaphone }, { to: "/dashboard/health-reports", label: "Property Health Reports", icon: ClipboardCheck }, { to: "/dashboard/buddyscope", label: "Buddy Scope · Measurements", icon: ScanLine }, { to: "/dashboard/proposals", label: "Proposals", icon: FileText }, { to: "/dashboard/agreements", label: "Documents & Contracts", icon: FileSignature }, { to: "/dashboard/campaigns", label: "Storm Campaigns", icon: CloudLightning }] },
  { label: "Jobs & Operations", icon: Hammer, items: [{ to: "/dashboard/jobs", label: "Jobs", icon: Hammer }, { to: "/dashboard/production", label: "Production Schedule", icon: CalendarDays }, { to: "/dashboard/materials", label: "Material Order", icon: Package }, { to: "/dashboard/purchasing", label: "Purchasing", icon: Package }, { to: "/dashboard/supplements", label: "Supplements · Macy AI", icon: FileText }, { to: "/dashboard/crews", label: "Crew Portal", icon: HardHat }, { to: "/dashboard/vendors", label: "My Vendors", icon: Contact }, { to: "/dashboard/trade-connect", label: "Trade Connect", icon: Handshake }] },
  { label: "Communications", icon: MessageSquare, items: [{ to: "/dashboard/chat", label: "Chat", icon: MessageSquare }, { to: "/dashboard/email", label: "Email", icon: Mail }, { to: "/dashboard/customer-progress", label: "Customer Progress", icon: Users }, { to: "/dashboard/support", label: "Help Center", icon: Headset }] },
  { label: "Business Management", icon: Landmark, items: [{ to: "/dashboard/accounting", label: "Accounting", icon: Wallet }, { to: "/dashboard/job-profit", label: "Job Profitability", icon: LineChart }, { to: "/dashboard/lenders", label: "Lenders", icon: Landmark }, { to: "/dashboard/harborshield", label: "HarborShield 360", icon: ShieldCheck }, { to: "/home", label: "View as homeowner", icon: Home }, { to: "/dashboard/integrations", label: "Integrations", icon: Puzzle }, { to: "/dashboard/audit", label: "User audit log", icon: UserCog }, { to: "/dashboard/admin", label: "Settings", icon: Settings }] },
  { label: "More Tools", icon: Store, items: [{ to: "/dashboard/marketplace", label: "Marketplace", icon: Store }, { to: "/dashboard/agents", label: "AI Agents", icon: Bot }, { to: "/dashboard/academy", label: "Academy", icon: GraduationCap }, { to: "/dashboard/guides", label: "Guides & Downloads", icon: BookOpen }] },
] as const;
const teamItem = { to: "/dashboard/team", label: "My Team", icon: UsersRound } as const;
const payGroup = { label: "My Pay", icon: Wallet, items: [{ to: "/dashboard/accounting", label: "My Pay", icon: Wallet }] } as const;
type NavGroup = { label: string; icon: typeof Wallet; items: readonly { to: (typeof groups)[number]["items"][number]["to"] | typeof teamItem.to; label: string; icon: typeof Wallet }[] };
/** Sales reps see "My Pay" instead of Business Management; owners and project managers get My Team. */
function groupsFor(role: DashRole, perms: Perms): NavGroup[] {
  return groups.map((g): NavGroup => {
    if (g.label === "Business Management" && perms("accounting") === "none" && perms("payroll") === "none" && perms("commissions") !== "none") return payGroup;
    if (g.label === "Jobs & Operations" && (role === "pm" || role === "owner" || role === "sales_manager")) return { ...g, items: [...g.items, teamItem] };
    return g;
  }).map((g) => ({ ...g, items: g.items.filter((i) => canSeePage(i.to, perms)) })).filter((g) => g.items.length > 0);
}
const nav = [...groups.flatMap(g => [...g.items]), teamItem];

function DashboardLayout() {
  return <CompanyProvider><Workspace /></CompanyProvider>;
}

function Workspace() {
  const company = useCompany();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const current = nav.find((n) => n.to === path) ?? nav.find((n) => n.to !== "/dashboard" && path.startsWith(n.to + "/")) ?? nav[0];
  const { pins, toggle } = usePins();
  const recent = useRecentPages(path);
  const role = useDashRole();
  const perms = usePerms();
  const shown = groupsFor(role, perms);
  const allowed = canSeePage(path, perms);
  const headerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const [artH, setArtH] = useState(0);

  /** The roofer art is decoration: it only ever gets the room the menu can spare. */
  useEffect(() => {
    const box = (el: Element | null | undefined) => (el ? el.getBoundingClientRect().height : 0);
    const measure = () => {
      const hd = headerRef.current, ct = contentRef.current, art = artRef.current;
      if (!hd || !ct || !art) return;
      const base = Math.min(330, Math.max(140, window.innerHeight * 0.26));
      const chrome = box(hd) + box(art.querySelector(".sb-cloud")) + box(art.querySelector(".sb-cut-art"));
      setArtH(Math.max(0, Math.min(base, Math.round(window.innerHeight - chrome - ct.scrollHeight))));
    };
    measure();
    const t = setTimeout(measure, 500);
    const onNav = () => setTimeout(measure, 400);
    window.addEventListener("resize", measure);
    document.addEventListener("click", onNav);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); document.removeEventListener("click", onNav); };
  }, [path]);
  return (
    <CrmProvider key={company.active.companyId}><LanguageProvider><StormWatchProvider><SupportProvider>
      <SidebarProvider>
        <div className="crm-workspace flex min-h-screen w-full">
          <Sidebar collapsible="icon">
            <SidebarHeader ref={headerRef} className="p-0">
              <Link to="/dashboard" className="sb-brand-bar flex items-center gap-3 px-3 py-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
                <img src={logoMark} alt="" aria-hidden="true" width={224} height={233} className="h-11 w-auto shrink-0 group-data-[collapsible=icon]:h-9 group-data-[collapsible=icon]:w-9 group-data-[collapsible=icon]:object-contain" />
                <span translate="no" className="font-display text-lg font-extrabold group-data-[collapsible=icon]:hidden">Storm<span className="sb-brand-accent">Buddy</span></span>
              </Link>
              <svg viewBox="0 0 256 36" preserveAspectRatio="none" aria-hidden="true" className="sb-cut group-data-[collapsible=icon]:hidden">
                <path className="sb-cut-navy" d="M0,0 H256 V22 Q128,34 0,14 Z" />
                <path className="sb-cut-orange" d="M0,14 Q128,34 256,22 L256,30 Q128,42 0,22 Z" />
              </svg>
            </SidebarHeader>
            <SidebarContent ref={contentRef}>
              <PinnedSection items={nav} pins={pins} path={path} />
              {shown.map(group => { const active = group.items.some((n) => n.to === path); return <Collapsible key={group.label} defaultOpen={active || group.label === "Dashboard"} className="group/collapsible">
                <SidebarGroup className="py-1">
                  <SidebarGroupLabel asChild><CollapsibleTrigger className="flex w-full items-center gap-2 text-sm font-semibold text-sidebar-foreground"><group.icon className="h-4 w-4" /><span className="flex-1 text-left">{group.label}</span><ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-180" /></CollapsibleTrigger></SidebarGroupLabel>
                  <CollapsibleContent><SidebarGroupContent><SidebarMenu>{group.items.map(n => <SidebarMenuItem key={n.to}><SidebarMenuButton asChild isActive={path === n.to} tooltip={n.label}><Link to={n.to}><n.icon /><span>{n.label}</span></Link></SidebarMenuButton><SidebarMenuAction aria-label={pins.includes(n.to) ? `Unpin ${n.label}` : `Pin ${n.label}`} onClick={() => toggle(n.to)}><Star className={pins.includes(n.to) ? "fill-sidebar-primary text-sidebar-primary" : ""} /></SidebarMenuAction></SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent></CollapsibleContent>
                </SidebarGroup>
              </Collapsible>; })}
              <RecentSection items={nav} recent={recent} path={path} />
            </SidebarContent>
            <SidebarFooter ref={artRef} aria-hidden="true" style={{ "--sb-art-h": `${artH}px` } as React.CSSProperties} className={`sb-art gap-0 p-0 group-data-[collapsible=icon]:hidden ${artH < 90 ? "sb-art--tight" : ""} ${artH === 0 ? "hidden" : ""}`}>
              <svg viewBox="0 0 200 90" className="sb-cloud" aria-hidden="true">
                <g className="sb-cloud-outline">
                  <circle cx="58" cy="52" r="24" /><circle cx="104" cy="40" r="30" /><circle cx="150" cy="56" r="20" />
                  <rect x="34" y="52" width="140" height="24" rx="12" />
                </g>
                <path className="sb-cloud-bolt" d="M108,14 l-18,34 h11 l-9,28 26,-38 h-12 z" />
              </svg>
              <svg viewBox="0 0 256 52" preserveAspectRatio="none" className="sb-cut sb-cut-art" aria-hidden="true">
                <path className="sb-cut-orange" d="M0,32 Q128,8 256,4 L256,16 Q128,20 0,44 Z" />
                <path className="sb-cut-navy" d="M0,44 Q128,20 256,16 L256,52 L0,52 Z" />
              </svg>
              <img src={rooferArt} alt="" aria-hidden="true" loading="lazy" width={1024} height={640} className="sb-art-img" />
            </SidebarFooter>
          </Sidebar>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="crm-topbar sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 shadow-sm">
              <SidebarTrigger className="text-foreground hover:bg-accent" />
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
                <Link to="/dashboard" className="text-muted-foreground hover:text-foreground">Dashboard</Link>
                {path !== "/dashboard" && <><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /><span className="truncate font-semibold text-ink">{current?.label}</span></>}
              </nav>
              <div className="ml-auto flex items-center gap-2">
                <GlobalSearch items={nav} />
                <CreateMenu />
                <AccountMenu />
                <StormBell />
                <LanguageToggle />
                <PaletteMenu />
                <ThemeToggle />
              </div>
            </header>
            <main className="min-w-0 flex-1 p-4 md:p-5">{allowed ? <CrmScreenshot key={path} path={path}><Outlet /></CrmScreenshot> : <Restricted what={current?.label ?? "this page"} />}</main>
          </div>
        </div>
        <SupportWidget />
        <Stormy />
      </SidebarProvider>
    </SupportProvider></StormWatchProvider></LanguageProvider></CrmProvider>
  );
}
