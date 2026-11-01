import { createFileRoute, redirect } from "@tanstack/react-router";

// Measurements now lives inside Buddy Scope, so the old address keeps working.
export const Route = createFileRoute("/_authenticated/dashboard/measurements")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/buddyscope" });
  },
});
