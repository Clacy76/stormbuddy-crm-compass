import { createFileRoute } from "@tanstack/react-router";
import { EmbeddedApp } from "@/components/app/EmbeddedApp";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/academy")({
  head: () => demoPageMeta("Academy", "Storm Buddy University training, right inside your dashboard."),
  component: AcademyPage,
});

function AcademyPage() {
  return <EmbeddedApp title="Academy" src="https://stormbuddy-roofing-academy.lovable.app" />;
}
