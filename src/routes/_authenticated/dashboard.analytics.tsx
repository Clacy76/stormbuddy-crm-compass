import { createFileRoute } from "@tanstack/react-router";
import { Clock, DollarSign, Percent, Users } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/analytics")({
  head: () => demoPageMeta("System Analytics", "See how your team and pipeline are performing this month."),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  return <DemoSection title="System Analytics" intro="See how your team and pipeline are performing this month." action="Export report" metrics={[
    { label: "Close rate", value: "32%", icon: Percent },
    { label: "Avg. job value", value: "$14,600", icon: DollarSign },
    { label: "Leads this month", value: "48", icon: Users },
    { label: "Response time", value: "1.4 h", icon: Clock },
  ]} rows={[
    { title: "Lead → inspection", detail: "38 of 48 leads booked", status: "On track" },
    { title: "Inspection → proposal", detail: "22 of 38 inspections", status: "Watch" },
    { title: "Proposal → signed", detail: "7 of 22 proposals", status: "On track" },
  ]} />;
}
