import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, DollarSign, Megaphone, Users } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { Button } from "@/components/ui/button";
import { useCompany } from "@/lib/company";

export const Route = createFileRoute("/_authenticated/dashboard/lead-generation/campaigns")({
  head: () => ({ meta: [{ title: "Lead Campaigns — StormBuddy" }, { name: "description", content: "Lead campaign connection status, with illustrations only in isolated partner sandboxes." }, { property: "og:title", content: "Lead Campaigns — StormBuddy" }, { property: "og:description", content: "Lead campaign connection status, with illustrations only in isolated partner sandboxes." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: LeadCampaigns,
});

function LeadCampaigns() {
  const { active } = useCompany();
  return <div className="space-y-4"><Button asChild variant="outline" size="sm"><Link to="/dashboard/lead-generation">Back to Find Providers</Link></Button>
    {active.isSandbox ? <DemoSection title="Lead campaigns · sandbox demonstration" intro="Illustrative storm-targeted lead and door-hanger campaigns; no leads are purchased or delivered." action="Start campaign" metrics={[{ label: "Active campaigns", value: "2", icon: Megaphone }, { label: "Leads delivered", value: "36", icon: Users }, { label: "Cost per lead", value: "$42", icon: DollarSign }, { label: "Booked", value: "14", icon: CalendarCheck }]} rows={[{ title: "Little Elm hail zone", detail: "Oct 25 storm · 1.25\" hail", status: "Running" }, { title: "Plano wind damage", detail: "Oct 21 storm", status: "Running" }, { title: "Frisco spring promo", detail: "Paused campaign", status: "Paused" }]} /> : <section className="max-w-2xl rounded-lg border border-border bg-card p-6"><Megaphone className="h-8 w-8 text-ink-primary" /><h2 className="mt-4 font-display text-2xl font-bold">Lead campaigns not connected</h2><p className="mt-2 text-sm text-muted-foreground">Provider campaign ordering, fulfillment receipts, and delivery tracking are not active for this company. No campaign counts, costs, or delivered leads are shown.</p></section>}
  </div>;
}
