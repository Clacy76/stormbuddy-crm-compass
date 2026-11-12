import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/super-admin_/access-requests")({
  head: () => ({ meta: [
    { title: "CRM Access Requests — Storm Buddy Super Admin" },
    { name: "description", content: "Approve or reject new CRM company access requests." },
    { property: "og:title", content: "CRM Access Requests — Storm Buddy" },
    { property: "og:description", content: "Protected approval queue for new CRM companies." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Requests,
});

function Requests() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const isAdmin = useQuery({ queryKey: ["access-req", "is-admin"], queryFn: async () => { const { data } = await supabase.rpc("is_super_admin"); return !!data; } });
  const list = useQuery({ enabled: !!isAdmin.data, queryKey: ["access-req", "list"], queryFn: async () => {
    const { data, error } = await supabase.from("crm_access_requests").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) throw error; return data;
  } });
  if (isAdmin.isPending) return <p className="p-6 text-sm text-muted-foreground">Checking access…</p>;
  if (!isAdmin.data) return <div className="mx-auto max-w-lg p-8"><ShieldCheck className="mb-4 h-10 w-10 text-muted-foreground" /><h1 className="text-2xl font-bold">Platform admin required</h1><Button asChild variant="outline" className="mt-4"><Link to="/dashboard">Back to CRM</Link></Button></div>;
  const decide = async (id: string, approve: boolean) => {
    if (!confirm(approve ? "Approve and create this company with the requester as owner?" : "Reject this request?")) return;
    setBusy(id);
    const { error } = await supabase.rpc("decide_crm_access", { _id: id, _approve: approve, _note: notes[id] ?? "" });
    setBusy(null);
    if (error) return void toast.error(error.message);
    toast.success(approve ? "Approved — company created" : "Rejected");
    await qc.invalidateQueries({ queryKey: ["access-req", "list"] });
  };
  return (
    <div className="mx-auto max-w-5xl p-6">
      <Button asChild variant="outline" size="sm"><Link to="/super-admin"><ArrowLeft />Super Admin</Link></Button>
      <h1 className="mt-4 text-2xl font-bold">CRM access requests</h1>
      <p className="mb-4 text-sm text-muted-foreground">New sign-ups get no company or CRM data until approved here, invited by a company, or provisioned by verified billing. Every decision is recorded in the admin audit log.</p>
      {list.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : !list.data?.length ? <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">No requests yet.</p> : (
        <div className="grid gap-3">{list.data.map((r) => (
          <div key={r.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-semibold">{r.company_name}</p><p className="text-sm text-muted-foreground">{r.email} · {new Date(r.created_at).toLocaleString()}</p></div>
              <Badge variant={r.status === "pending" ? "default" : "secondary"}>{r.status}</Badge>
            </div>
            {r.note && <p className="mt-2 text-sm">{r.note}</p>}
            {r.status === "pending" ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Input className="max-w-sm" aria-label="Decision note" placeholder="Decision note (optional, shown to requester)" value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                <Button disabled={busy === r.id} onClick={() => void decide(r.id, true)}>Approve</Button>
                <Button variant="outline" disabled={busy === r.id} onClick={() => void decide(r.id, false)}>Reject</Button>
              </div>
            ) : r.decision_note ? <p className="mt-2 text-xs text-muted-foreground">Note: {r.decision_note}</p> : null}
          </div>
        ))}</div>
      )}
    </div>
  );
}
