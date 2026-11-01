import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle, FileText, Landmark, Percent } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/dashboard/lenders")({
  head: () => demoPageMeta("Lenders", "Offer homeowners financing options right from the proposal."),
  component: LendersPage,
});

function LendersPage() {
  return <DemoSection external={{ label: "Open Lender Market", href: "https://stormbuddy-lender-market.lovable.app" }} title="Lenders" intro="Offer homeowners financing options right from the proposal." action="Send financing link" metrics={[
    { label: "Partner lenders", value: "3", icon: Landmark },
    { label: "Applications", value: "8", icon: FileText },
    { label: "Approved", value: "5", icon: CheckCircle },
    { label: "Avg. APR", value: "8.9%", icon: Percent },
  ]} rows={[
    { title: "GreenSky", detail: "Up to $65,000 · 12–120 months", status: "Partner" },
    { title: "Hearth", detail: "Soft credit check prequal", status: "Partner" },
    { title: "Service Finance", detail: "Same-as-cash 18 months", status: "Partner" },
  ]} />;
}
