import { createFileRoute } from "@tanstack/react-router";
import { Activity, Download, LogIn, Users } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/audit")({
  head: () => demoPageMeta("User audit log", "Every change your team makes, in order."),
  component: AuditPage,
});

function AuditPage() {
  return <DemoSection title="User audit log" intro="Every change your team makes, in order." action="Download log" metrics={[
    { label: "Events today", value: "27", icon: Activity },
    { label: "Active users", value: "4", icon: Users },
    { label: "Logins", value: "9", icon: LogIn },
    { label: "Exports", value: "1", icon: Download },
  ]} rows={[
    { title: "Arturo updated job J-104", detail: "Changed stage to In progress · 8:42 AM", status: "Edit" },
    { title: "Maria added a lead", detail: "1232 Lake Pine Dr · 8:15 AM", status: "Create" },
    { title: "Ben signed in", detail: "Little Elm office · 7:58 AM", status: "Login" },
  ]} />;
}
