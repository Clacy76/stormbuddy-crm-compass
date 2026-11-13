import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { demoPageMeta } from "@/lib/page-meta";
import { money } from "@/lib/finance-data";
import { poSeed, purchasingSummary, type PurchaseOrder } from "@/lib/phase2";
import { Kpi, PageHead, Panel, Restricted } from "@/components/app/P2";
import { useCompanyRecord, recordAccess } from "@/lib/company-records";
import { useDashRole } from "@/lib/dash-role";

export const Route = createFileRoute("/_authenticated/dashboard/purchasing")({
  head: () => demoPageMeta("Purchasing", "Material spend by job and supplier, with orders that run over estimate."),
  component: Purchasing,
});

function Purchasing() {
  const role = useDashRole();
  if (!recordAccess("purchasing", role).read) return <Restricted what="purchasing" />;
  return <PurchasingInner />;
}

function PurchasingInner() {
  const [orders] = useCompanyRecord<PurchaseOrder[]>("purchasing", poSeed, []);
  const [open, setOpen] = useState<PurchaseOrder | null>(null);
  const s = purchasingSummary(orders);
  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Purchasing" sub="Material orders from QXO, SRS, ABC Supply and other suppliers. Click an order to open its purchase-order document. Live supplier pricing isn't connected yet." />
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Ordered" value={money(s.total)} />
        <Kpi label="Over estimate" value={String(s.overEstimate.length)} note="orders" />
        <Kpi label="Delayed" value={String(orders.filter((p) => p.status === "Delayed").length)} note="deliveries" />
      </div>
      <Panel title="Orders">
        <Table>
          <TableHeader><TableRow><TableHead>PO</TableHead><TableHead>Job</TableHead><TableHead>Supplier</TableHead><TableHead>Materials</TableHead><TableHead>Estimate</TableHead><TableHead>Ordered</TableHead><TableHead>Variance</TableHead><TableHead>Status</TableHead><TableHead>Delivery</TableHead></TableRow></TableHeader>
          <TableBody>{orders.map((p) => (
            <TableRow key={p.id} className="cursor-pointer hover:bg-accent/50" onClick={() => setOpen(p)}>
              <TableCell className="font-medium text-primary underline-offset-2 hover:underline">{p.id}</TableCell><TableCell>{p.jobId}</TableCell><TableCell>{p.supplier}</TableCell><TableCell className="text-xs">{p.items}</TableCell>
              <TableCell>{money(p.estimate)}</TableCell><TableCell>{money(p.ordered)}</TableCell>
              <TableCell className={p.ordered > p.estimate ? "text-destructive" : ""}>{money(p.ordered - p.estimate)}</TableCell>
              <TableCell><Badge variant={p.status === "Delayed" ? "destructive" : "outline"}>{p.status}</Badge></TableCell><TableCell>{p.delivery}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Panel>
      <Panel title="By supplier">
        <Table>
          <TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead>Orders</TableHead><TableHead>Spend</TableHead><TableHead>vs. estimate</TableHead></TableRow></TableHeader>
          <TableBody>{Object.entries(s.bySupplier).map(([k, v]) => <TableRow key={k}><TableCell>{k}</TableCell><TableCell>{v.orders}</TableCell><TableCell>{money(v.spend)}</TableCell><TableCell>{money(v.variance)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </Panel>
      <Dialog open={!!open} onOpenChange={(v) => { if (!v) setOpen(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Purchase order {open?.id}</DialogTitle></DialogHeader>
          {open && <PoDocument po={open} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PoDocument({ po }: { po: PurchaseOrder }) {
  const variance = po.ordered - po.estimate;
  return (
    <div id="po-print" className="rounded-lg border bg-card p-6 text-sm">
      <div className="flex items-start justify-between gap-4 border-b pb-4">
        <div>
          <p className="text-lg font-bold">Purchase Order</p>
          <p className="text-muted-foreground">{po.id}</p>
        </div>
        <Badge variant={po.status === "Delayed" ? "destructive" : "outline"} className="text-sm">{po.status}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-4 py-4 sm:grid-cols-4">
        <div><p className="text-xs font-medium uppercase text-muted-foreground">Supplier</p><p className="font-medium">{po.supplier}</p></div>
        <div><p className="text-xs font-medium uppercase text-muted-foreground">Job</p><p className="font-medium">{po.jobId}</p></div>
        <div><p className="text-xs font-medium uppercase text-muted-foreground">Delivery</p><p className="font-medium">{po.delivery}</p></div>
        <div><p className="text-xs font-medium uppercase text-muted-foreground">Status</p><p className="font-medium">{po.status}</p></div>
      </div>
      <div className="rounded-md border">
        <div className="border-b bg-muted/50 px-4 py-2 text-xs font-medium uppercase text-muted-foreground">Materials</div>
        <p className="px-4 py-3">{po.items}</p>
      </div>
      <div className="mt-4 space-y-1.5 border-t pt-4">
        <div className="flex justify-between"><span className="text-muted-foreground">Estimate</span><span>{money(po.estimate)}</span></div>
        <div className="flex justify-between font-medium"><span>Ordered</span><span>{money(po.ordered)}</span></div>
        <div className={`flex justify-between ${variance > 0 ? "text-destructive" : "text-muted-foreground"}`}><span>Variance</span><span>{money(variance)}</span></div>
      </div>
      <div className="no-print mt-5 flex justify-end">
        <Button onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Save as PDF</Button>
      </div>
    </div>
  );
}
