import { StormyAvatarProvider } from "@/components/app/StormyAvatarContext";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Phone, Library, CloudLightning, Globe, Headset, LayoutDashboard, Package, Settings, Store, Users, Hammer, CalendarDays, MapPinned, MessageSquare, ShieldCheck, Contact, Bot, LineChart, UserCog, Puzzle, Mail, FileSignature, FileText, Megaphone, Landmark, GraduationCap, ScanLine, Handshake, ChevronDown, ChevronRight, Wallet, Star, UsersRound, ClipboardCheck, HardHat, Home, BookOpen, Building2, Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";
import { useDashRole, usePerms } from "@/lib/dash-role";
import { canSeePage, type Perms } from "@/lib/permissions";
import { Restricted } from "@/components/app/P2";
import { CompanyProvider, useCompany } from "@/lib/company";
import { LanguageProvider, LanguageToggle, useLang } from "@/components/app/Language";
import { AccountMenu } from "@/components/app/AccountMenu";
import type { DashRole } from "@/lib/dashboard-layout";
import { PaletteMenu } from "@/components/app/PaletteMenu";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarFooter, useSidebar } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SupportProvider } from "@/components/app/SupportContext";
import { CrmProvider } from "@/components/app/CrmContext";
import { SupportWidget } from "@/components/app/SupportWidget";
import { Stormy } from "@/components/app/Stormy";
import { CreateMenu, GlobalSearch, PinnedSection, RecentSection, usePins, useRecentPages } from "@/components/app/GlobalNav";
import logoMark from "@/assets/stormbuddy-logo-cropped.png";
import rooferArt from "@/assets/roofer-sidebar-mockup.jpg";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { StormWatchProvider, StormBell } from "@/components/app/StormWatch";
import { CrmScreenshot } from "@/components/app/CrmScreenshot";
import { PlatformAdminLink } from "@/components/app/PlatformAdminLink";
import { AccountOperationalGate } from '@/components/app/AccountOperationalGate';
import { SandboxBanner } from '@/components/app/SandboxBanner';
import { NotificationBell } from "@/components/app/NotificationBell";
import { currentNavigationEntry, isNavigationPathActive } from "@/lib/navigation";
import { shellText } from "@/lib/shell-i18n";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "StormBuddy CRM" },
      { name: "description", content: "StormBuddy roofing CRM: leads, jobs, storms, measurements and proposals for your company." },
      { property: "og:title", content: "StormBuddy CRM" },
      { property: "og:description", content: "Manage your company's leads, jobs, storms, measurements, proposals and operations." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DashboardLayout,
});

const groups = [
  { label: "Dashboard", icon: LayoutDashboard, items: [{ to: "/dashboard", label: "Command Center", icon: LayoutDashboard }, { to: "/dashboard/storm", label: "Storm Intelligence & Canvassing", icon: CloudLightning }, { to: "/dashboard/first-on-the-door", label: "First on the Door", icon: ShieldCheck }, { to: "/dashboard/calendar", label: "Calendar", icon: CalendarDays }, { to: "/dashboard/analytics", label: "System Analytics", icon: LineChart }] },
  { label: "Sales & Leads", icon: Users, items: [{ to: "/dashboard/leads", label: "Leads", icon: Users }, { to: "/dashboard/lead-generation", label: "Lead Generation", icon: Megaphone }, { to: "/dashboard/health-reports", label: "Property Health Reports", icon: ClipboardCheck }, { to: "/dashboard/measurements", label: "Measurements", icon: ScanLine }, { to: "/dashboard/proposals", label: "Proposals", icon: FileText }, { to: "/dashboard/agreements", label: "Documents & Contracts", icon: FileSignature }, { to: "/dashboard/campaigns", label: "Storm Campaigns", icon: CloudLightning }, { to: "/dashboard/marketing", label: "Marketing Center", icon: Megaphone }, { to: "/dashboard/buddy-build", label: "Buddy Build", icon: Globe }] },
  { label: "Jobs & Operations", icon: Hammer, items: [{ to: "/dashboard/jobs", label: "Jobs", icon: Hammer }, { to: "/dashboard/commercial", label: "Commercial Roofing", icon: Building2 }, { to: "/dashboard/production", label: "Production Schedule", icon: CalendarDays }, { to: "/dashboard/materials", label: "Material Order", icon: Package }, { to: "/dashboard/purchasing", label: "Purchasing", icon: Package }, { to: "/dashboard/supplements", label: "Macy Supplements", icon: FileText }, { to: "/dashboard/crews", label: "Crew Portal", icon: HardHat }, { to: "/dashboard/vendors", label: "My Vendors", icon: Contact }, { to: "/dashboard/trade-connect", label: "Trade Connect", icon: Handshake }] },
  { label: "Communications", icon: MessageSquare, items: [{ to: "/dashboard/chat", label: "Chat", icon: MessageSquare }, { to: "/dashboard/email", label: "Email", icon: Mail }, { to: "/dashboard/customer-progress", label: "Customer Progress", icon: Users }, { to: "/dashboard/support", label: "Help Center", icon: Headset }] },
  { label: "Business Management", icon: Landmark, items: [{ to: "/dashboard/accounting", label: "Accounting", icon: Wallet }, { to: "/dashboard/job-profit", label: "Job Profitability", icon: LineChart }, { to: "/dashboard/lenders", label: "Lenders", icon: Landmark }, { to: "/dashboard/templates", label: "Templates", icon: Library }, { to: "/dashboard/harborshield", label: "HarborShield 360", icon: ShieldCheck }, { to: "/home", label: "View as homeowner", icon: Home }, { to: "/dashboard/integrations", label: "Integrations", icon: Puzzle }, { to: "/dashboard/audit", label: "User audit log", icon: UserCog }, { to: "/dashboard/admin", label: "Settings", icon: Settings }] },
  { label: "More Tools", icon: Store, items: [{ to: "/dashboard/marketplace", label: "Marketplace", icon: Store }, { to: "/dashboard/stormy", label: "Stormy AI Assistant", icon: Bot }, { to: "/dashboard/jackie", label: "Inbound Receptionist", icon: Phone }, { to: "/dashboard/outbound-calls", label: "Jackie Outbound", icon: Phone }, { to: "/dashboard/academy", label: "Academy", icon: GraduationCap }, { to: "/dashboard/guides", label: "Guides & Downloads", icon: BookOpen }, { to: "/dashboard/wishbox", label: "WishBox", icon: Lightbulb }] },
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
  return <CompanyProvider><AccountOperationalGate><StormyAvatarProvider><Workspace /></StormyAvatarProvider></AccountOperationalGate></CompanyProvider>;
}

function Workspace() {
  const company = useCompany();
  return <CrmProvider key={company.active.companyId}><LanguageProvider><StormWatchProvider><SupportProvider><WorkspaceShell /></SupportProvider></StormWatchProvider></LanguageProvider></CrmProvider>;
}

function DashboardNavButton({ item, label, path }: { item: NavGroup["items"][number]; label: string; path: string }) {
  const { isMobile, setOpenMobile } = useSidebar();
  return <SidebarMenuButton asChild isActive={isNavigationPathActive(path, item.to)} tooltip={label}><Link to={item.to} translate="no" title={label} onClick={() => { if (isMobile) setOpenMobile(false); }}><item.icon /><span className="min-w-0 truncate">{label}</span></Link></SidebarMenuButton>;
}

function WorkspaceShell() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const current = currentNavigationEntry(nav, path) ?? nav[0];
  const { lang } = useLang();
  const t = (label: string) => shellText(lang, label);
  const { pins, toggle } = usePins();
  const recent = useRecentPages(path);
  const role = useDashRole();
  const perms = usePerms();
  const shown = groupsFor(role, perms);
  const allowedNav = shown.flatMap((group) => group.items);
  const displayNav = allowedNav.map((item) => ({ ...item, label: t(item.label) }));
  const activeGroup = shown.find((group) => group.items.some((item) => isNavigationPathActive(path, item.to)))?.label;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ Dashboard: true });
  useEffect(() => { if (activeGroup) setOpenGroups((current) => ({ ...current, [activeGroup]: true })); }, [activeGroup]);
  const allowed = canSeePage(path, perms);
  return (
      <SidebarProvider>
        <div className="crm-workspace flex min-h-screen w-full">
          <Sidebar collapsible="icon">
            {/* Decorative watermark: the roofer fades into the rail behind the menu. */}
            <div className="sb-bg" aria-hidden="true">
              <img src={rooferArt} alt="" loading="lazy" width={500} height={800} className="sb-bg-img" />
            </div>
            <SidebarHeader className="gap-0 p-0">
              <Link to="/dashboard" className="sb-brand-bar flex h-14 items-center gap-2.5 px-2.5 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
                <img src={logoMark} alt="" aria-hidden="true" width={224} height={233} className="h-[52px] w-auto shrink-0 group-data-[collapsible=icon]:h-9 group-data-[collapsible=icon]:w-9 group-data-[collapsible=icon]:object-contain" />
                <span translate="no" className="font-display text-xl font-extrabold group-data-[collapsible=icon]:hidden">Storm<span className="sb-brand-accent">Buddy</span></span>
              </Link>
              <svg viewBox="0 0 256 36" preserveAspectRatio="none" aria-hidden="true" className="sb-cut group-data-[collapsible=icon]:hidden">
                <defs>
                  <linearGradient id="sbNavyTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="sb-stop-navy-deep" /><stop offset="1" className="sb-stop-navy" /></linearGradient>
                  <linearGradient id="sbOrangeTop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" className="sb-stop-orange-glow" /><stop offset="0.55" className="sb-stop-orange" /><stop offset="1" className="sb-stop-orange-deep" /></linearGradient>
                </defs>
                <path fill="url(#sbNavyTop)" d="M0,0 H256 C190,0 110,14 0,24 Z" />
                <path fill="url(#sbOrangeTop)" d="M0,24 C110,14 190,0 256,0 L256,4 C190,4 110,18 0,28 Z" />
              </svg>
            </SidebarHeader>
            <SidebarContent>
              <PlatformAdminLink />
              <PinnedSection items={displayNav} pins={pins} path={path} />
              {shown.map(group => <Collapsible key={group.label} open={openGroups[group.label] ?? group.label === "Dashboard"} onOpenChange={(open) => setOpenGroups((current) => ({ ...current, [group.label]: open }))} className="group/collapsible">
                <SidebarGroup className="py-1">
                  <SidebarGroupLabel asChild><CollapsibleTrigger translate="no" title={t(group.label)} className="flex w-full min-w-0 items-center gap-2 text-sm font-semibold text-sidebar-foreground"><group.icon className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 truncate text-left">{t(group.label)}</span><ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]/collapsible:rotate-180" /></CollapsibleTrigger></SidebarGroupLabel>
                  <CollapsibleContent><SidebarGroupContent><SidebarMenu>{group.items.map(n => <SidebarMenuItem key={n.to}><DashboardNavButton item={n} label={t(n.label)} path={path} /><SidebarMenuAction translate="no" aria-label={`${pins.includes(n.to) ? t("Unpin") : t("Pin")} ${t(n.label)}`} title={t(n.label)} onClick={() => toggle(n.to)}><Star className={pins.includes(n.to) ? "fill-sidebar-primary text-sidebar-primary" : ""} /></SidebarMenuAction></SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent></CollapsibleContent>
                </SidebarGroup>
              </Collapsible>)}
              <RecentSection items={displayNav} recent={recent} path={path} />
            </SidebarContent>
            <SidebarFooter className="sb-art gap-0 p-0 group-data-[collapsible=icon]:hidden" aria-hidden="true">
              <svg viewBox="0 0 256 52" preserveAspectRatio="none" className="sb-cut sb-cut-art" aria-hidden="true">
                <defs>
                  <linearGradient id="sbOrangeBot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" className="sb-stop-orange-deep" /><stop offset="0.5" className="sb-stop-orange" /><stop offset="1" className="sb-stop-orange-glow" /></linearGradient>
                  <linearGradient id="sbNavyBot" x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="sb-stop-navy" /><stop offset="1" className="sb-stop-navy-deep" /></linearGradient>
                </defs>
                <path fill="url(#sbOrangeBot)" d="M0,46 C80,40 170,24 256,6 L256,14 C170,30 80,44 0,50 Z" />
                <path fill="url(#sbNavyBot)" d="M0,50 C80,44 170,30 256,14 L256,52 L0,52 Z" />
              </svg>
            </SidebarFooter>
          </Sidebar>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="crm-topbar sticky top-0 z-30 flex h-14 items-center gap-3 overflow-x-auto px-4 shadow-sm md:overflow-visible">
              <SidebarTrigger className="text-foreground hover:bg-accent" />
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm" translate="no">
                <Link to="/dashboard" className="text-muted-foreground hover:text-foreground">{t("Dashboard")}</Link>
                {path !== "/dashboard" && <><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="truncate font-semibold text-ink" title={current ? t(current.label) : undefined}>{current ? t(current.label) : ""}</span></>}
              </nav>
              <div className="ml-auto flex items-center gap-2 [&>*]:shrink-0">
                <GlobalSearch items={displayNav} />
                <CreateMenu perms={perms} />
                <AccountMenu />
                <NotificationBell />
                <StormBell />
                <LanguageToggle />
                <PaletteMenu />
                <ThemeToggle />
              </div>
            </header>
            <main className="min-w-0 flex-1 p-4 md:p-5"><SandboxBanner />{allowed ? <CrmScreenshot key={path} path={path}><Outlet /></CrmScreenshot> : <Restricted what={current ? t(current.label) : "this page"} />}</main>
          </div>
        </div>
        <SupportWidget />
        <Stormy />
      </SidebarProvider>
  );
}
