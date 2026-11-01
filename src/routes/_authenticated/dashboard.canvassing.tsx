import { createFileRoute, redirect } from "@tanstack/react-router";

// Canvassing now lives inside the Storm Intelligence & Canvassing Center.
export const Route = createFileRoute("/_authenticated/dashboard/canvassing")({
  beforeLoad: () => { throw redirect({ to: "/dashboard/storm", replace: true }); },
});
