import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle, Clock, DollarSign, Ruler } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";
import { platformPerks } from "@/lib/platform-perks";

const buddyScope = { label: "Open in Buddy Scope", href: platformPerks.buddyScope.paidMeasurementUrl };

export const Route = createFileRoute("/dashboard/measurements")({
  head: () => demoPageMeta("Measurements", "Order roof measurements through BuddyScope — free and unlimited with your account."),
  component: MeasurementsPage,
});

function MeasurementsPage() {
  return <DemoSection title="Measurements" intro="Measure the roof in Buddy Scope, then build the estimate and branded proposal there with one click. Measurements are free and unlimited with your account." action="Order measurement" metrics={[
    { label: "Ordered", value: "11", icon: Ruler },
    { label: "Delivered", value: "9", icon: CheckCircle },
    { label: "Avg. turnaround", value: "3 h", icon: Clock },
    { label: "Cost", value: "Free", icon: DollarSign },
  ]} rows={[
    { title: "1232 Lake Pine Dr, Little Elm", detail: "32.4 squares · 6/12 pitch", status: "Delivered", link: buddyScope },
    { title: "2132 Lake Pine Dr, Little Elm", detail: "28.1 squares · 8/12 pitch", status: "Delivered", link: buddyScope },
    { title: "1916 Moore Dr, Plano", detail: "In progress", status: "Processing", link: buddyScope },
  ]} />;
}
