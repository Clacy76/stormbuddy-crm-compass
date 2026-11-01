import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck, DollarSign, Megaphone, Users } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/lead-generation")({
  head: () => demoPageMeta("Lead Generation", "Buy storm-targeted leads and run door-hanger campaigns."),
  component: LeadGenerationPage,
});

function LeadGenerationPage() {
  return <DemoSection title="Lead Generation" intro="Buy storm-targeted leads and run door-hanger campaigns." action="Start campaign" metrics={[
    { label: "Active campaigns", value: "2", icon: Megaphone },
    { label: "Leads delivered", value: "36", icon: Users },
    { label: "Cost per lead", value: "$42", icon: DollarSign },
    { label: "Booked", value: "14", icon: CalendarCheck },
  ]} rows={[
    { title: "Little Elm hail zone", detail: "Oct 25 storm · 1.25\" hail", status: "Running" },
    { title: "Plano wind damage", detail: "Oct 21 storm", status: "Running" },
    { title: "Frisco spring promo", detail: "Paused campaign", status: "Paused" },
  ]} />;
}
