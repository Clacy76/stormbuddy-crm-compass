import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Send, MessageSquare, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCrm } from "@/components/app/CrmContext";
import { useCompany } from "@/lib/company";
import { addClientMessage } from "@/lib/crm-demo";
import { demoPageMeta } from "@/lib/page-meta";
import { supabase } from "@/integrations/supabase/client";
import { RoomChat } from "@/components/app/RoomChat";

export const Route = createFileRoute("/_authenticated/dashboard/chat")({ head: () => demoPageMeta("Conversations", "Customer and project conversations with unread counts, plus internal client notes."), component: Conversations });

type Room = { id: string; name: string; kind: string; lead_rec_id: string };
type InboxSummary = { room_id: string; last_body: string | null; last_attachment: string | null; last_at: string | null; unread_count: number };

function Conversations() {
  const [tab, setTab] = useState<"rooms" | "notes">("rooms");
  return <div className="space-y-4">
    <div className="flex gap-2"><Button size="sm" variant={tab === "rooms" ? "default" : "outline"} onClick={() => setTab("rooms")}>Customer & project chat</Button><Button size="sm" variant={tab === "notes" ? "default" : "outline"} onClick={() => setTab("notes")}>Internal client notes</Button></div>
    {tab === "rooms" ? <RoomInbox /> : <ClientNotes />}
  </div>;
}

function RoomInbox() {
  const { active, userId, displayName } = useCompany();
  const { leads } = useCrm();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [summaries, setSummaries] = useState<Record<string, InboxSummary>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [mobile, setMobile] = useState(false);

  const load = useCallback(async () => {
    const [roomResult, inboxResult] = await Promise.all([
      supabase.from("project_rooms").select("id,name,kind,lead_rec_id").eq("company_id", active.companyId).order("created_at", { ascending: false }).limit(500),
      supabase.rpc("room_inbox", { _company: active.companyId }),
    ]);
    if (roomResult.error || inboxResult.error) {
      setErr(`Conversations could not be loaded: ${roomResult.error?.message ?? inboxResult.error?.message ?? "check your connection and permissions"}`);
      return;
    }
    setErr("");
    setRooms((roomResult.data ?? []) as Room[]);
    setSummaries(Object.fromEntries(((inboxResult.data ?? []) as InboxSummary[]).map((row) => [row.room_id, row])));
  }, [active.companyId]);
  useEffect(() => {
    setRooms([]); setSummaries({}); setSel(null); setMobile(false);
    void load();
  }, [load]);
  useEffect(() => {
    const ch = supabase.channel(`inbox-${active.companyId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `company_id=eq.${active.companyId}` }, () => void load()).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [active.companyId, load]);

  const leadName = (id: string) => leads.find((lead) => lead.id === id)?.name ?? "Customer";
  const list = useMemo(() => rooms.map((room) => {
    const summary = summaries[room.id];
    return { ...room, title: `${leadName(room.lead_rec_id)} · ${room.kind === "direct" ? "Customer chat" : room.name}`, summary, unread: Number(summary?.unread_count ?? 0) };
  }).filter((room) => room.title.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.summary?.last_at ?? "").localeCompare(a.summary?.last_at ?? "")), [rooms, summaries, q, leads]);
  const current = rooms.find((room) => room.id === sel);

  return <div className="space-y-2">
    <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">Messages here are saved and shown in-app to your team and to customers or guests who have accepted a portal or room invitation. They are not sent as email or text.</p>
    {err && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{err}</p>}
    <div className="grid min-h-[560px] overflow-hidden rounded-lg border border-border bg-card md:grid-cols-[300px_1fr]">
      <aside className={`border-r border-border ${mobile ? "hidden md:block" : ""}`}>
        <div className="p-4"><h2 className="mb-3 flex items-center gap-2 font-bold"><MessageSquare className="h-4 w-4 text-ink-primary" />Conversations</h2><Input aria-label="Search conversations" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {list.length === 0 && <p className="p-4 text-sm text-muted-foreground">No conversations yet. Open a lead and use Project rooms to start one.</p>}
        {list.map((room) => <Button key={room.id} variant="ghost" className={`h-auto w-full justify-start whitespace-normal rounded-none border-t border-border p-4 text-left ${sel === room.id ? "bg-primary/5" : ""}`} onClick={() => { setSel(room.id); setMobile(true); }}>
          <span className="w-full"><span className="flex items-center gap-2"><span className="font-semibold">{room.title}</span>{room.unread > 0 && <Badge className="ml-auto">{room.unread} new</Badge>}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{room.summary?.last_at ? (room.summary.last_body || room.summary.last_attachment || "file") : "No messages yet"}</span></span>
        </Button>)}
      </aside>
      <section className={`flex min-w-0 flex-col p-4 ${!mobile ? "hidden md:flex" : ""}`}>
        <Button size="sm" variant="ghost" className="mb-2 self-start md:hidden" onClick={() => setMobile(false)}><ArrowLeft />Conversations</Button>
        {current ? <>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">{leadName(current.lead_rec_id)} · {current.kind === "direct" ? "Customer chat" : current.name}</h2><Link className="text-sm underline" to="/dashboard/leads/$leadId" params={{ leadId: current.lead_rec_id }}>Open lead</Link></div>
          <RoomChat key={current.id} roomId={current.id} companyId={active.companyId} side="contractor" myName={displayName || active.name} {...(current.kind === "direct" ? { harborLeadId: current.lead_rec_id } : {})} />
        </> : <p className="m-auto text-sm text-muted-foreground">Select a conversation.</p>}
      </section>
    </div>
  </div>;
}

function ClientNotes() {
  const { clients, threads, setThreads } = useCrm(); const { active } = useCompany(); const [selected, setSelected] = useState(clients[0]?.id); const [text, setText] = useState("");
  const client = clients.find((c) => c.id === selected);
  return <div className="grid gap-4 rounded-lg border border-border bg-card p-4 md:grid-cols-[260px_1fr]">
    <aside className="space-y-1">{clients.length === 0 && <p className="text-sm text-muted-foreground">No clients yet.</p>}{clients.map((c) => <Button key={c.id} variant={selected === c.id ? "secondary" : "ghost"} className="w-full justify-start" onClick={() => setSelected(c.id)}>{c.name}</Button>)}</aside>
    <section className="space-y-3"><h2 className="font-bold">{client?.name ?? "Select a client"}</h2>
      {(selected ? threads[selected] ?? [] : []).map((m) => <div key={m.id} className="rounded-md border border-border p-3 text-sm"><p className="text-[10px] text-muted-foreground">{m.sender === "roofer" ? active.name : client?.name}</p><p className="whitespace-pre-wrap">{m.text}</p></div>)}
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (!selected || !text.trim()) return; setThreads((p) => addClientMessage(p, selected, text, crypto.randomUUID())); setText(""); }}>
        <Textarea aria-label="Internal client note" placeholder="Add an internal note (team only)…" value={text} onChange={(e) => setText(e.target.value)} rows={3} />
        <Button type="submit" disabled={!selected || !text.trim()}><Send />Save note</Button>
      </form></section>
  </div>;
}
