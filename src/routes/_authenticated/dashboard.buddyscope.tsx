import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle, Clock, Ruler } from "lucide-react";
import { EmbeddedApp } from "@/components/app/EmbeddedApp";
import { BuddyScopeSync } from "@/components/app/BuddyScopeSync";
import { Button } from "@/components/ui/button";
import { demoPageMeta } from "@/lib/page-meta";
import { useCompany } from "@/lib/company";
import { measurementSelectorSearch } from "@/lib/measure-entry";

// Built-in CRM measurement stays separate from the standalone Buddy Scope product and partner-demo orders.
export const Route = createFileRoute("/_authenticated/dashboard/buddyscope")({
  head: () => demoPageMeta("Buddy Scope", "Open built-in CRM roof measurements or the separate standalone Buddy Scope workflow."),
  validateSearch: (s: Record<string, unknown>): { address?: string } => (typeof s["address"] === "string" && s["address"] ? { address: s["address"] } : {}),
  component: BuddyscopePage,
});

const demoOrders = [
  { address: "1232 Lake Pine Dr, Little Elm", detail: "32.4 squares · 6/12 pitch", status: "Delivered" },
  { address: "2132 Lake Pine Dr, Little Elm", detail: "28.1 squares · 8/12 pitch", status: "Processing" },
  { address: "1916 Moore Dr, Plano", detail: "In progress", status: "Processing" },
];

function BuddyscopePage() {
  const { address } = Route.useSearch();
  const { active } = useCompany();

  if (!active.isSandbox) return (
    <div className="flex flex-col gap-3">
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="font-display text-lg font-bold text-ink">Roof measurements & estimates</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Use the built-in CRM workflow to choose a lead, run the authorized address measurement, review the saved report, and build a proposal. Opening this page does not order a measurement.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild><Link to="/dashboard/measurements" search={measurementSelectorSearch(address)}><Ruler className="h-4 w-4" />Open CRM measurements</Link></Button>
          <Button asChild variant="outline"><Link to="/dashboard/proposals">Open proposals</Link></Button>
        </div>
        {address && <p className="mt-3 text-xs text-muted-foreground">Address carried into the lead selector: <b>{address}</b>. No provider request or order has been created.</p>}
      </section>
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="font-display text-lg font-bold text-ink">Standalone Buddy Scope</h2>
        <p className="mt-1 text-sm text-muted-foreground">The separate Buddy Scope service and phone-app intake remain below. They do not share the CRM's address-measurement action, and no standalone order is created here.</p>
      </section>
      <BuddyScopeSync />
      <EmbeddedApp title="Buddy Scope" src="https://buddyscope.co" />
    </div>
  );

  const list = address && !demoOrders.some((order) => order.address === address) ? [{ address, detail: "Preview only · not requested", status: "Preview" }, ...demoOrders] : demoOrders;
  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Preview measurement orders</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Sandbox examples only. No provider request, measurement order, charge, or customer record is created.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"><Ruler className="h-3.5 w-3.5" />Sample orders · not live</span>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {list.map((order) => (
            <li key={order.address} className={`rounded-md border px-3 py-2 ${order.address === address ? "border-primary" : "border-border"}`}>
              <p className="text-sm font-semibold text-ink">{order.address}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{order.detail}</p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-ink-primary">
                {order.status === "Delivered" ? <CheckCircle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                Demo · {order.status}
              </p>
            </li>
          ))}
        </ul>
      </section>
      {address && <p className="rounded-md border border-primary bg-primary/5 px-3 py-2 text-sm">Preview address <b>{address}</b> is shown locally only. It was not sent to Buddy Scope and no measurement was requested.</p>}
      <BuddyScopeSync />
      <EmbeddedApp title="Buddy Scope" src="https://buddyscope.co" />
    </div>
  );
}
