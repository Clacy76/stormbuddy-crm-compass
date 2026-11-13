import { createFileRoute, Link } from "@tanstack/react-router";
import { Eye, FileText, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoSection } from "@/components/app/DemoSection";
import { demoPageMeta } from "@/lib/page-meta";
import { useCompany } from "@/lib/company";

export const Route = createFileRoute("/_authenticated/dashboard/email")({
  head: () => demoPageMeta("Email", "Company mailbox connection status and saved customer conversations."),
  component: EmailPage,
});

function EmailPage() {
  const { active } = useCompany();
  if (!active.isSandbox) return <section className="max-w-2xl rounded-lg border border-border bg-card p-6">
    <Mail className="h-8 w-8 text-ink-primary" />
    <h2 className="mt-4 font-display text-2xl font-bold">Company mailbox not connected</h2>
    <p className="mt-2 text-sm text-muted-foreground">A shared customer inbox needs a company-authorized Gmail or Microsoft mailbox connection, incoming-message sync, and delivery tracking. None is configured here, so no unread counts, open rates, or sample customer emails are shown.</p>
    <p className="mt-2 text-sm text-muted-foreground">Signing invitations and team invitations use their own configured app-email workflows; they do not create a shared mailbox.</p>
    <Button asChild variant="outline" className="mt-4"><Link to="/dashboard/chat">Open saved company messages</Link></Button>
  </section>;
  return <DemoSection title="Email · sandbox demonstration" intro="Illustrative mailbox only; no email is sent or received." action="Compose email" metrics={[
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
