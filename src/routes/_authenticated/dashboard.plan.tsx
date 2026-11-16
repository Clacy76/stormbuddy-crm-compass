import { createFileRoute } from "@tanstack/react-router";
import { DailyPlanPage } from "@/components/app/DailyPlan";

export const Route = createFileRoute("/_authenticated/dashboard/plan")({
  head: () => ({ meta: [
    { title: "Daily Team Plan — StormBuddy" },
    { name: "description", content: "Publish daily team marching orders, view assignments and track acknowledgements." },
    { property: "og:title", content: "Daily Team Plan — StormBuddy" },
    { property: "og:description", content: "Owner-controlled daily plans and staff assignments." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DailyPlanPage,
});
