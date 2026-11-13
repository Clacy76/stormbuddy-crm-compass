import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCompany } from "@/lib/company";
import { getAppNotifications, markAppNotificationRead } from "@/lib/production.functions";

type Notice = { id: string; title: string; body: string; href: string; read_at: string | null; created_at: string };
export function NotificationBell() {
  const { active } = useCompany();
  const list$ = useServerFn(getAppNotifications); const read$ = useServerFn(markAppNotificationRead);
  const [open, setOpen] = useState(false); const [rows, setRows] = useState<Notice[]>([]);
  const load = useCallback(() => { void list$({ data: { companyId: active.companyId } }).then((r) => setRows(r.notifications)).catch(() => setRows([])); }, [active.companyId, list$]);
  useEffect(() => { load(); }, [load]);
  const unread = rows.filter((n) => !n.read_at).length;
  return <div className="relative"><Button type="button" size="icon" variant="ghost" aria-label={`Company notifications${unread ? `, ${unread} unread` : ""}`} onClick={() => { setOpen(!open); if (!open) load(); }}><Bell className="h-4 w-4" />{unread > 0 && <span className="absolute right-0 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] text-primary-foreground">{unread}</span>}</Button>{open && <div className="absolute right-0 top-11 z-50 max-h-[70vh] w-[min(92vw,390px)] overflow-y-auto rounded-lg border border-border bg-card p-3 shadow-lg"><div className="flex items-center justify-between"><p className="font-semibold">Company notifications</p><Badge variant="outline">{unread} unread</Badge></div>{rows.length ? <ul className="mt-3 space-y-2">{rows.map((n) => <li key={n.id}><a href={n.href} className={`block rounded-md border p-3 text-sm hover:bg-accent ${n.read_at ? "border-border" : "border-primary/40 bg-primary/5"}`} onClick={() => { if (!n.read_at) void read$({ data: { id: n.id } }); setOpen(false); }}><span className="font-medium">{n.title}</span><span className="mt-1 block text-xs text-muted-foreground">{n.body}</span><span className="mt-1 block text-[10px] text-muted-foreground">{new Date(n.created_at).toLocaleString()}</span></a></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">No company notifications.</p>}</div>}</div>;
}
