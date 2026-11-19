import { createFileRoute, redirect } from "@tanstack/react-router";

// The old "AI Agents" screen is now part of Stormy AI Assistant; old links keep working.
export const Route = createFileRoute("/_authenticated/dashboard/agents")({
  head: () => ({ meta: [
    { title: "Stormy AI Assistant — StormBuddy" },
    { name: "description", content: "Open Stormy, the StormBuddy AI assistant." },
    { property: "og:title", content: "Stormy AI Assistant — StormBuddy" },
    { property: "og:description", content: "Open Stormy, the StormBuddy AI assistant." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/stormy", replace: true });
  },
});
