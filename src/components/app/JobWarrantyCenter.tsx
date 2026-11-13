import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import type { MaterialLine } from "@/lib/supplier";
import { WarrantyCheck } from "./WarrantyCheck";

type Order = { id: string; po: string; supplier: string; status: string; items: unknown };
export function JobWarrantyCenter({ jobId }: { jobId: string }) {
  const { active } = useCompany(); const [orders, setOrders] = useState<Order[]>([]); const [selected, setSelected] = useState(""); const [loaded, setLoaded] = useState(false); const [denied, setDenied] = useState(false);
  useEffect(() => { void supabase.from("material_orders").select("id,po,supplier,status,items").eq("company_id", active.companyId).eq("job_rec_id", jobId).order("created_at", { ascending: false }).then(({ data, error }) => { setDenied(!!error); setOrders((data ?? []) as Order[]); setSelected(data?.[0]?.id ?? ""); setLoaded(true); }); }, [active.companyId, jobId]);
  const order = orders.find((o) => o.id === selected);
  if (!loaded) return <p className="text-sm text-muted-foreground">Loading job material orders…</p>;
  if (denied) return <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">Your role cannot read this job's material orders. A manager can run Warranty Check inside Material Order.</p>;
  return <div className="space-y-3">{orders.length > 1 && <select aria-label="Order for warranty check" className="h-9 w-full max-w-md rounded-md border border-input bg-background px-2" value={selected} onChange={(e) => setSelected(e.target.value)}>{orders.map((o) => <option key={o.id} value={o.id}>{o.po} · {o.supplier} · {o.status}</option>)}</select>}{order ? <WarrantyCheck key={order.id} jobId={jobId} orderId={order.id} cart={Array.isArray(order.items) ? order.items as MaterialLine[] : []} /> : <WarrantyCheck jobId={jobId} cart={[]} />}</div>;
}
