import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, Lightbulb, ShieldCheck, ThumbsUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/app/P2";
import { useCompany } from "@/lib/company";
import { STATUS_LABEL, WISH_DISCLAIMER, screenshotError, wishSchema, type WishStatus } from "@/lib/wishbox";

export const Route = createFileRoute("/_authenticated/dashboard/wishbox")({
  head: () => ({ meta: [
    { title: "WishBox — Storm Buddy" },
    { name: "description", content: "Help build the Storm Buddy you want. Share feature ideas and track their status." },
    { property: "og:title", content: "WishBox — Storm Buddy" },
    { property: "og:description", content: "Share feature ideas for Storm Buddy and follow their status." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: WishBox,
});

const db = supabase as any;

function WishBox() {
  const { active, userId } = useCompany();
  const qc = useQueryClient();
  const [title, setTitle] = useState(""); const [problem, setProblem] = useState(""); const [benefit, setBenefit] = useState("");
  const [share, setShare] = useState(false); const [file, setFile] = useState<File | null>(null); const [busy, setBusy] = useState(false);

  const mine = useQuery({ queryKey: ["wishbox", "mine", userId], queryFn: async () => {
    const { data, error } = await db.from("wishes").select("id,title,problem,benefit,status,share_opt_in,created_at,updated_at").eq("user_id", userId).order("created_at", { ascending: false });
    if (error) throw error; return data as any[];
  } });
  const updates = useQuery({ queryKey: ["wishbox", "updates", userId], queryFn: async () => {
    const { data } = await db.from("wish_updates").select("id,wish_id,status,message,read_at,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50);
    return (data ?? []) as any[];
  } });
  const board = useQuery({ queryKey: ["wishbox", "board"], queryFn: async () => { const { data } = await db.rpc("wishbox_board"); return (data ?? []) as any[]; } });
  const admin = useQuery({ queryKey: ["wishbox", "is-admin"], queryFn: async () => { const { data } = await db.rpc("is_super_admin"); return !!data; } });

  const unread = (updates.data ?? []).filter((u) => !u.read_at);
  const markRead = async () => {
    await db.from("wish_updates").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
    void qc.invalidateQueries({ queryKey: ["wishbox", "updates"] });
  };

  const submit = async () => {
    const parsed = wishSchema.safeParse({ title, problem, benefit, shareOptIn: share });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the form"); return; }
    const fileErr = screenshotError(file); if (fileErr) { toast.error(fileErr); return; }
    setBusy(true);
    try {
      let path: string | null = null;
      if (file) {
        path = `${active.companyId}/${userId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_").slice(-60)}`;
        const up = await supabase.storage.from("wishbox").upload(path, file, { contentType: file.type });
        if (up.error) throw up.error;
      }
      const { error } = await db.from("wishes").insert({ company_id: active.companyId, user_id: userId, title: parsed.data.title, problem: parsed.data.problem, benefit: parsed.data.benefit, share_opt_in: parsed.data.shareOptIn, screenshot_path: path });
      if (error) throw error;
      toast.success("Thanks! Your idea is in the WishBox.");
      setTitle(""); setProblem(""); setBenefit(""); setShare(false); setFile(null);
      void qc.invalidateQueries({ queryKey: ["wishbox", "mine"] });
    } catch { toast.error("Couldn't submit your idea. Please try again."); }
    finally { setBusy(false); }
  };

  const vote = async (id: string, voted: boolean) => {
    const res = voted ? await db.from("wish_votes").delete().eq("wish_id", id).eq("user_id", userId) : await db.from("wish_votes").insert({ wish_id: id, user_id: userId });
    if (res.error) toast.error("Couldn't save your vote"); else void qc.invalidateQueries({ queryKey: ["wishbox", "board"] });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3"><Lightbulb className="mt-1 h-6 w-6 text-primary" /><div><h2 className="font-display text-xl font-bold text-ink">WishBox</h2><p className="text-sm text-muted-foreground">Help build the Storm Buddy you want.</p></div></div>
        {admin.data && <Button asChild variant="outline" size="sm"><Link to="/super-admin/wishbox"><ShieldCheck />Review queue</Link></Button>}
      </div>
      <p className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">{WISH_DISCLAIMER}</p>

      {unread.length > 0 && (
        <Panel title={`${unread.length} new update${unread.length > 1 ? "s" : ""} on your ideas`} action={<Button size="sm" variant="ghost" onClick={markRead}>Mark read</Button>}>
          <ul className="mt-2 space-y-2 text-sm">{unread.map((u) => { const w = mine.data?.find((x) => x.id === u.wish_id); return (
            <li key={u.id} className="flex gap-2"><Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span><b>{w?.title ?? "Your idea"}</b> is now <b>{STATUS_LABEL[u.status as WishStatus]}</b>{u.message ? ` — ${u.message}` : ""}</span></li>); })}</ul>
        </Panel>
      )}

      <Panel title="Share an idea">
        <div className="mt-3 space-y-3">
          <div><Label htmlFor="wt">Your idea</Label><Input id="wt" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Text reminders before appointments" /></div>
          <div><Label htmlFor="wp">What problem does it solve?</Label><Textarea id="wp" maxLength={2000} rows={3} value={problem} onChange={(e) => setProblem(e.target.value)} /></div>
          <div><Label htmlFor="wb">How would it help your business? <span className="text-muted-foreground">(optional)</span></Label><Textarea id="wb" maxLength={1000} rows={2} value={benefit} onChange={(e) => setBenefit(e.target.value)} /></div>
          <div><Label htmlFor="ws">Screenshot <span className="text-muted-foreground">(optional, image up to 5 MB)</span></Label><Input id="ws" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={share} onChange={(e) => setShare(e.target.checked)} /><span>Storm Buddy may post a short, anonymous summary on the shared ideas board for others to vote on. Your name, company and customer details are never shown.</span></label>
          <p className="text-xs text-muted-foreground">Please don't include customer names, addresses or phone numbers. We'll attach your name and company automatically so we can follow up.</p>
          <Button onClick={submit} disabled={busy} className="w-full sm:w-auto">{busy ? "Sending…" : "Submit idea"}</Button>
        </div>
      </Panel>

      <Panel title="My ideas">
        {mine.isPending ? <p className="mt-2 text-sm text-muted-foreground">Loading…</p> : !mine.data?.length ? <p className="mt-2 text-sm text-muted-foreground">No ideas yet — your first one goes here.</p> : (
          <ul className="mt-2 divide-y divide-border">{mine.data.map((w) => (
            <li key={w.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <div className="min-w-0"><p className="font-medium">{w.title}</p><p className="line-clamp-2 text-sm text-muted-foreground">{w.problem}</p><p className="text-xs text-muted-foreground">Sent {new Date(w.created_at).toLocaleDateString()}</p></div>
              <Badge variant={w.status === "released" ? "default" : "secondary"}>{STATUS_LABEL[w.status as WishStatus]}</Badge>
            </li>))}</ul>
        )}
      </Panel>

      <Panel title="Shared ideas board">
        <p className="mt-1 text-xs text-muted-foreground">Anonymous summaries of ideas other contractors chose to share. Votes help us gauge interest; they don't guarantee delivery.</p>
        {!board.data?.length ? <p className="mt-2 text-sm text-muted-foreground">Nothing on the board yet.</p> : (
          <ul className="mt-2 divide-y divide-border">{board.data.map((b) => (
            <li key={b.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0"><p className="font-medium">{b.title}</p>{b.summary && <p className="text-sm text-muted-foreground">{b.summary}</p>}<Badge variant="outline" className="mt-1">{STATUS_LABEL[b.status as WishStatus]}</Badge></div>
              <Button size="sm" variant={b.voted ? "default" : "outline"} onClick={() => vote(b.id, b.voted)} aria-label={b.voted ? "Remove vote" : "Vote"}><ThumbsUp />{Number(b.votes)}</Button>
            </li>))}</ul>
        )}
      </Panel>
    </div>
  );
}
