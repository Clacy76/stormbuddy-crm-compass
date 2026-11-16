import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, Search, Star, Clock } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { useLang } from "@/components/app/Language";
import { shellText } from "@/lib/shell-i18n";
import { isNavigationPathActive } from "@/lib/navigation";
import { canSeePage, type Perms } from "@/lib/permissions";

/** A navigation entry: a route literal plus its display label and icon. */
export interface NavEntry { to: string; label: string; icon: React.ComponentType<{ className?: string }> }

export const CREATE_ACTIONS: { label: string; to: string }[] = [
  { label: "Add Lead", to: "/dashboard/leads" },
  { label: "Create Job", to: "/dashboard/jobs" },
  { label: "Schedule Inspection", to: "/dashboard/calendar" },
  { label: "Create Estimate", to: "/dashboard/buddyscope" },
  { label: "Generate Proposal", to: "/dashboard/proposals" },
  { label: "Create Invoice", to: "/dashboard/accounting" },
  { label: "Add Expense", to: "/dashboard/accounting" },
  { label: "Order Materials", to: "/dashboard/materials" },
  { label: "Send Message", to: "/dashboard/chat" },
];

const PINS_KEY = "sb-nav-pins";
const RECENT_KEY = "sb-nav-recent";

function readList(key: string): string[] {
  try { return JSON.parse(localStorage.getItem(key) ?? "[]") as string[]; } catch { return []; }
}

/** Pinned favorite tools, persisted in the browser. */
export function usePins() {
  const [pins, setPins] = useState<string[]>([]);
  useEffect(() => { setPins(readList(PINS_KEY)); }, []);
  const toggle = (to: string) => setPins((prev) => {
    const next = prev.includes(to) ? prev.filter((p) => p !== to) : [...prev, to];
    localStorage.setItem(PINS_KEY, JSON.stringify(next));
    return next;
  });
  return { pins, toggle };
}

/** Records each visited page and returns the most recent ones, persisted in the browser. */
export function useRecentPages(path: string) {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    setRecent(() => { const prev = readList(RECENT_KEY);
      const next = [path, ...prev.filter((p) => p !== path)].slice(0, 5);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  }, [path]);
  return recent;
}

/** Persistent + Create menu with permission-filtered contractor actions. */
export function CreateMenu({ perms }: { perms: Perms }) {
  const { lang } = useLang();
  const t = (label: string) => shellText(lang, label);
  const actions = CREATE_ACTIONS.filter((action) => canSeePage(action.to, perms));
  if (!actions.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="shrink-0 gap-1.5" translate="no"><Plus className="h-4 w-4" />{t("Create")}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56" translate="no">
        <DropdownMenuLabel>{t("Quick create")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {actions.map((a) => (
          <DropdownMenuItem key={a.label} asChild>
            <Link to={a.to as never}>{t(a.label)}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Global search across pages the signed-in role may open, using the displayed locale. */
export function GlobalSearch({ items }: { items: readonly NavEntry[] }) {
  const { lang } = useLang();
  const t = (label: string) => shellText(lang, label);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase(lang);
    if (!needle) return items.slice(0, 8);
    return items.filter((i) => i.label.toLocaleLowerCase(lang).includes(needle)).slice(0, 8);
  }, [q, items, lang]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="shrink-0 gap-2 text-muted-foreground" translate="no"><Search className="h-4 w-4" /><span className="hidden md:inline">{t("Search pages…")}</span></Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2" translate="no">
        <Input autoFocus placeholder={t("Type a page name…")} value={q} onChange={(e) => setQ(e.target.value)} className="mb-2" />
        <div className="flex flex-col">
          {results.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">{t("No pages match.")}</p>}
          {results.map((i) => (
            <Link key={i.to} to={i.to as never} onClick={() => { setOpen(false); setQ(""); }} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <i.icon className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 truncate" title={i.label}>{i.label}</span>
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function useCloseMobileNavigation() {
  const { isMobile, setOpenMobile } = useSidebar();
  return () => { if (isMobile) setOpenMobile(false); };
}

/** Sidebar section listing pinned favorite tools. */
export function PinnedSection({ items, pins, path }: { items: readonly NavEntry[]; pins: string[]; path: string }) {
  const { lang } = useLang();
  const closeMobile = useCloseMobileNavigation();
  const pinned = items.filter((i) => pins.includes(i.to));
  if (!pinned.length) return null;
  return (
    <SidebarGroup className="py-1" translate="no">
      <SidebarGroupLabel className="flex items-center gap-2 text-sm font-semibold"><Star className="h-4 w-4 shrink-0" /><span className="min-w-0 truncate">{shellText(lang, "Favorites")}</span></SidebarGroupLabel>
      <SidebarGroupContent><SidebarMenu>
        {pinned.map((n) => <SidebarMenuItem key={n.to}><SidebarMenuButton asChild isActive={isNavigationPathActive(path, n.to)} tooltip={n.label}><Link to={n.to as never} onClick={closeMobile} title={n.label}><n.icon /><span className="min-w-0 truncate">{n.label}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
      </SidebarMenu></SidebarGroupContent>
    </SidebarGroup>
  );
}

/** Sidebar section listing recently visited pages. */
export function RecentSection({ items, recent, path }: { items: readonly NavEntry[]; recent: string[]; path: string }) {
  const { lang } = useLang();
  const closeMobile = useCloseMobileNavigation();
  const pages = recent.filter((r) => r !== path).map((r) => items.find((i) => i.to === r)).filter((i): i is NavEntry => !!i).slice(0, 4);
  if (!pages.length) return null;
  return (
    <SidebarGroup className="py-1" translate="no">
      <SidebarGroupLabel className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 shrink-0" /><span className="min-w-0 truncate">{shellText(lang, "Recent")}</span></SidebarGroupLabel>
      <SidebarGroupContent><SidebarMenu>
        {pages.map((n) => <SidebarMenuItem key={n.to}><SidebarMenuButton asChild isActive={isNavigationPathActive(path, n.to)} tooltip={n.label}><Link to={n.to as never} onClick={closeMobile} title={n.label}><n.icon /><span className="min-w-0 truncate">{n.label}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
      </SidebarMenu></SidebarGroupContent>
    </SidebarGroup>
  );
}
