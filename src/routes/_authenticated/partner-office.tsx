import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { PartnerOffice } from "@/components/app/PartnerOffice";
import { Button } from "@/components/ui/button";
import { PARTNER_VIEWS, type PartnerView } from "@/lib/partner-office";
import { verifyPartnerOfficeAccess } from "@/lib/platform-admin.functions";

/** Super-admin walkthrough with sample data. Sits beside /dashboard, not inside it, so no company or customer data is ever loaded here. */
export const Route = createFileRoute("/_authenticated/partner-office")({
  validateSearch: (s: Record<string, unknown>): { view?: PartnerView; job?: string; contractor?: string } => {
    const view = PARTNER_VIEWS.find((v) => v === s["view"]);
    return { ...(view ? { view } : {}), ...(typeof s["contractor"] === "string" && s["contractor"] ? { contractor: s["contractor"] } : {}), ...(typeof s["job"] === "string" && s["job"] ? { job: s["job"] } : {}) };
  },
  // Checked on the server before every page and tab opens, on every address. Never cached, so a revoked role loses access at once.
  beforeLoad: async () => { await verifyPartnerOfficeAccess(); },
  head: () => ({ meta: [
    { title: "Supplement Partner Office walkthrough — StormBuddy" },
    { name: "description", content: "Super admin walkthrough of the StormBuddy office for supplement and estimate partners, with sample data only." },
    { property: "og:title", content: "Supplement Partner Office walkthrough — StormBuddy" },
    { property: "og:description", content: "Super admin walkthrough of the StormBuddy office for supplement and estimate partners, with sample data only." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  errorComponent: AccessRequired,
  component: Page,
});

function AccessRequired() {
  return <div className="mx-auto max-w-lg p-8"><ShieldCheck className="mb-4 h-10 w-10 text-muted-foreground" /><h1 className="text-2xl font-bold">Platform Super Admin access required</h1><p className="my-4 text-muted-foreground">The Supplement Partner Office walkthrough opens only for a verified StormBuddy super admin. Company ownership and partner access do not open it.</p><Button asChild variant="outline"><Link to="/dashboard">Return to CRM</Link></Button></div>;
}

function Page() {
  const { view, job, contractor } = Route.useSearch();
  return <PartnerOffice view={view ?? "home"} jobId={job} contractorId={contractor} />;
}
