import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, ExternalLink, FileText, Loader2, Minus, Package, Plus, Save, Search, Send, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AddressAutocomplete } from "@/components/app/AddressAutocomplete";
import { SupplierSettings, type SupplierStatusRow } from "@/components/app/SupplierSettings";
import { useCrm } from "@/components/app/CrmContext";
import { useCompany } from "@/lib/company";
import { bundlesForSquares } from "@/lib/material-takeoff";
import { qxoSubmit } from "@/lib/qxo.functions";
import { abcOrderRefresh, abcSubmit } from "@/lib/abc.functions";
import { ABC_DELIVERY_SERVICES, type AbcDeliveryService } from "@/lib/abc";
import { materialOrderList, materialOrderSave, supplierSearch, supplierStatus, supplierSubmitUnavailable } from "@/lib/supplier.functions";
import { isSupplier, knownPriceTotal, orderStateLabel, SUPPLIERS, type MaterialLine, type SupplierName } from "@/lib/supplier";
import { WarrantyCheck } from "@/components/app/WarrantyCheck";

export const Route = createFileRoute("/_authenticated/dashboard/materials")({
  validateSearch: (search: Record<string, unknown>): { job?: string | undefined; squares?: number | undefined; supplier?: SupplierName | undefined; draft?: string | undefined; supplierConnection?: string | undefined } => ({
    ...(typeof search["job"] === "string" && search["job"] ? { job: search["job"] } : {}),
    ...(Number(search["squares"]) > 0 ? { squares: Number(search["squares"]) } : {}),
    ...(typeof search["supplier"] === "string" && isSupplier(search["supplier"]) ? { supplier: search["supplier"] } : {}),
    ...(typeof search["draft"] === "string" ? { draft: search["draft"] } : {}),
    ...(typeof search["supplierConnection"] === "string" ? { supplierConnection: search["supplierConnection"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "Material Order · StormBuddy CRM" },
    { name: "description", content: "Create company-scoped job material orders with verified supplier accounts, branches, catalog pricing, saved drafts and explicit submission." },
    { property: "og:title", content: "Material Order · StormBuddy CRM" },
    { property: "og:description", content: "Real job drafts and verified supplier ordering without sample products or automatic submissions." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Materials,
});

type OrderRow = {
  id: string; po: string; reference: string; job_rec_id: string; supplier: SupplierName; status: string; delivery_date: string | null; delivery_time: string;
  method: "Delivery" | "Pickup"; address: string; notes: string; items: MaterialLine[]; created_at: string; updated_at: string;
  qxo_state: string | null; qxo_order_id: string | null; qxo_message: string | null; qxo_environment: string | null; qxo_account_id: string | null; qxo_submitted_at: string | null;
  supplier_environment: string | null; supplier_account_id: string | null; supplier_state: string | null; supplier_order_id: string | null;
  supplier_receipt: { orderId?: string; confirmationNumber?: string; orderNumber?: string; status?: string } | null; supplier_message: string | null; supplier_submitted_at: string | null;
  supplier_delivery_service: AbcDeliveryService | null; supplier_contact_name: string; supplier_contact_email: string; supplier_contact_phone: string;
};
type CatalogItem = Awaited<ReturnType<typeof supplierSearch>>["items"][number];
const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

// Shortcut to the established legacy ordering workflow. Plain anchor, new tab:
// no job, session, supplier credential or order payload is passed.
const LEGACY_ORDERING_URL = "https://app.stormbuddy.co/admin/material-order/store";

function Materials() {
  const { jobs } = useCrm();
  const { active } = useCompany();
  const companyId = active.companyId;
  const search = Route.useSearch();
  const status$ = useServerFn(supplierStatus);
  const search$ = useServerFn(supplierSearch);
  const save$ = useServerFn(materialOrderSave);
  const list$ = useServerFn(materialOrderList);
  const qxoSubmit$ = useServerFn(qxoSubmit);
  const abcSubmit$ = useServerFn(abcSubmit);
  const abcRefresh$ = useServerFn(abcOrderRefresh);
  const otherSubmit$ = useServerFn(supplierSubmitUnavailable);
  const [statusRows, setStatusRows] = useState<SupplierStatusRow[]>([]);
  const [supplier, setSupplier] = useState<SupplierName>(search.supplier ?? "QXO");
  const [step, setStep] = useState(1);
  const [job, setJob] = useState(search.job ?? "");
  const [order, setOrder] = useState({ po: "", reference: "", date: "", time: "AM" as "AM" | "PM" | "Anytime", method: "Delivery" as "Delivery" | "Pickup", address: "", notes: "", deliveryService: "" as AbcDeliveryService | "", contactName: "", contactEmail: "", contactPhone: "" });
  const [orderId, setOrderId] = useState<string | undefined>(search.draft);
  const [cart, setCart] = useState<MaterialLine[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [catalogMessage, setCatalogMessage] = useState<string | null>(null);
  const [manual, setManual] = useState({ sku: "", name: "", qty: 1, unit: "EA" });
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState("");
  const openedDraft = useRef(false);
  const status = statusRows.find((row) => row.supplier === supplier);
  const selectedJob = jobs.find((j) => j.id === job);
  const totals = knownPriceTotal(cart);
  const takeoff = search.squares ? bundlesForSquares(search.squares) : 0;

  const refreshStatus = useCallback(async () => {
    const result = await status$({ data: { companyId } });
    setStatusRows(result.rows);
  }, [companyId, status$]);
  const refreshOrders = useCallback(async () => {
    const result = await list$({ data: { companyId } });
    setOrders(result.orders as unknown as OrderRow[]);
  }, [companyId, list$]);
  useEffect(() => { void Promise.all([refreshStatus(), refreshOrders()]).catch((error) => toast.error(error instanceof Error ? error.message : "Material ordering could not be loaded")); }, [refreshStatus, refreshOrders]);
  useEffect(() => { if (search.supplier) setSupplier(search.supplier); }, [search.supplier]);
  useEffect(() => {
    if (!search.job || !jobs.some((j) => j.id === search.job)) return;
    setJob(search.job);
    const selected = jobs.find((j) => j.id === search.job)!;
    setOrder((current) => ({ ...current, address: current.address || selected.address, reference: current.reference || selected.customer }));
  }, [jobs, search.job]);
  useEffect(() => {
    if (search.supplierConnection) toast.message(search.supplierConnection === "connected" ? "Supplier sign-in saved. Load verified accounts to finish setup." : `Supplier connection: ${search.supplierConnection.replaceAll("_", " ")}`);
  }, [search.supplierConnection]);

  const openOrder = useCallback((row: OrderRow) => {
    setOrderId(row.id); setSupplier(row.supplier); setJob(row.job_rec_id); setCart(Array.isArray(row.items) ? row.items : []);
    setOrder({ po: row.po, reference: row.reference ?? "", date: row.delivery_date ?? "", time: row.delivery_time as typeof order.time, method: row.method, address: row.address, notes: row.notes, deliveryService: row.supplier_delivery_service ?? "", contactName: row.supplier_contact_name ?? "", contactEmail: row.supplier_contact_email ?? "", contactPhone: row.supplier_contact_phone ?? "" });
    setStep(2); setConfirm(false); setResults([]); setCatalogMessage(null); window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  useEffect(() => {
    if (openedDraft.current || !search.draft || !orders.length) return;
    const row = orders.find((o) => o.id === search.draft);
    if (row) { openedDraft.current = true; openOrder(row); }
  }, [orders, search.draft, openOrder]);

  const chooseJob = (id: string) => {
    setJob(id);
    const selected = jobs.find((j) => j.id === id);
    if (selected) setOrder((current) => ({ ...current, address: selected.address, reference: selected.customer }));
  };
  const addLine = (line: MaterialLine) => setCart((current) => {
    const index = current.findIndex((item) => item.sku === line.sku && item.unit === line.unit);
    if (index < 0) return [...current, line];
    return current.map((item, i) => i === index ? { ...item, qty: item.qty + line.qty } : item);
  });
  const changeQty = (index: number, amount: number) => setCart((current) => current.map((line, i) => i === index ? { ...line, qty: Math.max(1, line.qty + amount) } : line));
  const runSearch = async () => {
    if (query.trim().length < 2) return;
    setBusy("search");
    try { const result = await search$({ data: { companyId, supplier, q: query } }); setResults(result.items); setCatalogMessage(result.message); }
    catch (error) { setResults([]); setCatalogMessage(error instanceof Error ? error.message : "Catalog search failed"); }
    finally { setBusy(""); }
  };
  const saveDraft = async (): Promise<string | null> => {
    if (!job || !order.po || !order.date || !cart.length || (order.method === "Delivery" && !order.address)) { toast.error("Choose a job, enter PO and date, add materials, and complete the ship-to address"); return null; }
    setBusy("save");
    try {
      const result = await save$({ data: { companyId, orderId, jobId: job, supplier, po: order.po, reference: order.reference, deliveryDate: order.date, deliveryTime: order.time, method: order.method, address: order.address, notes: order.notes, items: cart,
        supplierDeliveryService: supplier === "ABC Supply" ? order.deliveryService || null : null, supplierContactName: order.contactName, supplierContactEmail: order.contactEmail, supplierContactPhone: order.contactPhone } });
      setOrderId(result.id); await refreshOrders(); toast.success(result.message); return result.id;
    } catch (error) { toast.error(error instanceof Error ? error.message : "Draft could not be saved"); return null; }
    finally { setBusy(""); }
  };
  const send = async () => {
    if (!status?.submitEnabled || !confirm) return;
    const id = await saveDraft();
    if (!id) return;
    setBusy("submit");
    try {
      const result = supplier === "QXO"
        ? await qxoSubmit$({ data: { companyId, orderId: id, confirmed: true } })
        : supplier === "ABC Supply"
          ? await abcSubmit$({ data: { companyId, orderId: id, confirmed: true } })
          : await otherSubmit$({ data: { companyId, supplier, orderId: id, confirmed: true } });
      const receipt = "qxoOrderId" in result ? result.qxoOrderId : "supplierOrderId" in result ? result.supplierOrderId : null;
      if (result.state === "confirmed") toast.success(status.simulated ? "Training order simulated; no supplier was contacted" : `${supplier} confirmed the order`, { description: receipt ? `Receipt ${receipt}` : undefined });
      else toast.error(result.message ?? "The supplier did not confirm this order");
      setConfirm(false); await Promise.all([refreshOrders(), refreshStatus()]);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Order was not submitted"); }
    finally { setBusy(""); }
  };
  const startNew = () => { setOrderId(undefined); setCart([]); setOrder({ po: "", reference: "", date: "", time: "AM", method: "Delivery", address: "", notes: "", deliveryService: "", contactName: "", contactEmail: "", contactPhone: "" }); setJob(search.job ?? ""); setStep(1); setConfirm(false); setResults([]); };

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Material Order</h2><p className="text-sm text-muted-foreground">Real job drafts, verified supplier setup and explicit submission.</p></div><div className="flex items-center gap-2"><Badge variant="outline">Step {step} of 2</Badge><Button asChild size="sm" variant="outline"><a href={LEGACY_ORDERING_URL} target="_blank" rel="noopener noreferrer">Open Material Ordering<ExternalLink className="h-3.5 w-3.5" /></a></Button><Button type="button" size="sm" variant="outline" onClick={startNew}><Plus />New order</Button></div></div>
    {status?.simulated && <p className="rounded-md border-2 border-dashed border-primary bg-primary/10 p-3 text-sm"><strong>ISOLATED TRAINING WORKSPACE.</strong> QXO products, prices and submissions are fictional simulations. No supplier is contacted.</p>}
    <div className="flex flex-wrap gap-2">{SUPPLIERS.map((name) => { const row = statusRows.find((s) => s.supplier === name); return <Button key={name} type="button" variant={supplier === name ? "default" : "outline"} className="h-auto flex-col items-start py-2" onClick={() => { setSupplier(name); setResults([]); setCatalogMessage(null); setConfirm(false); }}><span>{name}</span><span className="text-[10px] font-normal opacity-80">{row?.simulated ? "Training simulation" : row?.verified && row.authReady ? `Verified · ${row.environmentLabel}` : "Setup required · drafts available"}</span></Button>; })}</div>
    {status && <SupplierSettings companyId={companyId} row={status} onRefresh={refreshStatus} />}

    {step === 1 ? <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); setStep(2); setConfirm(false); }}>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-border bg-card p-4"><h3 className="border-b border-border pb-2 font-semibold">Order details</h3>
          <div><Label htmlFor="order-job">Job</Label><select id="order-job" required className="h-9 w-full rounded-md border border-input bg-background px-3" value={job} onChange={(e) => chooseJob(e.target.value)}><option value="">Select a job…</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.id} · {j.customer}</option>)}</select>{search.job && !selectedJob && <p className="mt-1 text-xs text-destructive">That job was not found or is not accessible. Choose another job.</p>}</div>
          <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="order-po">P.O. number</Label><Input id="order-po" maxLength={supplier === "ABC Supply" ? 16 : 40} required value={order.po} onChange={(e) => setOrder({ ...order, po: e.target.value })} /></div><div><Label htmlFor="order-reference">PO reference</Label><Input id="order-reference" maxLength={120} value={order.reference} onChange={(e) => setOrder({ ...order, reference: e.target.value })} /></div><div><Label htmlFor="order-date">{order.method === "Pickup" ? "Pickup date" : "Expected delivery date"}</Label><Input id="order-date" type="date" required value={order.date} onChange={(e) => setOrder({ ...order, date: e.target.value })} /></div><div><Label>Expected time</Label><div className="flex gap-1">{(["AM", "PM", "Anytime"] as const).map((time) => <Button type="button" key={time} size="sm" variant={order.time === time ? "default" : "outline"} onClick={() => setOrder({ ...order, time })}>{time}</Button>)}</div></div></div>
          <div className="flex gap-2">{(["Delivery", "Pickup"] as const).map((method) => <Button type="button" key={method} variant={order.method === method ? "default" : "outline"} onClick={() => setOrder({ ...order, method, deliveryService: "" })}>{method}</Button>)}</div>
          {supplier === "ABC Supply" && <div><Label htmlFor="abc-delivery-service">ABC delivery service</Label><select id="abc-delivery-service" required className="h-9 w-full rounded-md border border-input bg-background px-2" value={order.deliveryService} onChange={(e) => setOrder({ ...order, deliveryService: e.target.value as AbcDeliveryService })}><option value="">Choose the branch-approved service…</option>{(Object.entries(ABC_DELIVERY_SERVICES) as Array<[AbcDeliveryService, string]>).filter(([code]) => order.method === "Pickup" ? ["CPU", "EXP"].includes(code) : !["CPU", "EXP"].includes(code)).map(([code, label]) => <option key={code} value={code}>{code} · {label}</option>)}</select><p className="mt-1 text-xs text-muted-foreground">ABC branches support different services; confirm the choice with the branch.</p></div>}
        </section>
        <section className="space-y-4 rounded-xl border border-border bg-card p-4"><h3 className="border-b border-border pb-2 font-semibold">Ship-to & instructions</h3>
          <div><Label htmlFor="order-address">Ship-to address</Label><AddressAutocomplete id="order-address" value={order.address} required={order.method === "Delivery" || supplier === "ABC Supply"} onChange={(address) => setOrder({ ...order, address })} onPick={() => {}} placeholder="Street, city, state and ZIP" /><p className="mt-1 text-xs text-muted-foreground">For supplier delivery, include street, city, two-letter state and ZIP.</p></div>
          <div><Label htmlFor="order-notes">Order notes</Label><Input id="order-notes" maxLength={1000} value={order.notes} onChange={(e) => setOrder({ ...order, notes: e.target.value })} /></div>
          {supplier === "ABC Supply" && <div className="grid gap-3 rounded-md border border-border p-3"><p className="text-xs font-medium">ABC delivery contact</p><div><Label htmlFor="abc-contact-name">Name</Label><Input id="abc-contact-name" required maxLength={120} value={order.contactName} onChange={(e) => setOrder({ ...order, contactName: e.target.value })} /></div><div><Label htmlFor="abc-contact-email">Email</Label><Input id="abc-contact-email" required type="email" maxLength={200} value={order.contactEmail} onChange={(e) => setOrder({ ...order, contactEmail: e.target.value })} /></div><div><Label htmlFor="abc-contact-phone">Phone</Label><Input id="abc-contact-phone" required type="tel" maxLength={40} value={order.contactPhone} onChange={(e) => setOrder({ ...order, contactPhone: e.target.value })} /></div></div>}
          {status?.verified && <div className="rounded-md bg-muted/50 p-3 text-xs"><p>Supplier account: <b>{status.accountId} · {status.accountName}</b></p><p>Branch: <b>{status.branchId} · {status.branchName}</b></p><p>Environment: <b>{status.environmentLabel}</b></p></div>}
        </section>
      </div>
      <div className="flex justify-end border-t border-border pt-4"><Button type="submit">Next · add materials <ArrowRight /></Button></div>
    </form> : <>
      <div className="flex flex-wrap items-center justify-between gap-2"><Button type="button" variant="outline" onClick={() => setStep(1)}><ArrowLeft />Order details</Button><p className="text-sm text-muted-foreground">{supplier} · {selectedJob ? `${selectedJob.id} · ${selectedJob.customer}` : "Select a job in Order details"}</p></div>
      {takeoff > 0 && <p className="rounded-lg border border-dashed border-primary/50 p-3 text-sm">Saved roof measurement: <b>{search.squares!.toFixed(1)} squares</b> with waste → <b>{takeoff} bundles</b> at 3 per square. Search the supplier catalog and review the quantity before adding; no product is assumed.</p>}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-4">
          <Card className="min-w-0"><CardHeader><CardTitle className="text-base">Supplier catalog & account pricing</CardTitle></CardHeader><CardContent className="space-y-3">
            <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void runSearch(); }}><Input className="min-w-0" aria-label="Search supplier catalog" placeholder={status?.verified ? "Search real supplier products" : "Connect a supplier to search its catalog"} value={query} onChange={(e) => setQuery(e.target.value)} /><Button type="submit" disabled={busy === "search" || query.trim().length < 2}>{busy === "search" ? <Loader2 className="animate-spin" /> : <Search />}Search</Button></form>
            {catalogMessage && <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">{catalogMessage}</p>}
            {!results.length && !catalogMessage && <p className="text-sm text-muted-foreground">No products loaded. StormBuddy does not substitute a sample catalog on the production workflow.</p>}
            {results.map((item) => <div key={item.itemNumber} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-sm"><div><p className="font-medium">{item.name || item.itemNumber}</p><p className="text-xs text-muted-foreground">Item {item.itemNumber}{item.unavailable ? " · unavailable on this account" : ""}{item.requiresDimensions ? " · length selection required before ordering" : ""}</p></div><div className="flex flex-wrap gap-1">{(Object.keys(item.prices).length ? Object.entries(item.prices) : (item.uoms.length ? item.uoms : ["EA"]).map((uom) => [uom, null] as const)).map(([uom, price]) => <Button type="button" key={uom} size="sm" variant="outline" disabled={item.unavailable || item.requiresDimensions} title={item.requiresDimensions ? "Dimensional-item length selection is not available yet" : undefined} onClick={() => addLine({ sku: item.itemNumber, name: item.name, qty: 1, unit: uom, price })}>{uom}{price != null ? ` · ${money(price)}` : " · unpriced"}<Plus /></Button>)}</div></div>)}
          </CardContent></Card>
          <Card className="min-w-0"><CardHeader><CardTitle className="text-base">Manual draft line</CardTitle></CardHeader><CardContent><p className="mb-3 text-xs text-muted-foreground">For a disconnected supplier, save your actual item number and UOM without a price. This does not claim availability or supplier verification.</p><div className="grid gap-2 sm:grid-cols-[140px_1fr_90px_90px_auto]"><Input aria-label="Supplier item number" placeholder="Item #" value={manual.sku} onChange={(e) => setManual({ ...manual, sku: e.target.value })} /><Input aria-label="Material description" placeholder="Description" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} /><Input aria-label="Quantity" type="number" min={1} step={1} value={manual.qty} onChange={(e) => setManual({ ...manual, qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} /><Input aria-label="Unit of measure" placeholder="UOM" value={manual.unit} onChange={(e) => setManual({ ...manual, unit: e.target.value.toUpperCase() })} /><Button type="button" variant="outline" disabled={!manual.sku.trim() || !manual.unit.trim()} onClick={() => { addLine({ sku: manual.sku.trim(), name: manual.name.trim(), qty: manual.qty, unit: manual.unit.trim(), price: null }); setManual({ sku: "", name: "", qty: 1, unit: "EA" }); }}><Plus />Add</Button></div></CardContent></Card>
        </div>
        <Card className="h-fit min-w-0 lg:sticky lg:top-20"><CardHeader><CardTitle className="flex items-center gap-2"><ShoppingCart className="h-5 w-5" />Order draft</CardTitle><p className="text-xs text-muted-foreground">{supplier} · {job || "no job"} · {order.po || "no PO"}</p></CardHeader><CardContent className="space-y-3 text-sm">
          {!cart.length ? <p className="text-muted-foreground">No materials added.</p> : cart.map((line, index) => <div key={`${line.sku}-${line.unit}`} className="flex items-center gap-2 border-b border-border py-2"><div className="min-w-0 flex-1"><p className="truncate font-medium">{line.name || line.sku}</p><p className="text-xs text-muted-foreground">{line.sku} · {line.unit} · {line.price == null ? "unpriced" : money(line.price)}</p></div><Button type="button" size="icon" variant="ghost" aria-label={`Decrease ${line.sku}`} onClick={() => changeQty(index, -1)}><Minus /></Button><span className="w-8 text-center">{line.qty}</span><Button type="button" size="icon" variant="ghost" aria-label={`Increase ${line.sku}`} onClick={() => changeQty(index, 1)}><Plus /></Button><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${line.sku}`} onClick={() => setCart((current) => current.filter((_, i) => i !== index))}><Trash2 /></Button></div>)}
          <div className="border-t border-border pt-2 text-right"><p className="font-semibold">Known-price subtotal: {money(totals.total)}</p>{totals.unpriced > 0 && <p className="text-xs text-muted-foreground">{totals.unpriced} unpriced line(s) excluded</p>}</div>
          <div className="rounded-md border border-border bg-muted/30 p-3 text-xs"><p className="font-medium">Review before submission</p><p className="mt-1 text-muted-foreground">{order.method} · {order.date} · {order.time}<br />{order.address || (order.method === "Pickup" ? `Branch ${status?.branchId || "not selected"}` : "No ship-to address")}<br />{status ? `${status.environmentLabel} · account ${status.accountId || "not selected"} · branch ${status.branchId || "not selected"}` : "Checking supplier"}{supplier === "ABC Supply" && order.deliveryService ? ` · ${order.deliveryService}` : ""}</p></div>
          <label className="flex items-start gap-2 text-xs"><Checkbox checked={confirm} disabled={!status?.submitEnabled} onCheckedChange={(value) => setConfirm(!!value)} />{status?.simulated ? "I reviewed this training order and want to simulate it. Nothing will be sent." : `I reviewed this order and authorize submission to ${supplier} ${status?.environmentLabel ?? "supplier"}. Production is not involved unless Production is explicitly selected and confirmed.`}</label>
          <div className="grid gap-2"><Button type="button" variant="outline" disabled={!!busy || !cart.length} onClick={() => void saveDraft()}>{busy === "save" ? <Loader2 className="animate-spin" /> : <Save />}Save draft</Button><Button type="button" disabled={!!busy || !confirm || !status?.submitEnabled} onClick={() => void send()}>{busy === "submit" ? <Loader2 className="animate-spin" /> : status?.simulated ? <Package /> : <Send />}{status?.simulated ? "Simulate training order" : `Submit to ${supplier}`}</Button></div>
          {!status?.submitEnabled && <p className="text-xs text-muted-foreground">Submission is off. Saving a draft never contacts the supplier.</p>}
        </CardContent></Card>
      </div>
      <WarrantyCheck jobId={job} orderId={orderId ?? null} cart={cart} />
    </>}

    <details className="rounded-xl border border-border bg-card p-4"><summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4" />Saved drafts, submissions & receipts <Badge variant="outline">{orders.length}</Badge></summary><div className="mt-4 space-y-2 text-sm">
      {!orders.length ? <p className="text-muted-foreground">No material orders saved for this company.</p> : orders.map((row) => { const state = row.supplier === "QXO" ? row.qxo_state : row.supplier_state; const receipt = row.supplier === "QXO" ? row.qxo_order_id : row.supplier_order_id ?? row.supplier_receipt?.orderId; const message = row.supplier === "QXO" ? row.qxo_message : row.supplier_message; const editable = !state || state === "draft" || state === "rejected"; return <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 last:border-0"><div className="min-w-0"><p className="font-medium">{row.po} · {row.job_rec_id} · {row.supplier}</p><p className="text-xs text-muted-foreground">{Array.isArray(row.items) ? row.items.length : 0} lines · {row.method}{row.delivery_date ? ` · ${row.delivery_date}` : ""} · saved {new Date(row.updated_at ?? row.created_at).toLocaleString()}</p>{receipt && <p className="text-xs">Supplier receipt: <b>{receipt}</b></p>}{message && <p className="text-xs text-destructive">{message}</p>}</div><div className="flex items-center gap-2"><Badge variant={state === "confirmed" && receipt ? "default" : state === "unknown" || state === "rejected" ? "destructive" : "outline"}>{status?.simulated && state === "confirmed" ? "Simulated · not sent" : orderStateLabel(state, receipt)}</Badge>{row.supplier === "ABC Supply" && state === "confirmed" && receipt && <Button type="button" size="sm" variant="outline" disabled={busy === `refresh-${row.id}`} onClick={async () => { setBusy(`refresh-${row.id}`); try { const result = await abcRefresh$({ data: { companyId, orderId: row.id } }); result.ok ? toast.success(result.message) : toast.error(result.message); await refreshOrders(); } catch (error) { toast.error(error instanceof Error ? error.message : "ABC status could not be loaded"); } finally { setBusy(""); } }}>Check ABC status</Button>}{editable && <Button type="button" size="sm" variant="outline" onClick={() => openOrder(row)}>Open draft</Button>}</div></div>; })}
      <p className="text-xs text-muted-foreground">Only a supplier-returned receipt is shown as confirmed. Ambiguous submissions are never retried automatically.</p>
    </div></details>
    <p className="text-xs text-muted-foreground"><Link to="/dashboard/purchasing" className="text-primary underline">Purchasing overview</Link> · Drafts remain reviewable here and on the linked job.</p>
  </div>;
}
