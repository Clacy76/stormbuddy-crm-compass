import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, Search, Star, Clock } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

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
  { label: "QXO Ordering", to: "/dashboard/qxo" },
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

/** Persistent + Create menu with the contractor's most common actions. */
export function CreateMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="gap-1.5"><Plus className="h-4 w-4" />Create</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Quick create</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {CREATE_ACTIONS.map((a) => (
          <DropdownMenuItem key={a.label} asChild>
            <Link to={a.to as never}>{a.label}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Global search across every page in the app. */
export function GlobalSearch({ items }: { items: readonly NavEntry[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items.slice(0, 8);
    return items.filter((i) => i.label.toLowerCase().includes(needle)).slice(0, 8);
  }, [q, items]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 text-muted-foreground"><Search className="h-4 w-4" /><span className="hidden md:inline">Search pages…</span></Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <Input autoFocus placeholder="Type a page name…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-2" />
        <div className="flex flex-col">
          {results.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">No pages match.</p>}
          {results.map((i) => (
            <Link key={i.to} to={i.to as never} onClick={() => { setOpen(false); setQ(""); }} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
              <i.icon className="h-4 w-4 text-muted-foreground" />{i.label}
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Sidebar section listing pinned favorite tools. */
export function PinnedSection({ items, pins, path }: { items: readonly NavEntry[]; pins: string[]; path: string }) {
  const pinned = items.filter((i) => pins.includes(i.to));
  if (!pinned.length) return null;
  return (
    <SidebarGroup className="py-1">
      <SidebarGroupLabel className="flex items-center gap-2 text-sm font-semibold"><Star className="h-4 w-4" />Favorites</SidebarGroupLabel>
      <SidebarGroupContent><SidebarMenu>
        {pinned.map((n) => <SidebarMenuItem key={n.to}><SidebarMenuButton asChild isActive={path === n.to} tooltip={n.label}><Link to={n.to as never}><n.icon /><span>{n.label}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
      </SidebarMenu></SidebarGroupContent>
    </SidebarGroup>
  );
}

/** Sidebar section listing recently visited pages. */
export function RecentSection({ items, recent, path }: { items: readonly NavEntry[]; recent: string[]; path: string }) {
  const pages = recent.filter((r) => r !== path).map((r) => items.find((i) => i.to === r)).filter((i): i is NavEntry => !!i).slice(0, 4);
  if (!pages.length) return null;
  return (
    <SidebarGroup className="py-1">
      <SidebarGroupLabel className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4" />Recent</SidebarGroupLabel>
      <SidebarGroupContent><SidebarMenu>
        {pages.map((n) => <SidebarMenuItem key={n.to}><SidebarMenuButton asChild tooltip={n.label}><Link to={n.to as never}><n.icon /><span>{n.label}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
      </SidebarMenu></SidebarGroupContent>
    </SidebarGroup>
  );
}
