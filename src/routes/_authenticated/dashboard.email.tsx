import { createFileRoute } from "@tanstack/react-router";
import { Eye, FileText, Mail, Send } from "lucide-react";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard/email")({
  head: () => demoPageMeta("Email", "Send and track homeowner emails from one inbox."),
  component: EmailPage,
});

function EmailPage() {
  return <DemoSection title="Email" intro="Send and track homeowner emails from one inbox." action="Compose email" metrics={[
    { label: "Unread", value: "5", icon: Mail },
    { label: "Sent this week", value: "42", icon: Send },
    { label: "Open rate", value: "68%", icon: Eye },
    { label: "Templates", value: "12", icon: FileText },
  ]} rows={[
    { title: "Maria Delgado", detail: "Re: Inspection Tuesday at 9", status: "Unread" },
    { title: "Grace Okafor", detail: "Shingle color choices", status: "Replied" },
    { title: "Ben Whitaker", detail: "Proposal follow-up", status: "Sent" },
  ]} />;
}
