import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, ChevronRight, FlaskConical, FolderOpen, Handshake, LayoutDashboard, ListChecks, Palette, ReceiptText, UsersRound, Wallet } from "lucide-react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { StyleSwatch } from "@/components/app/AppearanceSettings";
import { applyPalette, getPalette, PALETTES, type PaletteId } from "@/components/app/PaletteMenu";
import { getStyle, setStyle, STYLES, subscribeAppearance, type StyleId } from "@/lib/appearance";
import logoMark from "@/assets/stormbuddy-logo-cropped.png";
import rooferArt from "@/assets/roofer-sidebar-mockup.jpg";
import type { PartnerView } from "@/lib/partner-office";

export const PARTNER_NAV: Record<PartnerView, { label: string; icon: typeof Palette }> = {
  profile: { label: "My Profile", icon: Palette },
  home: { label: "Office Home", icon: LayoutDashboard },
  contractors: { label: "My Contractors", icon: Handshake },
  queue: { label: "Work Queue", icon: ListChecks },
  writers: { label: "My Writers", icon: UsersRound },
  documents: { label: "Documents & Messages", icon: FolderOpen },
  invoices: { label: "Invoices", icon: ReceiptText },
  referrals: { label: "Referrals & Earnings", icon: Wallet },
};

function NavItem({ id, active, label }: { id: PartnerView; active: boolean; label: string }) {
  const { isMobile, setOpenMobile } = useSidebar();
  const Icon = PARTNER_NAV[id].icon;
  return <SidebarMenuItem><SidebarMenuButton asChild isActive={active} tooltip={label}><Link to="/partner-office" search={{ view: id }} aria-current={active ? "page" : undefined} onClick={() => { if (isMobile) setOpenMobile(false); }}><Icon /><span className="min-w-0 truncate">{label}</span></Link></SidebarMenuButton></SidebarMenuItem>;
}

/** Same style and color choices as the CRM's menu, without its link into the contractor's settings page. */
function AppearanceMenu() {
  const [palette, setPalette] = useState<PaletteId>("storm");
  const [style, setStyleState] = useState<StyleId>("modern");
  useEffect(() => { const read = () => { setPalette(getPalette()); setStyleState(getStyle()); }; read(); return subscribeAppearance(read); }, []);
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Appearance: style and colors" title="Appearance"><Palette /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="max-h-[70vh] w-60 overflow-y-auto">
      <DropdownMenuLabel>Style</DropdownMenuLabel>
      {STYLES.map((s) => <DropdownMenuItem key={s.id} onSelect={() => setStyle(s.id)} className="gap-3"><StyleSwatch id={s.id} /><span className="flex-1">{s.label}</span>{style === s.id && <Check className="h-4 w-4" aria-label="Selected" />}</DropdownMenuItem>)}
      <DropdownMenuSeparator /><DropdownMenuLabel>Colors</DropdownMenuLabel>
      {PALETTES.map((p) => <DropdownMenuItem key={p.id} onSelect={() => applyPalette(p.id)} className="gap-3"><span className="flex overflow-hidden rounded-md border border-border" aria-hidden="true"><span className="h-5 w-4" style={{ background: p.swatch[0] }} /><span className="h-5 w-4" style={{ background: p.swatch[1] }} /></span><span className="flex-1">{p.label}</span>{palette === p.id && <Check className="h-4 w-4" aria-label="Selected" />}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

/**
 * The CRM shell's own markup, classes, logo and art, with partner menu entries only.
 * Kept separate from dashboard.tsx so the contractor shell is untouched and no company data loads here.
 */
export function PartnerOfficeShell({ view, views, controls, children }: { view: PartnerView; views: PartnerView[]; controls: ReactNode; children: ReactNode }) {
  const label = (v: PartnerView) => PARTNER_NAV[v].label;
  return (
    <SidebarProvider>
      <div className="crm-workspace flex min-h-screen w-full">
        <Sidebar collapsible="icon">
          <div className="sb-bg" aria-hidden="true"><img src={rooferArt} alt="" loading="lazy" width={500} height={800} className="sb-bg-img" /></div>
          <SidebarHeader className="gap-0 p-0">
            <Link to="/partner-office" search={{}} aria-label="StormBuddy Partner Office home" className="sb-brand-bar flex h-14 items-center gap-2.5 px-2.5 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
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
            <SidebarGroup className="crm-nav-direct py-0.5"><SidebarGroupContent><nav aria-label="Partner Office"><SidebarMenu>{views.map((v) => <NavItem key={v} id={v} active={v === view} label={label(v)} />)}</SidebarMenu></nav></SidebarGroupContent></SidebarGroup>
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
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm"><Link to="/partner-office" search={{}} className="text-muted-foreground hover:text-foreground">Partner Office</Link><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="truncate font-semibold text-ink">{label(view)}</span></nav>
            <div className="ml-auto flex items-center gap-2 [&>*]:shrink-0"><Button asChild size="sm" variant="outline"><Link to="/super-admin" aria-label="Return to Super Admin"><ArrowLeft /><span><span className="hidden sm:inline">Return to </span>Super Admin</span></Link></Button><AppearanceMenu /><ThemeToggle /></div>
          </header>
          <main className="min-w-0 flex-1 p-4 md:p-5">
            <div role="note" className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
              <FlaskConical className="h-4 w-4 text-primary" /><strong className="min-w-0 flex-1 font-semibold sm:flex-none">Admin walkthrough / sample data — not connected to live contractors</strong>
              <span className="min-w-0 text-muted-foreground">Fictional companies and jobs. You stay signed in as yourself. Nothing is saved, sent or charged. Reloading starts over.</span>
              <div className="min-w-0 sm:ml-auto">{controls}</div>
            </div>
            {children}
          </main>
        </div>
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 grid place-items-center overflow-hidden"><span className="-rotate-[28deg] select-none font-display text-[22vw] font-extrabold leading-none text-foreground opacity-[0.045]">DEMO</span></div>
      </div>
    </SidebarProvider>
  );
}
