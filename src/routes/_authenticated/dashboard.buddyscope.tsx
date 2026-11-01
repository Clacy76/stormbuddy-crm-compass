import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle, Clock, Ruler } from "lucide-react";
import { EmbeddedApp } from "@/components/app/EmbeddedApp";
import { BuddyScopeSync } from "@/components/app/BuddyScopeSync";
import { demoPageMeta } from "@/lib/page-meta";

// One page for the whole measurement-to-estimate flow: Buddy Scope is where
// measurements are ordered and delivered, and where the estimate gets built.
export const Route = createFileRoute("/_authenticated/dashboard/buddyscope")({
  head: () => demoPageMeta("Buddy Scope", "Order roof measurements, then build the estimate and branded proposal from the same report."),
  validateSearch: (s: Record<string, unknown>): { address?: string } => (typeof s["address"] === "string" && s["address"] ? { address: s["address"] } : {}),
  component: BuddyscopePage,
});

const orders = [
  { address: "1232 Lake Pine Dr, Little Elm", detail: "32.4 squares · 6/12 pitch", status: "Delivered" },
  { address: "2132 Lake Pine Dr, Little Elm", detail: "28.1 squares · 8/12 pitch", status: "Delivered" },
  { address: "1916 Moore Dr, Plano", detail: "In progress", status: "Processing" },
];

function BuddyscopePage() {
  const { address } = Route.useSearch();
  const list = address && !orders.some((o) => o.address === address) ? [{ address, detail: "Requested just now", status: "Requested" }, ...orders] : orders;
  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Measurement orders</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Order the measurement here. Buddy Scope delivers it, then you build the estimate and the branded
              proposal from the same report — free and unlimited with your account.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            <Ruler className="h-3.5 w-3.5" /> 11 ordered · 9 delivered · avg 3 h
          </span>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {list.map((o) => (
            <li key={o.address} className={`rounded-md border px-3 py-2 ${o.address === address ? "border-primary" : "border-border"}`}>
              <p className="text-sm font-semibold text-ink">{o.address}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{o.detail}</p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-ink-primary">
                {o.status === "Delivered" ? <CheckCircle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                {o.status}
              </p>
            </li>
          ))}
        </ul>
      </section>
      {address && <p className="rounded-md border border-primary bg-primary/5 px-3 py-2 text-sm">Measurements requested for <b>{address}</b>. Finish the order in Buddy Scope below — the address isn't sent over automatically yet.</p>}
      <BuddyScopeSync />
      <EmbeddedApp title="Buddy Scope" src="https://buddyscope.co" />
    </div>
  );
}
