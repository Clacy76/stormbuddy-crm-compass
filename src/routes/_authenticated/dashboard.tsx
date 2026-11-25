import { StormyAvatarProvider } from "@/components/app/StormyAvatarContext";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { Ban, ChevronDown, ChevronRight, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { useDashRole, usePerms } from "@/lib/dash-role";
import { canSeePage } from "@/lib/permissions";
import { Restricted } from "@/components/app/P2";
import { CompanyProvider, useCompany } from "@/lib/company";
import { LanguageProvider, LanguageToggle, useLang } from "@/components/app/Language";
import { AccountMenu } from "@/components/app/AccountMenu";
import { PaletteMenu } from "@/components/app/PaletteMenu";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarFooter, useSidebar } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SupportProvider } from "@/components/app/SupportContext";
import { CrmProvider } from "@/components/app/CrmContext";
import { SupportWidget } from "@/components/app/SupportWidget";
import { Stormy } from "@/components/app/Stormy";
import { CreateMenu, GlobalSearch, usePins, useRecentPages } from "@/components/app/GlobalNav";
import logoMark from "@/assets/stormbuddy-logo-cropped.png";
import rooferArt from "@/assets/roofer-sidebar-mockup.jpg";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { StormWatchProvider, StormBell } from "@/components/app/StormWatch";
import { CrmScreenshot } from "@/components/app/CrmScreenshot";
import { PlatformAdminLink } from "@/components/app/PlatformAdminLink";
import { AccountOperationalGate } from '@/components/app/AccountOperationalGate';
import { SandboxBanner } from '@/components/app/SandboxBanner';
import { NotificationBell } from "@/components/app/NotificationBell";
import { currentNavigationEntry, isNavigationPathActive, pinnedNavigationFirst } from "@/lib/navigation";
import { allNavigationItems, dashboardNavigationFor, type DashboardNavGroup, type DashboardNavItem } from "@/lib/dashboard-navigation";
import { shellText } from "@/lib/shell-i18n";
import { installNativeScreenshotShareReceiver } from "@/lib/share-intake";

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

function DashboardLayout() {
  return <CompanyProvider><AccountOperationalGate><StormyAvatarProvider><Workspace /></StormyAvatarProvider></AccountOperationalGate></CompanyProvider>;
}

function Workspace() {
  const company = useCompany();
  return <CrmProvider key={company.active.companyId}><LanguageProvider><StormWatchProvider><SupportProvider><WorkspaceShell /></SupportProvider></StormWatchProvider></LanguageProvider></CrmProvider>;
}

function DashboardNavButton({ item, label, path, comingSoon = false }: { item: DashboardNavItem; label: string; path: string; comingSoon?: boolean }) {
  const { isMobile, setOpenMobile } = useSidebar();
  if (comingSoon) return <SidebarMenuButton disabled aria-disabled="true" tooltip={`${label} — Coming Soon`} className="cursor-not-allowed opacity-70"><Ban /><span className="min-w-0 truncate">{label}</span><span className="ml-auto text-[10px]">Coming Soon</span></SidebarMenuButton>;
  return <SidebarMenuButton asChild isActive={isNavigationPathActive(path, item.to)} tooltip={label}><Link to={item.to as never} translate="no" title={label} onClick={() => { if (isMobile) setOpenMobile(false); }}><item.icon /><span className="min-w-0 truncate">{label}</span></Link></SidebarMenuButton>;
}

function WorkspaceShell() {
  const { isSuperAdmin } = useCompany();
  const navigate = useNavigate();
  useEffect(() => installNativeScreenshotShareReceiver(() => { void navigate({ to: "/dashboard/leads" }); }), [navigate]);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const planEditor = useRouterState({ select: (s) => {
    if (s.location.pathname !== "/dashboard/plan-builder") return false;
    const search = s.location.search as Record<string, unknown>;
    return Boolean(search["plan"] || search["lead"] || search["new"]);
  } });
  const current = currentNavigationEntry(allNavigationItems, path) ?? allNavigationItems[0];
  const { lang } = useLang();
  const t = (label: string) => shellText(lang, label);
  const { pins, toggle } = usePins();
  const recent = useRecentPages(path);
  const role = useDashRole();
  const perms = usePerms();
  const navigation = dashboardNavigationFor(role, perms);
  const shown = navigation.groups;
  const settings = navigation.settings;
  const displayNav = navigation.all.map((item) => ({ ...item, label: t(item.label) }));
  const activeGroup = [...shown, settings].find((group) => group.items.some((item) => isNavigationPathActive(path, item.to)))?.label;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  useEffect(() => {
    try { setOpenGroups(JSON.parse(localStorage.getItem("sb-nav-open-groups-v2") ?? "{}") as Record<string, boolean>); } catch { /* Start collapsed when storage is unavailable. */ }
    setGroupsLoaded(true);
  }, []);
  useEffect(() => { if (activeGroup) setOpenGroups((current) => current[activeGroup] ? current : { ...current, [activeGroup]: true }); }, [activeGroup]);
  useEffect(() => { if (groupsLoaded) try { localStorage.setItem("sb-nav-open-groups-v2", JSON.stringify(openGroups)); } catch { /* Navigation remains usable when storage is unavailable. */ } }, [openGroups, groupsLoaded]);
  const renderGroup = (group: DashboardNavGroup, bottom = false) => <Collapsible key={group.label} open={openGroups[group.label] ?? false} onOpenChange={(open) => setOpenGroups((current) => ({ ...current, [group.label]: open }))} className="group/collapsible">
    <SidebarGroup className={bottom ? "mt-auto py-0.5" : "py-0.5"}>
      <SidebarGroupLabel asChild><CollapsibleTrigger translate="no" title={t(group.label)} className="flex w-full min-w-0 items-center gap-2 text-sm font-semibold text-sidebar-foreground"><group.icon className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 truncate text-left">{t(group.label)}</span><ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]/collapsible:rotate-180" /></CollapsibleTrigger></SidebarGroupLabel>
      <CollapsibleContent><SidebarGroupContent><SidebarMenu>{pinnedNavigationFirst(group.items, pins).map((n) => <SidebarMenuItem key={n.to}><DashboardNavButton item={n} label={t(n.label)} path={path} comingSoon={n.to === "/dashboard/plan-builder" && !isSuperAdmin} />{!(n.to === "/dashboard/plan-builder" && !isSuperAdmin) && <SidebarMenuAction translate="no" aria-label={`${pins.includes(n.to) ? t("Unpin") : t("Pin")} ${t(n.label)}`} title={t(n.label)} onClick={() => toggle(n.to)}><Star className={pins.includes(n.to) ? "fill-sidebar-primary text-sidebar-primary" : ""} /></SidebarMenuAction>}</SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent></CollapsibleContent>
    </SidebarGroup>
  </Collapsible>;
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
              <SidebarGroup className="crm-nav-direct py-0.5"><SidebarGroupContent><SidebarMenu>{navigation.direct.map((item) => <SidebarMenuItem key={item.to}><DashboardNavButton item={item} label={t(item.label)} path={path} /></SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent></SidebarGroup>
              {shown.map((group) => renderGroup(group))}
              {settings.items.length > 0 && renderGroup(settings, true)}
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
                <GlobalSearch items={displayNav} recent={recent} comingSoonPaths={isSuperAdmin ? [] : ["/dashboard/plan-builder"]} />
                <CreateMenu perms={perms} />
                <AccountMenu />
                <NotificationBell />
                <StormBell />
                <LanguageToggle />
                <PaletteMenu />
                <ThemeToggle />
              </div>
            </header>
            <main className={`min-w-0 flex-1 p-4 md:p-5 ${planEditor && isSuperAdmin ? "lg:flex lg:h-[calc(100dvh-3.5rem)] lg:min-h-0 lg:flex-initial lg:flex-col lg:overflow-hidden" : ""}`}><SandboxBanner />{allowed ? <CrmScreenshot key={path} path={path}><Outlet /></CrmScreenshot> : <Restricted what={current ? t(current.label) : "this page"} />}</main>
          </div>
        </div>
        <SupportWidget />
        <Stormy />
      </SidebarProvider>
  );
}
