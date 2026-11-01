import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Plug, Puzzle, RefreshCw } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/integrations")({
  head: () => demoPageMeta("Integrations", "Connect the tools you already use."),
  component: IntegrationsPage,
});

function IntegrationsPage() {
  return <DemoSection title="Integrations" intro="Connect the tools you already use." action="Connect a tool" metrics={[
    { label: "Connected", value: "2", icon: Plug },
    { label: "Available", value: "9", icon: Puzzle },
    { label: "Syncs today", value: "14", icon: RefreshCw },
    { label: "Errors", value: "0", icon: AlertTriangle },
  ]} rows={[
    { title: "QuickBooks", detail: "Invoices and payments", status: "Connected" },
    { title: "Google Calendar", detail: "Appointments sync", status: "Connected" },
    { title: "CompanyCam", detail: "Job photos", status: "Not connected" },
    { title: "EagleView", detail: "Roof reports", status: "Not connected" },
  ]} />;
}
