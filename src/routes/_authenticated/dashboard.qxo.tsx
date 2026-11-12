import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Minus, Plus, Search, Send, Save, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useCrm } from "@/components/app/CrmContext";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { qxoAccounts, qxoSearch, qxoStatus, qxoSubmit } from "@/lib/qxo.functions";

export const Route = createFileRoute("/_authenticated/dashboard/qxo")({
  validateSearch: (s: Record<string, unknown>): { job?: string | undefined } => (typeof s["job"] === "string" && s["job"] ? { job: s["job"] } : {}),
  head: () => ({ meta: [
    { title: "QXO Ordering · StormBuddy" },
    { name: "description", content: "Pick your QXO account and branch, search products with your pricing, build a job cart and send orders." },
    { property: "og:title", content: "QXO Ordering · StormBuddy" },
    { property: "og:description", content: "Job-linked QXO material ordering with explicit confirmation and order history." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: QxoOrdering,
});

type Line = { sku: string; name: string; qty: number; unit: string; price: number | null };
type Status = Awaited<ReturnType<typeof qxoStatus>>;
type Order = { id: string; po: string; job_rec_id: string; created_at: string; items: Line[]; qxo_state: string | null; qxo_order_id: string | null; qxo_message: string | null };

const stateLabel: Record<string, string> = { draft: "Draft · not sent", submitting: "Sending…", confirmed: "Confirmed by QXO", unknown: "Needs checking with QXO", rejected: "Not accepted by QXO" };

function QxoOrdering() {
  const { jobs } = useCrm();
  const { active, userId } = useCompany();
  const companyId = active?.companyId ?? "";
  const status$ = useServerFn(qxoStatus), accounts$ = useServerFn(qxoAccounts), search$ = useServerFn(qxoSearch), submit$ = useServerFn(qxoSubmit);
  const [status, setStatus] = useState<Status | null>(null);
  const [conn, setConn] = useState({ account_id: "", account_name: "", branch_id: "", branch_name: "", job_number: "" });
  const [lists, setLists] = useState<{ accounts: { id: string; name: string }[]; branches: { id: string; name: string }[]; message: string | null }>({ accounts: [], branches: [], message: null });
  const [q, setQ] = useState(""); const [results, setResults] = useState<Awaited<ReturnType<typeof qxoSearch>>["items"]>([]); const [searchMsg, setSearchMsg] = useState<string | null>(null);
  const [manual, setManual] = useState({ sku: "", name: "", unit: "EA" });
  const { job: ctxJob } = Route.useSearch();
  const [job, setJob] = useState(ctxJob ?? jobs[0]?.id ?? ""); const [po, setPo] = useState(""); const [method, setMethod] = useState<"Delivery" | "Pickup">("Delivery");
  const [date, setDate] = useState(""); const [notes, setNotes] = useState(""); const [address, setAddress] = useState(() => jobs.find((j) => j.id === ctxJob)?.address ?? "");
  const [cart, setCart] = useState<Line[]>([]); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!jobs.some((j) => j.id === job)) setJob(jobs.some((j) => j.id === ctxJob) ? ctxJob! : jobs[0]?.id ?? "");
    const cj = jobs.find((j) => j.id === ctxJob); if (cj) setAddress((a) => a || cj.address);
  }, [jobs, job]);

  const loadOrders = async () => {
    const { data } = await supabase.from("material_orders").select("id, po, job_rec_id, created_at, items, qxo_state, qxo_order_id, qxo_message").eq("company_id", companyId).eq("supplier", "QXO").order("created_at", { ascending: false }).limit(50);
    setOrders((data ?? []) as unknown as Order[]);
  };
  useEffect(() => {
    if (!companyId) return;
    status$({ data: { companyId } }).then(setStatus).catch((e) => toast.error(e.message));
    supabase.from("qxo_connections").select("account_id, account_name, branch_id, branch_name, job_number").eq("company_id", companyId).maybeSingle().then(({ data }) => data && setConn({ account_id: data.account_id ?? "", account_name: data.account_name ?? "", branch_id: data.branch_id ?? "", branch_name: data.branch_name ?? "", job_number: data.job_number ?? "" }));
    accounts$({ data: { companyId } }).then((r) => setLists({ accounts: r.accounts, branches: r.branches, message: r.message })).catch(() => {});
    loadOrders();
  }, [companyId]);

  const saveConn = async () => {
    const { error } = await supabase.from("qxo_connections").upsert({ company_id: companyId, ...conn, updated_by: userId });
    error ? toast.error("Only owners or people who manage integrations can change the QXO account") : toast.success("QXO account and branch saved");
  };
  const search = async () => {
    if (q.trim().length < 2) return;
    const r = await search$({ data: { companyId, q } }); setResults(r.items); setSearchMsg(r.message);
  };
  const addLine = (l: Line) => setCart((c) => { const i = c.findIndex((x) => x.sku === l.sku && x.unit === l.unit); if (i < 0) return [...c, l]; const n = [...c]; n[i] = { ...n[i]!, qty: n[i]!.qty + 1 }; return n; });
  const setQty = (i: number, d: number) => setCart((c) => c.map((l, n) => n === i ? { ...l, qty: Math.max(1, l.qty + d) } : l));
  const total = cart.reduce((s, l) => s + (l.price ?? 0) * l.qty, 0); const unpriced = cart.some((l) => l.price == null);

  const saveDraft = async () => {
    if (!job || !po || !cart.length) { toast.error("Pick a job, enter a PO number and add items"); return null; }
    setBusy(true);
    const { data, error } = await supabase.from("material_orders").insert({ company_id: companyId, job_rec_id: job, po, supplier: "QXO", method, address, notes, delivery_date: date || null, items: cart.map((l) => ({ sku: l.sku, name: l.name, qty: l.qty, unit: l.unit, price: l.price })), created_by: userId }).select("id").single();
    setBusy(false);
    if (error) { toast.error("Your role can't save material orders"); return null; }
    toast.success("Saved as a draft on the job", { description: "Not sent to QXO." }); loadOrders(); return data.id as string;
  };
  const send = async (orderId: string) => {
    setBusy(true);
    try { const r = await submit$({ data: { companyId, orderId, confirmed: true } }); r.state === "confirmed" ? toast.success(status?.simulated ? `Simulated order ${r.qxoOrderId} · nothing sent to QXO` : `QXO confirmed order ${r.qxoOrderId}`) : toast.error(r.message ?? "Not sent"); }
    catch (e) { toast.error((e as Error).message); }
    setBusy(false); setConfirm(false); loadOrders();
  };
  const reviewAndSend = async () => { const id = await saveDraft(); if (id) await send(id); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">QXO ordering</h2>
        <Badge variant={status?.submitEnabled ? "default" : "outline"}>{status?.simulated ? "Simulated · nothing sent" : status?.submitEnabled ? `Live · ${status.environment === "uat" ? "test" : "production"}` : "Not connected · drafts only"}</Badge></div>
      {status?.simulated && <p className="border-2 border-dashed border-primary bg-primary/10 p-3 text-sm"><strong>SIMULATED QXO SANDBOX.</strong> Sample accounts and prices only. No order is sent to QXO.</p>}
      {status && !status.authReady && <p className="border-l-2 border-primary bg-primary/5 p-3 text-xs text-muted-foreground">{status.message} Until then you can build and save job carts as drafts; nothing is sent and no QXO prices are shown.</p>}

      <Card><CardHeader><CardTitle className="text-base">1 · Account and branch</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div><Label>QXO account</Label>{lists.accounts.length ? <select className="h-9 w-full rounded-md border border-input bg-background px-2" value={conn.account_id} onChange={(e) => setConn({ ...conn, account_id: e.target.value, account_name: lists.accounts.find((a) => a.id === e.target.value)?.name ?? "" })}><option value="">Pick…</option>{lists.accounts.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.name}</option>)}</select> : <Input maxLength={6} placeholder="Account #" value={conn.account_id} onChange={(e) => setConn({ ...conn, account_id: e.target.value })} />}</div>
        <div><Label>Account name</Label><Input value={conn.account_name} onChange={(e) => setConn({ ...conn, account_name: e.target.value })} /></div>
        <div><Label>Branch</Label>{lists.branches.length ? <select className="h-9 w-full rounded-md border border-input bg-background px-2" value={conn.branch_id} onChange={(e) => setConn({ ...conn, branch_id: e.target.value, branch_name: lists.branches.find((b) => b.id === e.target.value)?.name ?? "" })}><option value="">Pick…</option>{lists.branches.map((b) => <option key={b.id} value={b.id}>{b.id} · {b.name}</option>)}</select> : <Input maxLength={4} placeholder="Branch #" value={conn.branch_id} onChange={(e) => setConn({ ...conn, branch_id: e.target.value })} />}</div>
        <div><Label>QXO job number (optional)</Label><Input maxLength={7} value={conn.job_number} onChange={(e) => setConn({ ...conn, job_number: e.target.value })} /></div>
        <div className="flex items-end"><Button variant="outline" onClick={saveConn}>Save</Button></div>
      </CardContent></Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
        <Card><CardHeader><CardTitle className="text-base">2 · Find products</CardTitle></CardHeader><CardContent className="space-y-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}><Input placeholder="Search QXO catalog (e.g. shingles, drip edge)" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="submit"><Search />Search</Button></form>
          {searchMsg && <p className="text-xs text-muted-foreground">{searchMsg}</p>}
          {results.map((r) => <div key={r.itemNumber} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-sm"><div><p className="font-medium">{r.name || r.itemNumber}</p><p className="text-xs text-muted-foreground">Item {r.itemNumber}{r.unavailable ? " · not available on this account" : ""}</p></div>
            <div className="flex flex-wrap gap-1">{(Object.keys(r.prices).length ? Object.entries(r.prices) : (r.uoms.length ? r.uoms : ["EA"]).map((u) => [u, null] as const)).map(([u, p]) => <Button key={u} size="sm" variant="outline" disabled={r.unavailable} onClick={() => addLine({ sku: r.itemNumber, name: r.name, qty: 1, unit: u, price: p })}>{u}{p != null ? ` · $${p.toFixed(2)}` : ""} <Plus /></Button>)}</div></div>)}
          <div className="rounded-md border border-dashed border-border p-3"><p className="mb-2 text-xs text-muted-foreground">Know the QXO item number? Add it directly (price is confirmed by QXO when connected).</p>
            <div className="flex flex-wrap gap-2"><Input className="w-28" maxLength={6} placeholder="Item #" value={manual.sku} onChange={(e) => setManual({ ...manual, sku: e.target.value })} /><Input className="flex-1" placeholder="Description" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} /><Input className="w-20" maxLength={3} placeholder="UOM" value={manual.unit} onChange={(e) => setManual({ ...manual, unit: e.target.value.toUpperCase() })} />
              <Button variant="outline" disabled={!manual.sku || !manual.unit} onClick={() => { addLine({ sku: manual.sku, name: manual.name, qty: 1, unit: manual.unit, price: null }); setManual({ sku: "", name: "", unit: "EA" }); }}><Plus />Add</Button></div></div>
        </CardContent></Card>

        <Card><CardHeader><CardTitle className="text-base">3 · Job cart and review</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2"><div className="col-span-2"><Label>Job</Label><select className="h-9 w-full rounded-md border border-input bg-background px-2" value={job} onChange={(e) => setJob(e.target.value)}>{jobs.map((j) => <option key={j.id} value={j.id}>{j.id} · {j.customer}</option>)}</select></div>
            <div><Label>PO number</Label><Input maxLength={22} value={po} onChange={(e) => setPo(e.target.value)} /></div><div><Label>{method === "Pickup" ? "Pickup date" : "Delivery date"}</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div className="col-span-2 flex gap-2">{(["Delivery", "Pickup"] as const).map((m) => <Button key={m} size="sm" variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)}>{m}</Button>)}</div>
            {method === "Delivery" && <div className="col-span-2"><Label>Delivery address</Label><Input value={address} onChange={(e) => setAddress(e.target.value)} /></div>}
            <div className="col-span-2"><Label>Notes for QXO</Label><Input maxLength={234} value={notes} onChange={(e) => setNotes(e.target.value)} /></div></div>
          {cart.length === 0 ? <p className="text-muted-foreground">No items yet.</p> : cart.map((l, i) => <div key={`${l.sku}-${l.unit}`} className="flex items-center gap-2 border-b border-border py-1"><div className="flex-1"><p className="font-medium">{l.name || l.sku}</p><p className="text-xs text-muted-foreground">{l.sku} · {l.unit} · {l.price != null ? `$${l.price.toFixed(2)}` : "price from QXO"}</p></div>
            <Button size="icon" variant="ghost" onClick={() => setQty(i, -1)}><Minus /></Button><span className="w-8 text-center">{l.qty}</span><Button size="icon" variant="ghost" onClick={() => setQty(i, 1)}><Plus /></Button><Button size="icon" variant="ghost" onClick={() => setCart((c) => c.filter((_, n) => n !== i))}><Trash2 /></Button></div>)}
          <p className="text-right font-semibold">Estimated total: ${total.toFixed(2)}{unpriced ? " + unpriced items" : ""}</p>
          <label className="flex items-start gap-2 text-xs"><Checkbox checked={confirm} onCheckedChange={(v) => setConfirm(!!v)} disabled={!status?.submitEnabled} />{status?.simulated ? "I reviewed this test order and want to simulate it. Nothing will be sent to QXO." : `I reviewed this order and want QXO to place it on account ${conn.account_id || "—"}. QXO's confirmed price and total are final.`}</label>
          <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={saveDraft}><Save />Save draft</Button>
            <Button disabled={busy || !confirm || !status?.submitEnabled} onClick={reviewAndSend}><Send />{status?.simulated ? "Simulate QXO order" : "Send to QXO"}</Button></div>
          {!status?.submitEnabled && <p className="text-xs text-muted-foreground">Sending stays off until QXO is connected and verified.</p>}
        </CardContent></Card>
      </div>

      <Card><CardHeader><CardTitle className="text-base">QXO order history</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
        {orders.length === 0 ? <p className="text-muted-foreground">No QXO orders yet.</p> : orders.map((o) => <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2">
          <div><p className="font-medium">{o.po} · {o.job_rec_id}</p><p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString()} · {(o.items ?? []).length} items{o.qxo_order_id ? ` · QXO order ${o.qxo_order_id}` : ""}</p>{o.qxo_message && <p className="text-xs text-destructive">{o.qxo_message}</p>}</div>
          <div className="flex items-center gap-2"><Badge variant={o.qxo_state === "confirmed" ? "default" : o.qxo_state === "unknown" || o.qxo_state === "rejected" ? "destructive" : "outline"}>{status?.simulated && o.qxo_state === "confirmed" ? "Simulated · not sent" : stateLabel[o.qxo_state ?? "draft"] ?? o.qxo_state}</Badge>
            {(o.qxo_state === "draft" || o.qxo_state === "rejected" || !o.qxo_state) && <Button size="sm" variant="outline" disabled={busy || !status?.submitEnabled} onClick={() => window.confirm(`Send PO ${o.po} to QXO now?`) && send(o.id)}>Send</Button>}</div></div>)}
        <p className="text-xs text-muted-foreground">Only orders marked "Confirmed by QXO" carry a real QXO order number. Invoices appear here once QXO is connected.</p>
      </CardContent></Card>
    </div>
  );
}
