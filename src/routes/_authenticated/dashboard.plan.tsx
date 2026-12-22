import { createFileRoute } from "@tanstack/react-router";
import { DailyPlanPage } from "@/components/app/DailyPlan";

export const Route = createFileRoute("/_authenticated/dashboard/plan")({
  validateSearch: (search: Record<string, unknown>): { prospect?: string } => {
    const prospect = search["prospect"];
    return typeof prospect === "string" && /^\d{4}-\d{2}-\d{2}$/.test(prospect) ? { prospect } : {};
  },
  head: () => ({ meta: [
    { title: "Daily Team Plan — StormBuddy" },
    { name: "description", content: "Guide day/week territories, goals and assignments, host company-owned virtual sales meetings, and inspect actual team activity." },
    { property: "og:title", content: "Daily Team Plan — StormBuddy" },
    { property: "og:description", content: "Role-secure marching orders, virtual sales meetings, acknowledgements and actual-versus-target activity scorecards." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DailyPlanPage,
});
