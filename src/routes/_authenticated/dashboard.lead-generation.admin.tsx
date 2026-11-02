import { createFileRoute } from "@tanstack/react-router";
import { LeadGeneration } from "@/components/app/LeadGeneration";
export const Route = createFileRoute("/_authenticated/dashboard/lead-generation/admin")({
  head: () => ({ meta: [{ title: "Lead Marketplace Administration — StormBuddy" }, { name: "description", content: "Authorized lead-marketplace administration and integration status." }, { property: "og:title", content: "Lead Marketplace Administration — StormBuddy" }, { property: "og:description", content: "Manage shared marketplace operations with explicit administrator authorization." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <LeadGeneration view="admin" />,
});