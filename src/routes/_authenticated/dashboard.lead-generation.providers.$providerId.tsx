import { createFileRoute } from "@tanstack/react-router";
import { LeadGeneration } from "@/components/app/LeadGeneration";
export const Route = createFileRoute("/_authenticated/dashboard/lead-generation/providers/$providerId")({
  head: () => ({ meta: [{ title: "Lead Provider Details — StormBuddy" }, { name: "description", content: "Review lead-provider pricing, coverage and ratings in StormBuddy." }, { property: "og:title", content: "Lead Provider Details — StormBuddy" }, { property: "og:description", content: "Compare a roofing lead provider and prepare a quote request." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ProviderPage,
});
function ProviderPage() { const { providerId } = Route.useParams(); return <LeadGeneration view="details" providerId={providerId} />; }