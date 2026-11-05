import { createFileRoute, redirect } from "@tanstack/react-router";

// The old "AI Agents" screen is now part of Stormy AI Assistant; old links keep working.
export const Route = createFileRoute("/_authenticated/dashboard/agents")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/stormy", replace: true });
  },
});
