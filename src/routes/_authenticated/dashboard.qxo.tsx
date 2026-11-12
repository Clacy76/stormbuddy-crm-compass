import { createFileRoute, redirect } from "@tanstack/react-router";

/** QXO is one supplier inside the unified, company-scoped Material Order workflow. */
export const Route = createFileRoute("/_authenticated/dashboard/qxo")({
  validateSearch: (search: Record<string, unknown>): { job?: string } => typeof search["job"] === "string" ? { job: search["job"] } : {},
  beforeLoad: ({ search }) => { throw redirect({ to: "/dashboard/materials", search: { supplier: "QXO", ...(search.job ? { job: search.job } : {}) } }); },
  head: () => ({ meta: [
    { title: "QXO Material Order · StormBuddy CRM" },
    { name: "description", content: "Open the unified company-scoped QXO material ordering workflow." },
    { property: "og:title", content: "QXO Material Order · StormBuddy CRM" },
    { property: "og:description", content: "Verified account, branch, catalog, pricing and explicit order review in StormBuddy." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
});
