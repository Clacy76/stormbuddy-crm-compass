import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Download, Mail, MessageSquare, Plus, Printer, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { RoomChat } from "@/components/app/RoomChat";

type Room = { id: string; name: string; kind: string };
type Member = { id: string; email: string; display_name: string; role: string; joined_at: string | null; revoked_at: string | null };
const ROLES: [string, string][] = [["insurance_agent", "Insurance agent"], ["adjuster", "Adjuster"], ["public_adjuster", "Public adjuster"], ["property_manager", "Property manager"], ["homeowner", "Homeowner"], ["guest", "Other guest"]];

/** StormBuddy lead page: customer chat plus project rooms, all shared with HarborShield 360. */
export function ProjectRooms({ companyId, leadId, myName, canEdit }: { companyId: string; leadId: string; myName: string; canEdit: boolean }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [newName, setNewName] = useState("");
  const [inv, setInv] = useState({ email: "", name: "", role: "insurance_agent" });
  const [link, setLink] = useState("");

  const load = useCallback(async () => {
    const direct = await supabase.rpc("ensure_direct_room", { _company: companyId, _lead: leadId });
    const { data } = await supabase.from("project_rooms").select("id,name,kind").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at");
    const list = (data ?? []) as Room[];
    setRooms(list);
    setSel((s) => s ?? (direct.data as string | null) ?? list[0]?.id ?? null);
  }, [companyId, leadId]);
  useEffect(() => { void load(); }, [load]);

  const loadMembers = useCallback(async () => {
    if (!sel) return;
    const { data } = await supabase.from("room_members").select("id,email,display_name,role,joined_at,revoked_at").eq("room_id", sel).is("revoked_at", null).order("created_at");
    setMembers((data ?? []) as Member[]);
  }, [sel]);
  useEffect(() => { setLink(""); void loadMembers(); }, [loadMembers]);

  const [meta, setMeta] = useState<{ count: number; last: string; lastAt: string } | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  const loadMeta = useCallback(async () => {
    if (!sel) { setMeta(null); return; }
    const [c, l] = await Promise.all([
      supabase.from("room_messages").select("id", { count: "exact", head: true }).eq("room_id", sel),
      supabase.from("room_messages").select("body,attachment_name,created_at").eq("room_id", sel).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const row = l.data as { body: string | null; attachment_name: string | null; created_at: string } | null;
    setMeta({ count: c.count ?? 0, last: row?.body ?? (row?.attachment_name ? "photo or file" : ""), lastAt: row?.created_at ?? "" });
  }, [sel]);
  useEffect(() => { setOpen(null); void loadMeta(); }, [loadMeta]);
  useEffect(() => {
    if (!sel) return;
    const ch = supabase.channel(`rooms-meta-${sel}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${sel}` }, () => void loadMeta())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [sel, loadMeta]);
  const expanded = open ?? (meta?.count ?? 0) > 0;

  const room = rooms.find((r) => r.id === sel);
  const roomTitle = room ? (room.kind === "direct" ? "Customer chat" : room.name) : "Chat";
  const n = meta?.count ?? 0;
  const summary = !room ? "No chat yet — click to open"
    : n === 0 ? `${roomTitle} · no messages yet`
    : `${roomTitle} · ${n} message${n === 1 ? "" : "s"} · last: “${(meta?.last || "photo or file").slice(0, 60)}” · ${meta?.lastAt ? new Date(meta.lastAt).toLocaleDateString() : ""}`;

  const transcript = async () => {
    if (!sel) return null;
    const { data, error } = await supabase.from("room_messages").select("author_name,body,created_at,attachment_name").eq("room_id", sel).order("created_at").limit(2000);
    if (error) { toast.error("Couldn't load the chat"); return null; }
    const rows = (data ?? []) as { author_name: string | null; body: string | null; created_at: string; attachment_name: string | null }[];
    if (!rows.length) { toast.info("No messages in this chat yet"); return null; }
    return rows;
  };
  const asText = (rows: NonNullable<Awaited<ReturnType<typeof transcript>>>) =>
    `${roomTitle}\nExported ${new Date().toLocaleString()}\n\n` + rows.map((m) => `[${new Date(m.created_at).toLocaleString()}] ${m.author_name || "Unknown"}: ${m.body ?? ""}${m.attachment_name ? ` (attachment: ${m.attachment_name})` : ""}`).join("\n");

  const download = async () => {
    const rows = await transcript(); if (!rows) return;
    const blob = new Blob([asText(rows)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = `${roomTitle.replace(/[^\w-]+/g, "-")}-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const print = async () => {
    const w = window.open("", "_blank");
    const rows = await transcript(); if (!rows || !w) { w?.close(); return; }
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    w.document.write(`<html><head><title>${esc(roomTitle)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#111}h1{font-size:18px}.m{border-bottom:1px solid #ddd;padding:8px 0}.t{color:#666;font-size:12px}</style></head><body><h1>${esc(roomTitle)}</h1><p class="t">Printed ${esc(new Date().toLocaleString())}</p>${rows.map((m) => `<div class="m"><div class="t">${esc(new Date(m.created_at).toLocaleString())} · <b>${esc(m.author_name || "Unknown")}</b></div><div>${esc(m.body ?? "")}${m.attachment_name ? ` <i>(attachment: ${esc(m.attachment_name)})</i>` : ""}</div></div>`).join("")}</body></html>`);
    w.document.close(); w.focus(); w.print();
  };
  const email = async () => {
    const rows = await transcript(); if (!rows) return;
    let body = asText(rows);
    if (body.length > 1800) { body = body.slice(0, 1800) + "\n\n…(chat shortened — use Download to attach the full transcript)"; void download(); }
    window.location.href = `mailto:?subject=${encodeURIComponent(roomTitle + " transcript")}&body=${encodeURIComponent(body)}`;
  };

  const create = async (kind: "group" | "internal") => {
    if (!newName.trim()) return;
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("project_rooms").insert({ company_id: companyId, lead_rec_id: leadId, name: newName.trim().slice(0, 80), kind, created_by: u.user?.id ?? null }).select("id").single();
    if (error) { toast.error("Couldn't create the room"); return; }
    setNewName(""); setSel(data.id); void load();
  };

  const invite = async () => {
    if (!sel) return;
    const { data, error } = await supabase.rpc("invite_to_room", { _room: sel, _email: inv.email, _name: inv.name, _role: inv.role });
    if (error || !data) { toast.error(error?.message ?? "Couldn't invite"); return; }
    const url = `${window.location.origin}/join/${data}?room=1`;
    setLink(url);
    let copied = false;
    try { await navigator.clipboard.writeText(url); copied = true; } catch { /* Show the link for manual copying. */ }
    toast.success(copied ? "Invitation link created and copied — no email was sent" : "Invitation link created — copy it below; no email was sent");
    setInv({ email: "", name: "", role: inv.role }); void loadMembers();
  };

  const remove = async (m: Member) => {
    const { error } = await supabase.from("room_members").update({ revoked_at: new Date().toISOString() }).eq("id", m.id);
    if (error) { toast.error(`Participant was not removed: ${error.message}`); return; }
    const { error: auditError } = await supabase.from("access_audit").insert({ company_id: companyId, lead_rec_id: leadId, actor: (await supabase.auth.getUser()).data.user?.id ?? null, action: "room_member_removed", detail: `${m.role} ${m.email}` });
    if (auditError) toast.warning("Participant removed, but the audit entry could not be saved");
    else toast.success(`${m.display_name || m.email} removed`);
    void loadMembers();
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className={`flex flex-wrap items-center justify-between gap-2 bg-primary/8 px-4 py-3 ${expanded ? "border-b border-border" : ""}`}>
        <button type="button" onClick={() => setOpen(!expanded)} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><MessageSquare className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">Chat with customer & project rooms<ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expanded ? "rotate-180" : ""}`} /></span>
            {!expanded && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{summary}</span>}
          </span>
        </button>
        {room && n > 0 && <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={download}><Download />Download</Button>
          <Button size="sm" variant="outline" onClick={print}><Printer />Print</Button>
          <Button size="sm" variant="outline" onClick={email}><Mail />Email</Button>
        </div>}
      </div>
      {expanded && <div className="space-y-3 px-4 pb-4">
      <div className="flex flex-wrap gap-1">
        {rooms.map((r) => <Button key={r.id} size="sm" variant={r.id === sel ? "default" : "outline"} onClick={() => setSel(r.id)}>{r.kind === "direct" ? "Customer chat" : r.name}{r.kind === "internal" && <Badge variant="secondary" className="ml-1">Internal</Badge>}</Button>)}
      </div>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Input aria-label="New room name" className="w-56" placeholder="New room, e.g. Insurance coordination" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <Button size="sm" variant="outline" onClick={() => create("group")} disabled={!newName.trim()}><Plus />Group room</Button>
          <Button size="sm" variant="ghost" onClick={() => create("internal")} disabled={!newName.trim()}><Plus />Internal-only room</Button>
        </div>
      )}
      {room && <>
        <p className="text-xs text-muted-foreground">
          {room.kind === "direct" ? "Private chat with the homeowner. They reply from HarborShield 360. Invite them from the HarborShield panel above first."
            : room.kind === "internal" ? "Your team only. Homeowners and guests can never see this room."
            : "Only people listed here can see this room. Joining a room never opens other rooms or job files."}
        </p>
        {room.kind !== "internal" && (
          <div className="flex flex-wrap gap-1 text-xs">
            {members.length === 0 ? <span className="text-muted-foreground">No outside participants yet.</span> : members.map((m) => (
              <span key={m.id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1">{m.display_name || m.email} · {ROLES.find((r) => r[0] === m.role)?.[1] ?? m.role}{!m.joined_at && " (invited)"}{canEdit && <button aria-label={`Remove ${m.email}`} onClick={() => remove(m)}><X className="h-3 w-3" /></button>}</span>
            ))}
          </div>
        )}
        {canEdit && room.kind === "group" && (
          <div className="flex flex-wrap gap-2">
            <Input aria-label="Participant email" className="w-52" type="email" placeholder="email" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} />
            <Input aria-label="Participant name" className="w-40" placeholder="name" value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} />
            <select aria-label="Participant role" className="rounded-md border border-input bg-background px-2 text-sm" value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <Button size="sm" onClick={invite} disabled={!inv.email.includes("@")}><UserPlus />Create invitation link</Button>
          </div>
        )}
        {link && <p className="break-all rounded bg-muted p-2 text-xs">{link}</p>}
        <RoomChat key={room.id} roomId={room.id} companyId={companyId} side="contractor" myName={myName} {...(room.kind === "direct" ? { harborLeadId: leadId } : {})} />
      </>}
      </div>}
    </Card>
  );
}
