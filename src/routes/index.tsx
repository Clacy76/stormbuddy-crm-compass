import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Storm Buddy CRM | Construction Intelligence Platform" },
      { name: "description", content: "Access your StormBuddy roofing company workspace for leads, jobs, measurements, proposals and storm workflows." },
      { property: "og:title", content: "Storm Buddy CRM | Construction Intelligence Platform" },
      { property: "og:description", content: "Your roofing company workspace for leads, jobs, measurements, proposals and storm workflows." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
