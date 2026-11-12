import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { qxoStatus } from "@/lib/qxo.functions";
import { bundlesForSquares } from "@/lib/material-takeoff";
import { Minus, Plus, ShoppingCart, Trash2, ArrowRight, ArrowLeft, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";
import { useCrm } from "@/components/app/CrmContext";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { products, usd, type Supplier } from "@/lib/demo-data";

export const Route = createFileRoute("/_authenticated/dashboard/materials")({
  validateSearch: (s: Record<string, unknown>): { job?: string | undefined; squares?: number | undefined } => ({
    ...(typeof s["job"] === "string" && s["job"] ? { job: s["job"] } : {}),
    ...(Number(s["squares"]) > 0 ? { squares: Number(s["squares"]) } : {}),
  }),
  head: () => ({ meta: [
    { title: "Material Ordering — StormBuddy Demo" },
    { name: "description", content: "Explore the StormBuddy sample supplier catalog and draft orders; no orders are sent." },
    { property: "og:title", content: "Material Ordering — StormBuddy Demo" },
    { property: "og:description", content: "Explore the StormBuddy sample supplier catalog and draft orders; no orders are sent." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Materials,
});
const suppliers: Supplier[] = ["SRS Distribution", "ABC Supply", "QXO"];

function Materials() {
  const { jobs } = useCrm();
  const { active, userId } = useCompany();
  const { job: ctxJob, squares } = Route.useSearch();
  const status$ = useServerFn(qxoStatus);
  const [qxo, setQxo] = useState<string>("Checking…");
  useEffect(() => { if (active?.companyId) status$({ data: { companyId: active.companyId } }).then((r) => setQxo(r.simulated ? "Simulated · nothing sent" : r.submitEnabled ? "Connected · sends only after confirmation" : "Not connected · draft only")).catch(() => setQxo("Status unavailable")); }, [active?.companyId]);
  const supplierState: Record<Supplier, string> = { QXO: qxo, "ABC Supply": "Not connected · draft only", "SRS Distribution": "Not connected · draft only" };
  const saveDraft = async () => {
    const { error } = await supabase.from("material_orders").insert({ company_id: active.companyId, job_rec_id: job, po: order.po, supplier, delivery_date: order.date || null, delivery_time: order.time, method: order.method, address: order.address, notes: order.notes, items: lines.map(({ p, q }) => ({ sku: p.sku, name: p.name, brand: p.brand, spec: p.category, qty: q, unit: p.unit, price: p.price })), created_by: userId });
    if (error) { toast.error("Your role can't save material orders"); return; }
    toast.success("Order draft saved to the job", { description: `Not sent to ${supplier}. Assigned crews can now see this list in their portal (no prices).` }); setSaved(true);
  };
  const [step, setStep] = useState(1);
  const [order, setOrder] = useState({ po: "PO-DEMO-1026", reference: "", pitch: "4/12", date: "2026-10-29", time: "AM", method: "Delivery", address: "", notes: "" });
  const [saved, setSaved] = useState(false);
  const [supplier, setSupplier] = useState<Supplier>("ABC Supply");
  const [job, setJob] = useState(ctxJob ?? jobs[1]?.id ?? "");
  const ctx = ctxJob ? jobs.find((j) => j.id === ctxJob) : undefined;
  useEffect(() => { if (ctx) setOrder((p) => p.address ? p : { ...p, address: ctx.address, reference: p.reference || ctx.customer }); }, [ctx?.id]);
  const bundleItem = products.find((p) => p.unit === "bundle");
  const takeoff = squares ? bundlesForSquares(squares) : 0;
  const [cart, setCart] = useState<Record<string, number>>({});
  const add = (sku: string, d: number) => setCart((c) => { const n = Math.max(0, (c[sku] ?? 0) + d); const x = { ...c, [sku]: n }; if (!n) delete x[sku]; return x; });
  const lines = Object.entries(cart).map(([sku, q]) => ({ p: products.find((p) => p.sku === sku), q })).filter((l): l is { p: (typeof products)[number]; q: number } => !!l.p);
  const total = lines.reduce((s, l) => s + l.p.price * l.q, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Create new material order</h2><p className="text-sm text-muted-foreground">Step {step} of 2</p></div>
      {ctxJob && <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm">{ctx ? <>Ordering for job <b>{ctx.id}</b> · {ctx.customer} · {ctx.address}. Review every field before saving.</> : <>Job {ctxJob} wasn't found or you can't access it. Pick a job below.</>} <Link to="/dashboard/jobs" className="text-primary underline">Jobs</Link></p>}
      <p className="border-l-2 border-primary bg-primary/5 p-3 text-xs text-muted-foreground">Demo order only. Supplier ordering is subject to integration and permissions; no order is sent.</p>
      {step === 1 ? <form className="space-y-5" onSubmit={e => {e.preventDefault();setStep(2);setSaved(false);}}>
        <div className="flex flex-wrap gap-2">{suppliers.map(s => <Button key={s} type="button" variant={supplier===s?"default":"outline"} onClick={()=>setSupplier(s)} className="h-auto flex-col items-start py-1.5"><span>{s}</span><span className="text-[10px] font-normal opacity-80">{supplierState[s]}</span></Button>)}</div>
        {supplier === "QXO" && <p className="text-xs text-muted-foreground">Live QXO pricing and sending happen on the <Link to="/dashboard/qxo" search={{ job: job || undefined }} className="text-primary underline">QXO ordering page</Link>; drafts saved here are not sent.</p>}
        <div className="grid gap-6 md:grid-cols-2"><section className="space-y-4"><h3 className="border-b border-border pb-2 font-semibold">Order details</h3><div className="grid gap-3 sm:grid-cols-2">{[{key:"po",label:"P.O. number"},{key:"reference",label:"PO reference"},{key:"pitch",label:"Roof pitch"},{key:"date",label:"Expected delivery date"}].map(f => <div key={f.key}><Label htmlFor={`order-${f.key}`}>{f.label}</Label><Input id={`order-${f.key}`} type={f.key==="date"?"date":"text"} required={f.key==="po"||f.key==="date"} value={order[f.key as "po"|"reference"|"pitch"|"date"]} onChange={e=>setOrder(p=>({...p,[f.key]:e.target.value}))} /></div>)}</div><Label htmlFor="order-job">Job</Label><select id="order-job" className="h-9 w-full rounded-md border border-input bg-background px-3" value={job} onChange={e=>setJob(e.target.value)}>{jobs.map(j=><option key={j.id} value={j.id}>{j.id} · {j.customer}</option>)}</select><div><p className="mb-2 text-sm font-medium">Expected delivery time</p><div className="flex gap-2">{["AM","PM","Anytime"].map(t=><Button type="button" key={t} variant={order.time===t?"default":"outline"} size="sm" onClick={()=>setOrder(p=>({...p,time:t}))}>{t}</Button>)}</div></div><div className="flex gap-2">{["Delivery","Pickup"].map(t=><Button type="button" key={t} variant={order.method===t?"default":"outline"} onClick={()=>setOrder(p=>({...p,method:t}))}>{t}</Button>)}</div></section><section className="space-y-4"><h3 className="border-b border-border pb-2 font-semibold">Address details</h3><div><Label htmlFor="order-address">Ship-to address</Label><AddressAutocomplete id="order-address" value={order.address} required={order.method==="Delivery"} onChange={address=>setOrder(p=>({...p,address}))} onPick={()=>{}} placeholder="Street, city and ZIP" /></div><div className="flex h-40 flex-col items-center justify-center gap-3 rounded-lg border border-border bg-muted/50 text-sm text-muted-foreground"><MapPin className="h-7 w-7" /><span className="px-5 text-center">{order.address||"No delivery address selected"}</span></div><div><Label htmlFor="order-notes">Order notes</Label><Input id="order-notes" value={order.notes} onChange={e=>setOrder(p=>({...p,notes:e.target.value}))} /></div></section></div><div className="flex justify-end border-t border-border pt-4"><Button type="submit">Next · add materials <ArrowRight /></Button></div>
      </form> : <>
      <Button variant="outline" onClick={()=>setStep(1)}><ArrowLeft />Order details</Button>
      <div className="flex flex-wrap items-center gap-3">
        <Select value={supplier} onValueChange={(v) => setSupplier(v as Supplier)}><SelectTrigger className="w-52"><SelectValue /></SelectTrigger><SelectContent>{suppliers.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
        <Select value={job} onValueChange={setJob}><SelectTrigger className="w-64"><SelectValue /></SelectTrigger><SelectContent>{jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.id} · {j.customer}</SelectItem>)}</SelectContent></Select>
        <Badge variant="demo">Sample catalog & prices · no live checkout</Badge>
      </div>
      {takeoff > 0 && bundleItem && <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-primary/50 p-3 text-sm"><span>Saved roof measurement: <b>{squares!.toFixed(1)} squares</b> (with waste) → {takeoff} shingle bundles at 3 per square. Nothing is added until you choose.</span><Button size="sm" variant="outline" onClick={() => setCart((c) => ({ ...c, [bundleItem.sku]: takeoff }))}>Add {takeoff} × {bundleItem.name}</Button></div>}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((p) => (
            <Card key={p.sku} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col p-4">
                <Badge variant="secondary" className="w-fit">{p.category}</Badge>
                <p className="mt-2 font-semibold">{p.name}</p>
                <p className="text-xs text-muted-foreground">{p.brand} · {p.sku}</p>
                <p className="mt-auto pt-3 font-display text-xl font-bold text-ink">{usd(p.price)}<span className="text-xs font-normal text-muted-foreground"> / {p.unit}</span></p>
                <div className="mt-2 flex items-center gap-2">
                  <Button size="icon" variant="outline" onClick={() => add(p.sku, -1)} aria-label="Less"><Minus /></Button>
                  <span className="w-8 text-center">{cart[p.sku] ?? 0}</span>
                  <Button size="icon" variant="outline" onClick={() => add(p.sku, 1)} aria-label="More"><Plus /></Button>
                  <Button size="sm" className="ml-auto" onClick={() => add(p.sku, p.unit === "bundle" ? 3 : 1)}>Add</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader><CardTitle className="flex items-center gap-2"><ShoppingCart className="h-5 w-5" />Order draft</CardTitle><p className="text-xs text-muted-foreground">{supplier} → {job}</p></CardHeader>
          <CardContent className="space-y-2">
            {!lines.length && <p className="text-sm text-muted-foreground">Cart is empty.</p>}
            {lines.map(({ p, q }) => (
              <div key={p.sku} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{q} × {p.name}</span>
                <span className="flex items-center gap-1">{usd(p.price * q)}<button onClick={() => add(p.sku, -q)} aria-label="Remove"><Trash2 className="h-3.5 w-3.5 text-muted-foreground" /></button></span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold"><span>Est. subtotal</span><span>{usd(total)}</span></div>
            <Button variant="hero" className="w-full" disabled={!lines.length} onClick={saveDraft}>Save order draft</Button>
            <p className="text-xs text-muted-foreground">Prices are fictional. Supplier capabilities depend on actual integrations, accounts and permissions.</p>
          </CardContent>
        </Card>
      </div>
      {saved && <p role="status" className="rounded-lg border border-success/30 bg-success/10 p-4 text-sm text-success">Draft {order.po} saved for {jobs.find(j=>j.id===job)?.customer}. {order.method} · {order.date} · {order.time}. Nothing was sent to {supplier}.</p>}
      </>}
    </div>
  );
}
