import { createFileRoute } from "@tanstack/react-router";
import { EmbeddedApp } from "@/components/app/EmbeddedApp";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/trade-connect")({
  head: () => demoPageMeta("Trade Connect", "Find fence and gutter contractors in the StormBuddy Trade Network."),
  component: TradeConnectPage,
});

function TradeConnectPage() {
  return <EmbeddedApp title="Trade Connect" src="https://storm-roof-trade-connect.lovable.app" />;
}
