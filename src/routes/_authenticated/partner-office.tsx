import { createFileRoute, notFound } from "@tanstack/react-router";
import { PartnerOffice } from "@/components/app/PartnerOffice";
import { isPartnerPreviewHost, PARTNER_VIEWS, type PartnerView } from "@/lib/partner-office";

/** Demo only. Sits beside /dashboard, not inside it, so no company or customer data is ever loaded here. */
export const Route = createFileRoute("/_authenticated/partner-office")({
  validateSearch: (s: Record<string, unknown>): { view?: PartnerView; job?: string; contractor?: string } => {
    const view = PARTNER_VIEWS.find((v) => v === s["view"]);
    return { ...(view ? { view } : {}), ...(typeof s["contractor"] === "string" && s["contractor"] ? { contractor: s["contractor"] } : {}), ...(typeof s["job"] === "string" && s["job"] ? { job: s["job"] } : {}) };
  },
  beforeLoad: () => { if (typeof window !== "undefined" && !isPartnerPreviewHost(window.location.hostname)) throw notFound(); },
  head: () => ({ meta: [
    { title: "Partner Office (Demo) — StormBuddy" },
    { name: "description", content: "Demo preview of the StormBuddy office for supplement and estimate partners." },
    { property: "og:title", content: "Partner Office (Demo) — StormBuddy" },
    { property: "og:description", content: "Demo preview of the StormBuddy office for supplement and estimate partners." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: Page,
});

function Page() {
  const { view, job, contractor } = Route.useSearch();
  return <PartnerOffice view={view ?? "home"} jobId={job} contractorId={contractor} />;
}
