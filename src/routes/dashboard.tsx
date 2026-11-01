import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { CloudLightning, Headset, LayoutDashboard, Package, Settings, Store, Users, Hammer, CalendarDays, MapPinned, MessageSquare, ShieldCheck, Contact, Bot, LineChart, UserCog, Puzzle, Mail, FileSignature, Ruler, Megaphone, Landmark, GraduationCap, ScanLine, Handshake } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarFooter } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { SupportProvider } from "@/components/app/SupportContext";
import { CrmProvider } from "@/components/app/CrmContext";
import { SupportWidget } from "@/components/app/SupportWidget";
import logoMark from "@/assets/stormbuddy-logo-cropped.png";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { StormWatchProvider, StormBell } from "@/components/app/StormWatch";
import { CrmScreenshot } from "@/components/app/CrmScreenshot";

export const Route = createFileRoute("/dashboard")({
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
  { label: "Overview", items: [{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard }, { to: "/dashboard/analytics", label: "System Analytics", icon: LineChart }, { to: "/dashboard/audit", label: "User audit log", icon: UserCog }, { to: "/dashboard/calendar", label: "Calendar", icon: CalendarDays }] },
  { label: "Work", items: [{ to: "/dashboard/leads", label: "Leads", icon: Users }, { to: "/dashboard/vendors", label: "My Vendors", icon: Contact }, { to: "/dashboard/integrations", label: "Integrations", icon: Puzzle }, { to: "/dashboard/jobs", label: "Jobs", icon: Hammer }, { to: "/dashboard/canvassing", label: "Canvassing", icon: MapPinned }, { to: "/dashboard/storm", label: "Storm Center", icon: CloudLightning }, { to: "/dashboard/materials", label: "Material Order", icon: Package }] },
  { label: "Communication", items: [{ to: "/dashboard/chat", label: "Chat", icon: MessageSquare }, { to: "/dashboard/email", label: "Email", icon: Mail }, { to: "/dashboard/agreements", label: "Agreement", icon: FileSignature }, { to: "/dashboard/support", label: "Help Center", icon: Headset }] },
  { label: "Platforms", items: [{ to: "/dashboard/harborshield", label: "HarborShield 360", icon: ShieldCheck }, { to: "/dashboard/agents", label: "AI Agents", icon: Bot }] },
  { label: "Marketplace", items: [{ to: "/dashboard/marketplace", label: "Marketplace", icon: Store }, { to: "/dashboard/measurements", label: "Measurements", icon: Ruler }, { to: "/dashboard/buddyscope", label: "Buddy Scope", icon: ScanLine }, { to: "/dashboard/trade-connect", label: "Trade Connect", icon: Handshake }, { to: "/dashboard/lead-generation", label: "Lead Generation", icon: Megaphone }, { to: "/dashboard/lenders", label: "Lenders", icon: Landmark }, { to: "/dashboard/academy", label: "Academy", icon: GraduationCap }] },
  { label: "Settings", items: [{ to: "/dashboard/admin", label: "Settings", icon: Settings }] },
] as const;
const nav = groups.flatMap(g => [...g.items]);

function DashboardLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const current = nav.find((n) => n.to === path) ?? nav[0];
  return (
    <CrmProvider><StormWatchProvider><SupportProvider>
      <SidebarProvider>
        <div className="crm-workspace flex min-h-screen w-full bg-muted/40">
          <Sidebar collapsible="icon">
            <SidebarHeader>
              <Link to="/dashboard" className="flex items-center gap-3 px-1 py-2">
                <img src={logoMark} alt="" aria-hidden="true" width={224} height={233} className="h-11 w-auto shrink-0" />
                <span className="font-display text-lg font-extrabold text-sidebar-accent-foreground group-data-[collapsible=icon]:hidden">Storm<span className="text-sidebar-primary">Buddy</span></span>
              </Link>
            </SidebarHeader>
            <SidebarContent>
              {groups.map(group => <SidebarGroup key={group.label}>
                <SidebarGroupLabel className={group.label === "Communication" ? "text-success" : ""}>{group.label}</SidebarGroupLabel>
                <SidebarGroupContent><SidebarMenu>{group.items.map(n => <SidebarMenuItem key={n.to}><SidebarMenuButton asChild isActive={path === n.to} tooltip={n.label}><Link to={n.to}><n.icon /><span>{n.label}</span></Link></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent>
              </SidebarGroup>)}
            </SidebarContent>
                      </Sidebar>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur">
              <SidebarTrigger />
              <h1 className="font-display text-lg font-bold text-ink">{current?.label ?? "Dashboard"}</h1>
              <Badge variant="demo" className="ml-auto">Demo · fictional data</Badge>
              <StormBell />
              <ThemeToggle />
            </header>
            <main className="min-w-0 flex-1 p-4 md:p-5"><CrmScreenshot key={path} path={path}><Outlet /></CrmScreenshot></main>
          </div>
        </div>
        <SupportWidget />
      </SidebarProvider>
    </SupportProvider></StormWatchProvider></CrmProvider>
  );
}
