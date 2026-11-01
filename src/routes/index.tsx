import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StormBuddy CRM Demo" },
      { name: "description", content: "Interactive StormBuddy contractor CRM dashboard with fictional demo data." },
      { property: "og:title", content: "StormBuddy CRM Demo" },
      { property: "og:description", content: "Explore leads, jobs, calendar, storm center and more with demo data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
