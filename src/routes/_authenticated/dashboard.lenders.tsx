import { createFileRoute } from "@tanstack/react-router";
import { EmbeddedApp } from "@/components/app/EmbeddedApp";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/lenders")({
  head: () => demoPageMeta("Lenders", "Business and homeowner financing from the StormBuddy Lender Market."),
  component: LendersPage,
});

function LendersPage() {
  return <EmbeddedApp title="Lenders" src="https://stormbuddy-lender-market.lovable.app" />;
}
