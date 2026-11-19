import { createFileRoute, redirect } from "@tanstack/react-router";

// Canvassing now lives inside the Storm Intelligence & Canvassing Center.
export const Route = createFileRoute("/_authenticated/dashboard/canvassing")({
  head: () => ({ meta: [
    { title: "Storm Intelligence & Canvassing — StormBuddy" },
    { name: "description", content: "Open StormBuddy storm intelligence and canvassing." },
    { property: "og:title", content: "Storm Intelligence & Canvassing — StormBuddy" },
    { property: "og:description", content: "Open StormBuddy storm intelligence and canvassing." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/dashboard/storm", replace: true }); },
});
