import { createFileRoute } from "@tanstack/react-router";
import { LeadGeneration } from "@/components/app/LeadGeneration";
export const Route = createFileRoute("/_authenticated/dashboard/lead-generation/requests")({
  head: () => ({ meta: [{ title: "Lead Provider Quote Requests — StormBuddy" }, { name: "description", content: "Track your company’s lead-provider requests and follow-up history." }, { property: "og:title", content: "Lead Provider Quote Requests — StormBuddy" }, { property: "og:description", content: "Company-private lead-generation request history and delivery status." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <LeadGeneration view="requests" />,
});