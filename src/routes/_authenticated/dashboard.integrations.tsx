import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Plug, Puzzle, RefreshCw } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { SevereStreamingAccess } from "@/components/app/SevereStreamingAccess";
import { HarborShieldConnection } from "@/components/app/HarborShieldConnection";
import { QuickBooksPanel } from "@/components/app/QuickBooksPanel";
import { useCompany } from "@/lib/company";

export const Route = createFileRoute("/_authenticated/dashboard/integrations")({
  head: () => ({ meta: [
    { title: "Integrations & SevereStreaming Access — StormBuddy CRM" },
    { name: "description", content: "Severe Studios provider access requirements and existing StormBuddy CRM integration previews." },
    { property: "og:title", content: "Integrations & SevereStreaming Access — StormBuddy CRM" },
    { property: "og:description", content: "Review SevereStreaming API licensing, documentation and credential requirements in StormBuddy CRM." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: IntegrationsPage,
});

function IntegrationsPage() {
  const { active } = useCompany();
  return <div className="space-y-6"><HarborShieldConnection /><QuickBooksPanel /><SevereStreamingAccess />{active.isSandbox && <DemoSection title="Other integrations · demo" intro="Existing integration previews." action="Connect a tool" metrics={[
    { label: "Connected", value: "1", icon: Plug },
    { label: "Available", value: "9", icon: Puzzle },
    { label: "Syncs today", value: "0", icon: RefreshCw },
    { label: "Errors", value: "0", icon: AlertTriangle },
  ]} rows={[
    { title: "Google Calendar", detail: "Appointments sync", status: "Connected" },
    { title: "CompanyCam", detail: "Job photos", status: "Not connected" },
    { title: "EagleView", detail: "Roof reports", status: "Not connected" },
  ]} />}</div>;
}
