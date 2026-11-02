import { createFileRoute } from "@tanstack/react-router";
import { LeadGeneration } from "@/components/app/LeadGeneration";

export const Route = createFileRoute("/_authenticated/dashboard/lead-generation/")({
  head: () => ({ meta: [{ title: "Find Lead Providers — StormBuddy" }, { name: "description", content: "Compare roofing lead providers, pricing and service areas within StormBuddy." }, { property: "og:title", content: "Find Lead Providers — StormBuddy" }, { property: "og:description", content: "Discover and save lead-generation partners in your StormBuddy workspace." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: LeadGenerationPage,
});

function LeadGenerationPage() {
  return <LeadGeneration view="find" />;
}
