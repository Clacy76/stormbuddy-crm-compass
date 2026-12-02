import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Paperclip, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { syncHarborChat } from "@/lib/harborshield-chat.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Msg = { id: string; author_id: string; author_name: string; author_side: string; body: string; attachment_path: string | null; attachment_name: string | null; created_at: string; external_origin?: string | null };

/** One shared conversation, used by both StormBuddy (side "contractor") and HarborShield 360 (side "homeowner"/"guest"). */
/** harborLeadId is passed only for a lead's direct Customer chat on the staff side; it lets that one thread exchange messages with the separate HarborShield 360 app when the connection is set up. */
export function RoomChat({ roomId, companyId, side, myName, harborLeadId }: { roomId: string; companyId: string; side: "contractor" | "homeowner" | "guest"; myName: string; harborLeadId?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [me, setMe] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const syncHarbor = useServerFn(syncHarborChat);
  const [harbor, setHarbor] = useState("");
  const bridged = side === "contractor" && !!harborLeadId;

  const runHarborSync = useCallback(async () => {
    if (!bridged || !harborLeadId) return null;
    try {
      const result = await syncHarbor({ data: { companyId, leadId: harborLeadId } });
      setHarbor(result.state);
      return result;
    } catch { setHarbor("error"); return null; }
  }, [bridged, harborLeadId, companyId, syncHarbor]);

  // Checks HarborShield 360 only while this chat is open, and stops entirely when the lead is not connected.
  useEffect(() => {
    if (!bridged) return;
    let stopped = false; let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const result = document.hidden ? { state: "active" } : await runHarborSync();
      if (stopped) return;
      if (result && (result.state === "active" || result.state === "awaiting_homeowner")) timer = setTimeout(() => void tick(), 30000);
    };
    void tick();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [bridged, runHarborSync]);

  const sign = useCallback(async (list: Msg[]) => {
    const paths = list.map((m) => m.attachment_path).filter((p): p is string => !!p);
    if (!paths.length) return;
    const { data } = await supabase.storage.from("field-photos").createSignedUrls(paths, 600);
    setUrls((u) => ({ ...u, ...Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path!, d.signedUrl as string])) }));
  }, []);

  const markRead = useCallback(async (uid: string) => {
    await supabase.from("room_reads").upsert({ user_id: uid, room_id: roomId, last_read_at: new Date().toISOString() });
  }, [roomId]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user || !alive) return;
      setMe(u.user.id);
      setError("");
      const { data, error: loadError } = await supabase.from("room_messages").select("*").eq("room_id", roomId).order("created_at", { ascending: false }).limit(500);
      if (!alive) return;
      if (loadError) { setError(`Messages could not be loaded: ${loadError.message}`); return; }
      const latest = (data ?? []) as Msg[];
      setMsgs([...latest].reverse()); setHasMore(latest.length === 500); void sign(latest); void markRead(u.user.id);
    })();
    const ch = supabase.channel(`room-${roomId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${roomId}` }, (p) => {
        const m = p.new as Msg;
        setMsgs((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        void sign([m]);
      })
      .subscribe();
    return () => { alive = false; void supabase.removeChannel(ch); };
  }, [roomId, sign, markRead]);

  const latestMessageId = msgs[msgs.length - 1]?.id;
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); if (me) void markRead(me); }, [latestMessageId, me, markRead]);

  const loadOlder = async () => {
    const oldest = msgs[0]?.created_at;
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    const { data, error: olderError } = await supabase.from("room_messages").select("*").eq("room_id", roomId).lt("created_at", oldest).order("created_at", { ascending: false }).limit(500);
    setLoadingOlder(false);
    if (olderError) { setError(`Earlier messages could not be loaded: ${olderError.message}`); return; }
    const older = (data ?? []) as Msg[];
    setMsgs((current) => [...[...older].reverse(), ...current]);
    setHasMore(older.length === 500);
    void sign(older);
  };

  const send = async (file?: File) => {
    if (!text.trim() && !file) return;
    setBusy(true);
    let attachment_path: string | null = null, attachment_name: string | null = null;
    if (file) {
      if (file.size > 20 * 1024 * 1024) { toast.error("Files must be under 20 MB"); setBusy(false); return; }
      if (!/^(image\/|application\/pdf)/.test(file.type)) { toast.error("Only photos and PDFs"); setBusy(false); return; }
      const path = `${companyId}/rooms/${roomId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await supabase.storage.from("field-photos").upload(path, file, { contentType: file.type });
      if (up.error) { toast.error("Couldn't attach the file"); setBusy(false); return; }
      attachment_path = path; attachment_name = file.name;
    }
    const { data, error } = await supabase.from("room_messages").insert({ room_id: roomId, company_id: companyId, author_id: me, author_name: myName, author_side: side, body: text.trim(), attachment_path, attachment_name }).select().single();
    setBusy(false);
    if (error) { setError(`Message not sent: ${error.message}`); toast.error("Message not sent — check the error shown and try again"); return; }
    setError("");
    setText(""); setMsgs((p) => (p.some((x) => x.id === data.id) ? p : [...p, data as Msg])); void sign([data as Msg]);
    if (fileRef.current) fileRef.current.value = "";
    if (bridged && (harbor === "active" || harbor === "awaiting_homeowner")) {
      const result = await runHarborSync();
      if (result?.state === "active" && result.undelivered > 0) toast.warning("Saved here, but HarborShield 360 has not confirmed it yet. It will be tried again while this chat is open.");
      if (result?.state === "stopped") toast.warning("Saved here. The HarborShield 360 connection has ended, so it was not sent there.");
    }
  };

  const shown = useMemo(() => (q ? msgs.filter((m) => `${m.body} ${m.author_name} ${m.attachment_name ?? ""}`.toLowerCase().includes(q.toLowerCase())) : msgs), [msgs, q]);

  return (
    <div className="flex max-h-[19rem] min-h-0 flex-col rounded-lg border border-border bg-card">
      {msgs.length > 0 && <div className="flex items-center gap-2 border-b border-border p-2"><Search className="h-4 w-4 text-muted-foreground" /><Input aria-label="Search messages" className="h-8" placeholder="Search this conversation" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {bridged && (harbor === "active" || harbor === "awaiting_homeowner" || harbor === "stopped") && <p role="status" className="border-b border-border px-3 py-1.5 text-xs text-muted-foreground">{harbor === "active" ? "Connected to the HarborShield 360 app. Your text messages go to the homeowner there, and their replies appear here. Photos and files stay in this CRM." : harbor === "awaiting_homeowner" ? "Waiting for the homeowner to accept in the HarborShield 360 app. Messages sent now are delivered once they do." : "The HarborShield 360 app connection has ended. Messages stay in this CRM only."}</p>}
      {error && <p role="alert" className="border-b border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{error}</p>}
      <div className="min-h-[2.75rem] flex-1 space-y-2 overflow-y-auto p-3">
        {hasMore && !q && <Button type="button" size="sm" variant="ghost" className="w-full" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? "Loading earlier messages…" : "Load earlier messages"}</Button>}
        {shown.length === 0 && <p className="py-1 text-center text-sm text-muted-foreground">{q ? "No matches." : "No messages yet. Say hello."}</p>}
        {shown.map((m) => {
          const mine = m.author_id === me;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                <p className={`text-[11px] font-semibold ${mine ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{m.author_name || (m.author_side === "contractor" ? "Contractor" : "Customer")} · {new Date(m.created_at).toLocaleString()}{m.external_origin === "harborshield" ? " · via HarborShield 360 app" : ""}</p>
                {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                {m.attachment_path && (urls[m.attachment_path]
                  ? (/\.pdf$/i.test(m.attachment_path) ? <a className="underline" href={urls[m.attachment_path]} target="_blank" rel="noreferrer">{m.attachment_name}</a> : <a href={urls[m.attachment_path]} target="_blank" rel="noreferrer"><img src={urls[m.attachment_path]} alt={m.attachment_name ?? "Photo"} className="mt-1 max-h-48 rounded" /></a>)
                  : <p className="text-xs">{m.attachment_name}</p>)}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form className="flex gap-2 border-t border-border p-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} />
        <Button type="button" size="icon" variant="ghost" aria-label="Attach photo or PDF" onClick={() => fileRef.current?.click()}><Paperclip /></Button>
        <Input aria-label="Message" placeholder="Type a message" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
        <Button type="submit" disabled={busy || !text.trim()}><Send />Send</Button>
      </form>
    </div>
  );
}
