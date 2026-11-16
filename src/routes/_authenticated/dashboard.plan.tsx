import { createFileRoute } from "@tanstack/react-router";
import { DailyPlanPage } from "@/components/app/DailyPlan";

export const Route = createFileRoute("/_authenticated/dashboard/plan")({
  head: () => ({ meta: [
    { title: "Day & Week Team Plans — StormBuddy" },
    { name: "description", content: "Guide day/week territories, goals and assignments, host company-owned virtual sales meetings, and inspect actual team activity." },
    { property: "og:title", content: "Day & Week Team Plans — StormBuddy" },
    { property: "og:description", content: "Role-secure marching orders, virtual sales meetings, acknowledgements and actual-versus-target activity scorecards." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DailyPlanPage,
});
