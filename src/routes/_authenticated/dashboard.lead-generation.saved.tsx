import { createFileRoute } from "@tanstack/react-router";
import { LeadGeneration } from "@/components/app/LeadGeneration";
export const Route = createFileRoute("/_authenticated/dashboard/lead-generation/saved")({
  head: () => ({ meta: [{ title: "Saved Lead Providers — StormBuddy" }, { name: "description", content: "Your saved lead-generation providers for the current roofing company." }, { property: "og:title", content: "Saved Lead Providers — StormBuddy" }, { property: "og:description", content: "Manage saved roofing lead providers in StormBuddy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <LeadGeneration view="saved" />,
});