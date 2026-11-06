import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Lightbulb, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { STATUS_LABEL, WISH_STATUSES, boardTextProblem, type WishStatus } from "@/lib/wishbox";

export const Route = createFileRoute("/_authenticated/super-admin_/wishbox")({
  head: () => ({ meta: [
    { title: "WishBox Review — Storm Buddy Super Admin" },
    { name: "description", content: "Platform-admin review queue for Storm Buddy feature requests." },
    { property: "og:title", content: "WishBox Review — Storm Buddy" },
    { property: "og:description", content: "Protected review queue for contractor feature ideas." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Review,
});
const db = supabase as any;

function Review() {
  const qc = useQueryClient();
  const isAdmin = useQuery({ queryKey: ["wishbox", "is-admin"], queryFn: async () => { const { data } = await db.rpc("is_super_admin"); return !!data; } });
  const list = useQuery({ enabled: !!isAdmin.data, queryKey: ["wishbox", "queue"], queryFn: async () => {
    const [w, r, c] = await Promise.all([
      db.from("wishes").select("*").order("created_at", { ascending: false }).limit(500),
      db.from("wish_reviews").select("*"),
      db.from("companies").select("id,name"),
    ]);
    if (w.error) throw w.error;
    const rev = new Map((r.data ?? []).map((x: any) => [x.wish_id, x])); const co = new Map((c.data ?? []).map((x: any) => [x.id, x.name]));
    return (w.data as any[]).map((x) => ({ ...x, review: rev.get(x.id) ?? null, company: co.get(x.company_id) ?? "Company" }));
  } });
  const [status, setStatus] = useState<string>("open"); const [q, setQ] = useState(""); const [sel, setSel] = useState<string | null>(null);
  const rows = useMemo(() => (list.data ?? []).filter((w) =>
    (status === "all" || (status === "open" ? !["released", "not_planned"].includes(w.status) : w.status === status)) &&
    (!q || `${w.title} ${w.problem} ${w.company}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (a.review?.priority ?? 3) - (b.review?.priority ?? 3)), [list.data, status, q]);
  const groups = useMemo(() => { const m = new Map<string, number>(); for (const w of list.data ?? []) if (w.review?.duplicate_of) m.set(w.review.duplicate_of, (m.get(w.review.duplicate_of) ?? 0) + 1); return m; }, [list.data]);

  if (isAdmin.isPending) return <p className="p-6 text-sm text-muted-foreground">Checking access…</p>;
  if (!isAdmin.data) return <div className="mx-auto max-w-lg p-8"><ShieldCheck className="mb-4 h-10 w-10 text-muted-foreground" /><h1 className="text-2xl font-bold">Platform admin required</h1><p className="my-4 text-muted-foreground">The WishBox review queue is limited to Storm Buddy super admins.</p><Button asChild variant="outline"><Link to="/dashboard/wishbox">Back to WishBox</Link></Button></div>;
  const current = list.data?.find((w) => w.id === sel);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-3"><Lightbulb className="h-7 w-7 text-primary" /><div><h1 className="text-xl font-bold">WishBox review queue</h1><p className="text-sm text-muted-foreground">{list.data?.length ?? 0} ideas · super admin only</p></div></div>
        <div className="flex gap-2"><Button asChild variant="outline"><Link to="/super-admin"><ArrowLeft />Super Admin</Link></Button><Button asChild variant="outline"><Link to="/dashboard/wishbox">WishBox</Link></Button></div>
      </div></header>
      <main className="mx-auto grid max-w-6xl gap-5 px-5 py-5 lg:grid-cols-[1fr_1.1fr]">
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select aria-label="Filter status" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="open">Open</option><option value="all">All</option>{WISH_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
            <Input className="h-9 flex-1" placeholder="Search ideas or company" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {list.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : !rows.length ? <p className="text-sm text-muted-foreground">No ideas match.</p> :
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">{rows.map((w) => (
              <li key={w.id}><button className={`w-full p-3 text-left hover:bg-muted/50 ${sel === w.id ? "bg-muted" : ""}`} onClick={() => setSel(w.id)}>
                <div className="flex items-start justify-between gap-2"><p className="font-medium">{w.title}</p><Badge variant="secondary">{STATUS_LABEL[w.status as WishStatus]}</Badge></div>
                <p className="text-xs text-muted-foreground">{w.company} · P{w.review?.priority ?? 3} · {new Date(w.created_at).toLocaleDateString()}{w.review?.duplicate_of ? " · duplicate" : ""}{groups.get(w.id) ? ` · ${groups.get(w.id)} duplicates` : ""}{w.share_opt_in ? " · board opt-in" : ""}</p>
              </button></li>))}</ul>}
        </section>
        {current ? <Editor key={current.id} wish={current} all={list.data ?? []} onSaved={() => void qc.invalidateQueries({ queryKey: ["wishbox"] })} /> : <p className="text-sm text-muted-foreground">Select an idea to review.</p>}
      </main>
    </div>
  );
}

function Editor({ wish, all, onSaved }: { wish: any; all: any[]; onSaved: () => void }) {
  const r = wish.review ?? {};
  const [status, setStatus] = useState<string>(wish.status); const [priority, setPriority] = useState<number>(r.priority ?? 3);
  const [dup, setDup] = useState<string>(r.duplicate_of ?? ""); const [notes, setNotes] = useState<string>(r.internal_notes ?? "");
  const [board, setBoard] = useState<boolean>(!!r.board_visible); const [pt, setPt] = useState<string>(r.public_title ?? ""); const [ps, setPs] = useState<string>(r.public_summary ?? "");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const shot = useQuery({ enabled: !!wish.screenshot_path, queryKey: ["wishbox", "shot", wish.id], queryFn: async () => (await supabase.storage.from("wishbox").createSignedUrl(wish.screenshot_path, 600)).data?.signedUrl ?? null });
  const save = async () => {
    if (board) { const p = boardTextProblem(`${pt} ${ps}`); if (p) { toast.error(p); return; } }
    setBusy(true);
    const { error } = await db.rpc("wishbox_review", { _wish: wish.id, _status: status, _priority: priority, _duplicate_of: dup || null, _notes: notes, _board: board, _public_title: pt, _public_summary: ps, _message: msg });
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success(status !== wish.status || msg ? "Saved — submitter notified" : "Saved"); setMsg(""); onSaved(); }
  };
  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div><h2 className="text-lg font-bold">{wish.title}</h2><p className="text-xs text-muted-foreground">{wish.company} · {wish.submitter_email ?? "unknown"} · {new Date(wish.created_at).toLocaleString()}</p></div>
      <div className="space-y-1 text-sm"><p><b>Problem:</b> {wish.problem}</p>{wish.benefit && <p><b>Benefit:</b> {wish.benefit}</p>}</div>
      {shot.data && <a href={shot.data} target="_blank" rel="noreferrer"><img src={shot.data} alt="Submitted screenshot" className="max-h-64 rounded border border-border" /></a>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Status</Label><select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>{WISH_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
        <div><Label>Priority (1 = highest)</Label><select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={priority} onChange={(e) => setPriority(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>P{n}</option>)}</select></div>
      </div>
      <div><Label>Duplicate of</Label><select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={dup} onChange={(e) => setDup(e.target.value)}><option value="">Not a duplicate</option>{all.filter((w) => w.id !== wish.id && !w.review?.duplicate_of).map((w) => <option key={w.id} value={w.id}>{w.title.slice(0, 70)}</option>)}</select></div>
      <div><Label>Internal notes (never shown to submitter)</Label><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      <div><Label>Message to submitter (optional)</Label><Textarea rows={2} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Sent with the status update" /></div>
      <div className="space-y-2 rounded-md border border-border p-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!wish.share_opt_in} checked={board} onChange={(e) => setBoard(e.target.checked)} />Show on shared ideas board {!wish.share_opt_in && <span className="text-muted-foreground">(submitter did not opt in)</span>}</label>
        {board && <><Input placeholder="Public title (no customer or company details)" value={pt} onChange={(e) => setPt(e.target.value)} /><Textarea rows={2} placeholder="Public summary" value={ps} onChange={(e) => setPs(e.target.value)} /></>}
      </div>
      <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save review"}</Button>
    </section>
  );
}
