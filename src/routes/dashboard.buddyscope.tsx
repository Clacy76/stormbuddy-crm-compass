import { createFileRoute } from "@tanstack/react-router";
import { EmbeddedApp } from "@/components/app/EmbeddedApp";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/dashboard/buddyscope")({
  head: () => demoPageMeta("Buddy Scope", "Roof measurements, estimates and branded proposals with Buddy Scope."),
  component: BuddyscopePage,
});

function BuddyscopePage() {
  return <EmbeddedApp title="Buddy Scope" src="https://buddyscope.co" />;
}
